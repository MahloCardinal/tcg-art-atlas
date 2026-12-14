// Liste e collezioni. La sincronizzazione Firestore rimane in library.js.

const STORAGE_KEY = 'tcg-art-atlas.collection.v1';
const LEGACY_STORAGE_KEYS = ['tcg-art-collector.collection.v1', 'clist.collection.v1'];

const collectionList = (id='collection', name='Collezione') => ({id,name,kind:'collection',favorites:[],notes:{},prints:{},purchases:{}});
const emptyLibrary = () => ({ schemaVersion: 2, listOrder: 'newest-first', lists: [{ id: 'preferiti', name: 'Preferiti', favorites: [], notes: {} },collectionList()], defaultListId: null, defaultCollectionId:null });
function listDisplayName(list) {
  const standard = list.id === 'preferiti' ? 'Preferiti' : list.id === 'collection' ? 'Collezione' : null;
  if (list.customName || list.name !== standard) return list.name;
  return globalThis.TCG_I18N?.t(standard) || standard;
}
const MAX_PURCHASE_PRICE = 999999.99;
function purchasePrice(value=1){
  const amount=Number(value);
  if(!Number.isFinite(amount)||amount<0||amount>1000000)throw Error('Prezzo di acquisto non valido.');
  return Math.min(MAX_PURCHASE_PRICE,Math.round(amount*100)/100);
}
function parsePurchaseInput(value, {optional=false}={}) {
  if (optional && value==='') return 0;
  if (!/^\d{1,6}(?:[.,]\d{0,2})?$/.test(value)) throw Error('Prezzo di acquisto non valido.');
  return Number(value.replace(',','.'));
}
const purchaseInputValue = amount => String(amount).replace('.',',');

const validListName = name => typeof name === 'string' && !!name.trim() && /^[\p{L}\p{N} _.,-]{1,15}$/u.test(name);

function listExportFilename(name) {
  return String(name).trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_') + '_TCGArtAtlas.json';
}

function portableList(list, cards) {
  const byId = Array.isArray(cards) ? new Map(cards.map(card=>[card.id,card])) : cards;
  const ids = [...new Set(list.favorites)];
  return { name:listDisplayName(list), cards:ids.map(id=>{
    const entry={code:byId.has(id) ? cardExportCode(byId.get(id)) : null,variant:id};
    if (list.kind !== 'collection') return entry;
    const print=list.prints?.[id];
    return {...entry,purchasePrice:list.purchases?.[id]??1,...(print?{print}:{})};
  }) };
}
function portableContent(value, cards) {
  if (!value || typeof value.name !== 'string' || !value.name.trim() || value.name.length>80 || !Array.isArray(value.cards) || value.cards.length>50000) throw new Error('JSON della lista non valido.');
  const byId = Array.isArray(cards) ? new Map(cards.map(card=>[card.id,card])) : cards;
  const byCode = new Map();
  if (value.cards.some(entry=>entry?.variant===undefined)) {
    for (const card of byId.values()) {
      for (const code of new Set([card.code,...(card.codes || []),cardExportCode(card)])) {
        if (!code) continue;
        if (!byCode.has(code)) byCode.set(code,[]);
        byCode.get(code).push(card);
      }
    }
  }
  const favorites = value.cards.map(entry=>{
    if (!entry || typeof entry !== 'object' || (entry.code!==null && (typeof entry.code!=='string' || !entry.code || entry.code.length>200))) throw new Error('Codice carta non valido.');
    if (entry.variant !== undefined) {
      if (typeof entry.variant !== 'string' || !entry.variant || entry.variant.length>200) throw new Error('Variante non valida.');
      const id=entry.variant,card=byId.get(id);
      if (card && entry.code!==null && ![card.code,...(card.codes || []),cardExportCode(card)].includes(entry.code)) throw new Error('Codice e variante non corrispondono.');
      return id;
    }
    const matches=byCode.get(entry.code)||[];
    if (!matches.length || new Set(matches.map(card=>`${card.game}:${card.code}`)).size>1) throw new Error('Codice mancante o ambiguo: '+entry.code);
    return (matches.find(card=>card.game === 'onepiece' && !card.isAlternative) || matches[0]).id;
  });
  const purchases=Object.fromEntries(value.cards.flatMap((entry,index)=>entry.purchasePrice===undefined?[]:[[favorites[index],purchasePrice(entry.purchasePrice)]]));
  const prints=Object.fromEntries(value.cards.flatMap(({print},index)=>
    typeof print?.product==='string' && print.product.length<=200 && typeof print.language==='string' && /^[a-z]{2}$/.test(print.language) ?
      [[favorites[index],{product:print.product,language:print.language}]] : []));
  return {schemaVersion:1,favorites:[...new Set(favorites)],notes:{},purchases,prints};
}

function validateCollection(value, knownIds) {
  if (!value || value.schemaVersion !== 1 || !Array.isArray(value.favorites) || value.favorites.some(x => typeof x !== 'string') || !value.notes || typeof value.notes !== 'object' || Array.isArray(value.notes)) {
    throw new Error('Questo file non è un backup TCG Art Atlas valido.');
  }
  const ids = knownIds ? new Set(knownIds) : null;
  const notes = {};
  for (const [id, note] of Object.entries(value.notes)) {
    if (typeof note !== 'string' || note.length > 5000) throw new Error('Il backup contiene note non valide (massimo 5.000 caratteri).');
    if (!ids || ids.has(id)) notes[id] = note;
  }
  return { schemaVersion: 1, favorites: [...new Set(value.favorites)].filter(id => !ids || ids.has(id)), notes };
}

function validateLibrary(value) {
  if (value?.schemaVersion === 1) {
    const content = validateCollection(value);
    const library = emptyLibrary();
    Object.assign(library.lists[0], { favorites: content.favorites, notes: content.notes });
    return library;
  }
  if (value?.schemaVersion !== 2 || !Array.isArray(value.lists) || !value.lists.length) throw new Error('Liste preferiti non valide.');
  const ids = new Set();
  const lists = value.lists.map(list => {
    if (!list || typeof list.id !== 'string' || !list.id || ids.has(list.id) || typeof list.name !== 'string' || !list.name.trim() || list.name.trim().length > 80) throw new Error('Lista preferiti non valida.');
    ids.add(list.id);
    const content = validateCollection({ schemaVersion: 1, favorites: list.favorites, notes: list.notes });
    const personal=list.kind==='collection'||list.id==='collection'||(!list.kind && normalize(list.name)==='collezione');
    return { id: list.id, name: list.name.trim(), ...(list.customName === true ? {customName:true} : {}), favorites: content.favorites, notes: content.notes,...(personal?{kind:'collection',prints:Object.fromEntries(content.favorites.filter(id=>typeof list.prints?.[id]?.product==='string' && typeof list.prints[id].language==='string').map(id=>[id,{product:list.prints[id].product,language:list.prints[id].language}])),purchases:Object.fromEntries(content.favorites.map(id=>[id,purchasePrice(list.purchases?.[id]??1)]))}:{kind:'favorites'}) };
  });
  if (value.listOrder !== 'newest-first') lists.reverse();
  if(!lists.some(list=>list.kind!=='collection'))lists.unshift({id:ids.has('preferiti')?'preferiti-1':'preferiti',name:'Preferiti',favorites:[],notes:{}});
  if(!lists.some(list=>list.kind==='collection'))lists.push(collectionList());
  const preferences = value.preferences;
  return { schemaVersion:2,listOrder:'newest-first',lists,
    defaultListId:lists.some(l=>l.kind!=='collection' && l.id===value.defaultListId) ? value.defaultListId : null,
    defaultCollectionId:lists.some(l=>l.kind==='collection' && l.id===value.defaultCollectionId) ? value.defaultCollectionId : null,
    ...(['pokemon','onepiece'].includes(preferences?.game) && ['it','en','fr'].includes(preferences?.language) ? {preferences:{game:preferences.game,language:preferences.language,savedAt:Number.isSafeInteger(preferences.savedAt) ? preferences.savedAt : 0}} : {})
  };
}
function importListContent(library, listId, value, cards = []) {
  const incoming = Array.isArray(value?.cards) ? portableContent(value,cards) : validateCollection(value);
  if (!library.lists.some(list => list.id === listId)) throw new Error('La lista scelta non è più disponibile.');
  return { ...library, lists: library.lists.map(list => {
    if (list.id !== listId) return list;
    const favorites=[...new Set([...list.favorites,...incoming.favorites])];
    const imported={...list,favorites,notes:{...list.notes,...incoming.notes}};
    if (list.kind !== 'collection') return imported;
    return {...imported,purchases:Object.fromEntries(favorites.map(id=>[id,purchasePrice(incoming.purchases?.[id]??list.purchases?.[id]??1)])),
      prints:{...list.prints,...incoming.prints}};
  }) };
}
function assignFavoriteLists(library, id, listIds, price, purchaseListId) {
  const selected = new Set(listIds);
  return { ...library, lists: library.lists.map(list => {
    const exists = list.favorites.includes(id), wanted = selected.has(list.id);
    const listPrice=!purchaseListId || list.id===purchaseListId ? price : undefined;
    const updatePrice = wanted && list.kind==='collection' && listPrice!==undefined;
    if (exists===wanted && !updatePrice) return list;
    if (list.kind === 'collection' && !exists && wanted && (!Number.isFinite(listPrice) || listPrice < 0 || listPrice > MAX_PURCHASE_PRICE)) throw Error('Prezzo di acquisto non valido.');
    const favorites = wanted ? exists ? list.favorites : [...list.favorites, id] : list.favorites.filter(value => value !== id);
    const purchases=list.kind==='collection'?Object.fromEntries(favorites.map(key=>[key,key===id?purchasePrice(listPrice??list.purchases?.[key]??1):list.purchases?.[key]??1])):null;
    const prints = purchases ? Object.fromEntries(Object.entries(list.prints || {}).filter(([key])=>Object.hasOwn(purchases,key))) : null;
    return { ...list, favorites,...(purchases?{purchases,prints}:{}) };
  }) };
}
function saveFavoriteSelection(library, cardId, listIds, price, purchaseListId) {
  if (!cardId || !listIds.length || listIds.some(id=>!library.lists.some(list=>list.id===id))) throw new Error('Seleziona almeno una lista.');
  return assignFavoriteLists(library, cardId, listIds, price, purchaseListId);
}
function listChangeMessages(name,lists,previous,next) {
  const messages=[];
  for (const list of lists) {
    const was=previous.includes(list.id), is=next.includes(list.id);
    if (was===is) continue;
    if (list.kind==='collection' && !list.customName && list.name==='Collezione') messages.push(`${name} ${is?'inserito nella Collezione':'rimosso dalla Collezione'}`);
    else messages.push(`${name} ${is?'inserito in':'rimosso da'} ${listDisplayName(list)}`);
  }
  return messages;
}
function clearFavoriteList(library, listId) {
  if (!library.lists.some(list=>list.id===listId)) throw new Error('Lista non disponibile.');
  return {...library,lists:library.lists.map(list=>list.id===listId ? {...list,favorites:[],notes:{},...(list.kind==='collection'?{purchases:{},prints:{}}:{})} : list)};
}
function loadCollection(storage) {
  const current = storage.getItem(STORAGE_KEY);
  const legacy = current ? null : LEGACY_STORAGE_KEYS.map(key => storage.getItem(key)).find(Boolean);
  const value = current || legacy ? JSON.parse(current || legacy) : null;
  return { collection: value ? validateLibrary(value) : emptyLibrary(), needsMigration: !!value && (!current || value.schemaVersion === 1 || value.listOrder !== 'newest-first') };
}

function filterOwnedCards(ids,cards,filters) {
  const matchesSearch=searchMatcher(filters.query);
  return ids.map(id=>cards.get(id)).filter(card=>card && (!matchesSearch || matchesSearch(cardFilterData(card).text)));
}

function syncPurchaseEditor(input) {
  const confirm=input.closest('.purchase-price-controls').querySelector('[data-confirm-price]');
  try { confirm.disabled=parsePurchaseInput(input.value)===parsePurchaseInput(input.dataset.savedPrice); }
  catch { confirm.disabled=true; }
}
function updatePurchaseEditor(input,amount,reset=false) {
  if (reset || input.dataset.savedPrice===undefined) input.value=input.dataset.validPrice='';
  input.dataset.savedPrice=purchaseInputValue(amount);
  input.placeholder=amount.toFixed(2).replace('.',',');
  syncPurchaseEditor(input);
}
