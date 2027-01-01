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
      const id=currentPrintId(entry.variant),card=byId.get(id);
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

// Older exports and Firestore lists can reference a second scan of the same print.
const mergedPrintIds = new Map(Object.entries({
  "op-TCG634529": "op-complete-en-P-081",
  "op-TCG634530": "op-complete-en-P-081_p1",
  "op-TCG649246": "op-complete-en-P-092_p1",
  "op-TCG649247": "op-complete-en-P-092_p2",
  "op-TCG671884": "op-complete-en-P-096_p1",
  "op-TCG686458": "op-complete-en-P-115_p1",
  "op-TCG697484": "op-complete-en-P-135_p1",
  "op-TCG509460": "op-OP01-101AA",
  "op-TCG509461": "op-OP02-106AA",
  "op-TCG646739": "op-complete-en-P-091",
  "op-TCG675735": "op-complete-en-P-097",
  "op-OP06-022_p3@ST28": "op-OP06-022_p3",
  "op-OP05-036@PRB02": "op-complete-ja-OP05-036_p2",
  "op-TCG546673": "op-OP01-029AA",
  "op-TCG546676": "op-OP01-057AA",
  "op-OP01-114AA": "op-TCG587223",
  "op-TCG546666": "op-OP02-005AA",
  "op-TCG546669": "op-OP02-036AA1",
  "op-TCG546667": "op-OP02-106AA2",
  "op-TCG546674": "op-OP02-117AA",
  "op-OP03-055AA": "op-TCG587229",
  "op-TCG546677": "op-OP03-121AA",
  "op-complete-ja-OP04-032_p3": "op-OP04-032_p4",
  "op-TCG626667": "op-OP04-032_p4",
  "op-complete-ja-OP04-105_p2": "op-OP04-105_p1",
  "op-TCG546670": "op-OP04-105_p1",
  "op-complete-ja-OP05-004_p1": "op-OP05-004_p2",
  "op-TCG626668": "op-OP05-004_p2",
  "op-complete-ja-OP06-016_p1": "op-OP06-016_p1",
  "op-TCG626669": "op-OP06-016_p1",
  "op-complete-ja-OP06-090_p1": "op-OP06-090_p1",
  "op-TCG626671": "op-OP06-090_p1",
  "op-complete-ja-OP07-057_p1": "op-OP07-057_p1",
  "op-TCG649684": "op-OP07-057_p1",
  "op-complete-ja-OP08-036_p1": "op-OP08-036_p1",
  "op-TCG657831": "op-OP08-036_p1",
  "op-complete-ja-OP08-099_p2": "op-OP08-099_p2",
  "op-TCG649685": "op-OP08-099_p2",
  "op-complete-ja-OP09-008_p1": "op-OP09-008_p1",
  "op-TCG649686": "op-OP09-008_p1",
  "op-complete-ja-OP09-070_p1": "op-OP09-070_p1",
  "op-TCG649687": "op-OP09-070_p1",
  "op-complete-ja-OP10-028_p1": "op-OP10-028_p1",
  "op-TCG649691": "op-OP10-028_p1",
  "op-complete-ja-OP10-049_p1": "op-OP10-049_p1",
  "op-TCG649692": "op-OP10-049_p1",
  "op-complete-ja-OP10-092_p1": "op-OP10-092_p3",
  "op-TCG649693": "op-OP10-092_p3",
  "op-complete-ja-OP11-060_p1": "op-OP11-060_p1",
  "op-TCG657830": "op-OP11-060_p1",
  "op-complete-ja-OP12-006_p1": "op-OP12-006_p1",
  "op-TCG657829": "op-OP12-006_p1",
  "op-complete-ja-OP12-026_p1": "op-OP12-026_p1",
  "op-TCG657828": "op-OP12-026_p1",
  "op-complete-ja-OP12-051_p1": "op-OP12-051_p1",
  "op-TCG657827": "op-OP12-051_p1",
  "op-complete-ja-OP12-112_p2": "op-OP12-112_p1",
  "op-TCG657825": "op-OP12-112_p1",
  "op-complete-ja-OP13-043_p1": "op-OP13-043_p1",
  "op-TCG694878": "op-OP13-043_p1",
  "op-complete-ja-OP13-063_p1": "op-OP13-063_p1",
  "op-TCG657824": "op-OP13-063_p1",
  "op-complete-ja-OP13-086_p1": "op-OP13-086_p1",
  "op-TCG657823": "op-OP13-086_p1",
  "op-complete-ja-EB02-041_p1": "op-complete-en-EB02-041_p1",
  "op-TCG657833": "op-complete-en-EB02-041_p1",
  "op-complete-ja-EB04-028_p1": "op-complete-en-EB04-028_p1",
  "op-TCG694875": "op-complete-en-EB04-028_p1",
  "op-complete-ja-OP07-037_p1": "op-complete-en-OP07-037_p1",
  "op-TCG649683": "op-complete-en-OP07-037_p1",
  "op-complete-ja-OP07-116_p2": "op-complete-en-OP07-116_p2",
  "op-TCG657832": "op-complete-en-OP07-116_p2",
  "op-complete-ja-OP08-040_p1": "op-complete-en-OP08-040_p1",
  "op-TCG626672": "op-complete-en-OP08-040_p1",
  "op-complete-ja-OP09-077_p2": "op-complete-en-OP09-077_p2",
  "op-TCG649688": "op-complete-en-OP09-077_p2",
  "op-complete-ja-OP09-095_p1": "op-complete-en-OP09-095_p1",
  "op-TCG649689": "op-complete-en-OP09-095_p1",
  "op-complete-ja-OP09-117_p1": "op-complete-en-OP09-117_p1",
  "op-TCG649690": "op-complete-en-OP09-117_p1",
  "op-complete-ja-OP10-108_p2": "op-complete-en-OP10-108_p2",
  "op-TCG694876": "op-complete-en-OP10-108_p2",
  "op-complete-ja-OP12-098_p1": "op-complete-en-OP12-098_p1",
  "op-TCG657826": "op-complete-en-OP12-098_p1",
  "op-complete-ja-OP13-037_p1": "op-complete-en-OP13-037_p2",
  "op-TCG694877": "op-complete-en-OP13-037_p2",
  "op-complete-ja-OP13-072_p1": "op-complete-en-OP13-072_p1",
  "op-TCG694879": "op-complete-en-OP13-072_p1",
  "op-complete-ja-OP13-092_p1": "op-complete-en-OP13-092_p1",
  "op-TCG694880": "op-complete-en-OP13-092_p1",
  "op-complete-ja-OP14-014_p1": "op-complete-en-OP14-014_p1",
  "op-TCG694881": "op-complete-en-OP14-014_p1",
  "op-complete-ja-OP14-037_p1": "op-complete-en-OP14-037_p1",
  "op-TCG694882": "op-complete-en-OP14-037_p1",
  "op-complete-ja-OP14-099_p1": "op-complete-en-OP14-099_p1",
  "op-TCG694883": "op-complete-en-OP14-099_p1",
  "op-complete-ja-OP15-075_p1": "op-complete-en-OP15-075_p1",
  "op-TCG694884": "op-complete-en-OP15-075_p1",
  "op-complete-ja-OP15-108_p1": "op-complete-en-OP15-108_p1",
  "op-TCG694885": "op-complete-en-OP15-108_p1",
  "op-complete-ja-ST03-012_p2": "op-complete-en-ST03-012_p1",
  "op-TCG546672": "op-complete-en-ST03-012_p1",
  "op-complete-ja-ST03-017_p2": "op-complete-en-ST03-017_p1",
  "op-TCG546668": "op-complete-en-ST03-017_p1",
  "op-complete-ja-ST04-002_p1": "op-complete-en-ST04-002_p1",
  "op-TCG627239": "op-complete-en-ST04-002_p1",
  "op-complete-ja-ST04-016_p2": "op-complete-en-ST04-016_p4",
  "op-TCG546671": "op-complete-en-ST04-016_p4",
  "op-complete-ja-ST05-002_p2": "op-complete-en-ST05-002_p1",
  "op-TCG627320": "op-complete-en-ST05-002_p1",
  "op-complete-ja-ST05-014_p3": "op-complete-en-ST05-014_p1",
  "op-TCG546675": "op-complete-en-ST05-014_p1",
  "op-complete-ja-ST13-012_p2": "op-complete-en-ST13-012_p2",
  "op-TCG627456": "op-complete-en-ST13-012_p2",
  "op-complete-ja-ST21-003_p3": "op-complete-en-ST21-003_p3",
  "op-TCG694886": "op-complete-en-ST21-003_p3",
  "op-complete-ja-ST21-017_p1": "op-complete-en-ST21-017_p1",
  "op-TCG657484": "op-complete-en-ST21-017_p1",
  "op-complete-ja-OP04-095_p1": "op-TCG587231",
  "op-complete-ja-OP05-005_p1": "op-TCG587221",
  "op-complete-ja-OP05-019_p1": "op-TCG587227",
  "op-complete-ja-OP05-114_p1": "op-TCG587232",
  "op-complete-ja-OP06-038_p1": "op-TCG587228",
  "op-complete-ja-OP06-104_p1": "op-TCG587226",
  "op-complete-ja-ST02-004_p2": "op-TCG587222",
  "op-complete-ja-ST03-013_p1": "op-TCG587224",
  "op-complete-ja-ST04-017_p1": "op-TCG587230",
  "op-complete-ja-ST06-008_p1": "op-TCG587225",
  "op-TCG626673": "op-complete-en-P-072",
  "op-complete-ja-P-072_p1": "op-complete-en-P-072",
  "op-complete-en-P-073_p1": "op-TCG626674",
  "op-complete-ja-P-073_p1": "op-TCG626674",
  "op-complete-en-P-074_p1": "op-TCG626675",
  "op-complete-ja-P-074_p1": "op-TCG626675",
  "op-complete-en-P-075_p1": "op-TCG627095",
  "op-complete-ja-P-075_p1": "op-TCG627095",
  "op-TCG564250": "op-complete-en-P-001_p6",
  "op-TCG564255": "op-complete-en-P-030_p3",
  "op-TCG546710": "op-complete-en-P-047_p1",
  "op-TCG546717": "op-complete-en-P-048_p1",
  "op-TCG546716": "op-complete-en-P-049_p1",
  "op-TCG546719": "op-complete-en-P-050_p1",
  "op-TCG546720": "op-complete-en-P-051_p1",
  "op-TCG546713": "op-complete-en-P-052_p1",
  "op-TCG546712": "op-complete-en-P-053_p4",
  "op-TCG546715": "op-complete-en-P-055_p4",
  "op-TCG546718": "op-complete-en-P-056_p1",
  "op-TCG504471": "op-OP01-021AA3",
  "op-TCG564259": "op-complete-en-ST04-011_p2",
  "op-TCG717032": "op-complete-en-P-152",
  "op-TCG717033": "op-complete-en-P-153",
  "op-TCG717034": "op-complete-en-P-154",
  "op-OP05-036_p1": "op-TCG539174",
  "op-unverified-OP05-036AA1": "op-complete-ja-OP05-036_p1"
}));
const currentPrintId = id => mergedPrintIds.get(id) || id;
function migratePrintFields(list) {
  const migrate = fields => {
    const result = {...fields};
    for (const [id,value] of Object.entries(fields || {})) {
      if (!mergedPrintIds.has(id)) continue;
      result[currentPrintId(id)] ??= value;
      delete result[id];
    }
    return result;
  };
  return {...list,prints:migrate(list.prints),purchases:migrate(list.purchases)};
}

function validateCollection(value, knownIds) {
  if (!value || value.schemaVersion !== 1 || !Array.isArray(value.favorites) || value.favorites.some(x => typeof x !== 'string') || !value.notes || typeof value.notes !== 'object' || Array.isArray(value.notes)) {
    throw new Error('Questo file non è un backup TCG Art Atlas valido.');
  }
  const ids = knownIds ? new Set(knownIds) : null;
  const notes = {};
  for (const [id, note] of Object.entries(value.notes)) {
    if (typeof note !== 'string' || note.length > 5000) throw new Error('Il backup contiene note non valide (massimo 5.000 caratteri).');
    const key=currentPrintId(id);
    if (!ids || ids.has(key)) notes[key] = note;
  }
  return { schemaVersion: 1, favorites: [...new Set(value.favorites.map(currentPrintId))].filter(id => !ids || ids.has(id)), notes };
}

function editBinderPage(binder,page,add){
  const {size,pages,slots}=binder,count=size**2,total=pages[size],positions=slots[size];
  if(!Number.isInteger(page)||page<0||page>total||(!add&&page===total))return false;
  if(add&&(emptyBinderPages(binder)>=10||(total+1)*count>1000000))return false;
  const next={};
  for(const [pos,id] of Object.entries(positions)){
    const index=Math.floor(pos/count);
    if(!add&&index===page)continue;
    next[index<page?pos:Number(pos)+(add?count:-count)]=id;
  }
  slots[size]=next;
  pages[size]+=add?1:-1;
  return true;
}
function emptyBinderPages({size,pages,slots}){
  return pages[size]-new Set(Object.keys(slots[size]).map(pos=>Math.floor(pos/(size*size)))).size;
}
function cleanBinder(binder,ids){
  if(!binder || typeof binder!=='object')return {};
  const allowed=new Set(ids);
  const slots={};
  for(const size of [2,3]){
    const seen=new Set();
    slots[size]={};
    for(const [index,id] of Object.entries(binder.slots?.[size]||{})){
      if(!/^(0|[1-9][0-9]{0,5})$/.test(index)||!allowed.has(id)||seen.has(id))continue;
      slots[size][index]=id;
      seen.add(id);
    }
  }
  const pages={};
  for(const size of [2,3]){
    const requested=binder.pages?.[size];
    pages[size]=Number.isSafeInteger(requested)&&requested>=0&&requested<=Math.floor(1000000/(size*size))?requested:1;
    const count=size*size;
    const positions=Object.keys(slots[size]);
    for(const pos of positions)pages[size]=Math.max(pages[size],1+Math.floor(pos/count));
    // Removing the last card can create an eleventh blank leaf. Keep the first ten gaps.
    const extra=emptyBinderPages({size,pages,slots})-10;
    if(extra>0){
      const compacted={};
      let prior=-1,occupied=0;
      for(const pos of positions){
        const page=Math.floor(pos/count);
        if(page!==prior){occupied++;prior=page}
        const dest=Math.min(page,occupied-1+10);
        compacted[dest*count+pos%count]=slots[size][pos];
      }
      slots[size]=compacted;
      pages[size]-=extra;
    }
  }
  return {binder:{pages,size:binder.size===2?2:3,color:typeof binder.color==='string'&&/^#[0-9a-f]{6}$/i.test(binder.color)?binder.color:'#49394c',compact:binder.compact===true,slots}};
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
    list=migratePrintFields(list);
    const personal=list.kind==='collection'||list.id==='collection'||(!list.kind && normalize(list.name)==='collezione');
    return { ...cleanBinder(list.binder,content.favorites), id: list.id, name: list.name.trim(), ...(list.customName === true ? {customName:true} : {}), favorites: content.favorites, notes: content.notes,...(personal?{kind:'collection',prints:Object.fromEntries(content.favorites.filter(id=>typeof list.prints?.[id]?.product==='string' && typeof list.prints[id].language==='string').map(id=>[id,{product:list.prints[id].product,language:list.prints[id].language}])),purchases:Object.fromEntries(content.favorites.map(id=>[id,purchasePrice(list.purchases?.[id]??1)]))}:{kind:'favorites'}) };
  });
  if (value.listOrder !== 'newest-first') lists.reverse();
  if(!lists.some(list=>list.kind!=='collection'))lists.unshift({id:ids.has('preferiti')?'preferiti-1':'preferiti',name:'Preferiti',favorites:[],notes:{}});
  if(!lists.some(list=>list.kind==='collection'))lists.push(collectionList());
  const guestImports={};
  for(const [key,seen] of Object.entries(value.guestImports||{})){
    if(/^guest-[a-f0-9]{64}$/.test(key) && Array.isArray(seen) && seen.every(id=>typeof id==='string')){
      guestImports[key]=[...new Set(seen.map(currentPrintId))];
    }
  }
  const preferences = value.preferences;
  return { schemaVersion:2,listOrder:'newest-first',lists,
    ...(Object.keys(guestImports).length?{guestImports}:{}),
    ...(['EUR','USD'].includes(value.currency)?{currency:value.currency}:{}),
    defaultListId:lists.some(l=>l.kind!=='collection' && l.id===value.defaultListId) ? value.defaultListId : null,
    defaultCollectionId:lists.some(l=>l.kind==='collection' && l.id===value.defaultCollectionId) ? value.defaultCollectionId : null,
    ...(['pokemon','onepiece'].includes(preferences?.game) && ['it','en','fr'].includes(preferences?.language) ? {preferences:{...(preferences.noticeClosed?{noticeClosed:true}:{}),game:preferences.game,language:preferences.language,savedAt:Number.isSafeInteger(preferences.savedAt) ? preferences.savedAt : 0}} : {})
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
    return { ...list, ...cleanBinder(list.binder,favorites), favorites,...(purchases?{purchases,prints}:{}) };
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
  return {...library,lists:library.lists.map(list=>list.id===listId ? {...list,...cleanBinder(list.binder,[]),favorites:[],notes:{},...(list.kind==='collection'?{purchases:{},prints:{}}:{})} : list)};
}
function guestListHasContent(list,guest){
  const binder=list.binder;
  return list.favorites.length || Object.keys(list.notes).length || list.customName ||
    !['preferiti','collection'].includes(list.id) ||
    list.name!==(list.kind==='collection'?'Collezione':'Preferiti') ||
    [guest.defaultListId,guest.defaultCollectionId].includes(list.id) ||
    (binder && (binder.size!==3 || binder.compact || binder.color!=='#49394c' ||
      Object.values(binder.pages).some(pages=>pages!==1)));
}
async function guestImportId(value){
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))));
  return 'guest-'+Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('');
}
// User-created lists already have UUIDs. Default IDs are shared across browsers.
async function guestListCopies(guest,origin,account,aliases={}){
  const sources=guest.lists.filter(list=>guestListHasContent(list,guest));
  const legacy=account?.lists.filter(l=>l.id.startsWith('guest-') && !account.guestImports?.[l.id])||[];
  return Promise.all(sources.map(async list=>{
    const standard=['preferiti','collection'].includes(list.id);
    const stable=await guestImportId([standard?origin:'custom',list.id]);
    // Only link pre-migration copies when the old snapshot is an exact match.
    if(legacy.length && !aliases[stable]){
      const old=await guestImportId(list);
      if(legacy.some(l=>l.id===old))aliases[stable]={id:old,seen:list.favorites};
      else {
        // A guest may already have added cards before the first upgraded login.
        // Recreate only the original identity fields, never match by name alone.
        for(const candidate of legacy){
          if(candidate.kind!==list.kind)continue;
          const original={...candidate,id:list.id,name:list.name,customName:list.customName};
          if(await guestImportId(original)===candidate.id){
            aliases[stable]={id:candidate.id,seen:candidate.favorites};
            break;
          }
        }
      }
    }
    const previous=aliases[stable];
    return {...list,id:previous?.id||stable,legacySeen:previous?.seen,name:listDisplayName(list),customName:true};
  }));
}

function guestCopyName(lists,copy){
  const names=new Set(lists.filter(item=>item.kind===copy.kind)
    .flatMap(item=>[normalize(item.name),normalize(listDisplayName(item))]));
  let name=copy.name;
  const base=name.replace(/ \([1-9]\d*\)$/,'');
  for(let n=1;names.has(normalize(name));n++){
    const suffix=' ('+n+')';
    name=base.slice(0,80-suffix.length).trimEnd()+suffix;
  }
  return name;
}

function addUnseenGuestCards(current,copy,additions){
  const updated={...current,favorites:[...current.favorites,...additions]};
  for(const field of ['notes','purchases','prints']){
    if(!copy[field])continue;
    const extra=Object.fromEntries(additions.filter(id=>Object.hasOwn(copy[field],id)).map(id=>[id,copy[field][id]]));
    updated[field]={...extra,...current[field]};
  }
  return updated;
}

// The ledger survives deletion. Only unseen cards can be added to an existing copy.
function appendGuestLists(account,copies,preview=[]){
  const lists=[...account.lists],guestImports={...account.guestImports};
  for(const {legacySeen,...copy} of copies){
    const index=lists.findIndex(item=>item.id===copy.id);
    const seen=guestImports[copy.id]||legacySeen;
    if(index<0){
      if(seen)continue;
      const list={...copy,name:guestCopyName(lists,copy)};
      lists.push(list);
      guestImports[copy.id]=[...copy.favorites];
      preview.push(list);
      continue;
    }
    const current=lists[index];
    if(!seen || current.kind!==copy.kind)continue;
    const known=new Set([...seen,...current.favorites]);
    const additions=copy.favorites.filter(id=>!known.has(id));
    if(!additions.length)continue;
    lists[index]=addUnseenGuestCards(current,copy,additions);
    guestImports[copy.id]=[...new Set([...seen,...copy.favorites])];
    preview.push({...current,favorites:additions,update:true});
  }
  return validateLibrary({...account,lists,guestImports});
}

function loadCollection(storage) {
  const current = storage.getItem(STORAGE_KEY);
  const legacy = current ? null : LEGACY_STORAGE_KEYS.map(key => storage.getItem(key)).find(Boolean);
  const value = current || legacy ? JSON.parse(current || legacy) : null;
  return { collection: value ? validateLibrary(value) : emptyLibrary(), needsMigration: !!value && (!current || value.schemaVersion === 1 || value.listOrder !== 'newest-first') };
}

// Count against the other active filter, so a redundant or empty choice stays disabled.
function listCardSelection(ids,owned,unpriced,checks) {
  let canHideOwned=false,canShowMissing=false,canHidePriced=false,canShowUnpriced=false;
  const visible=new Set();
  for(const id of ids){
    const missing=!owned.has(id), noPrice=unpriced?.has(id);
    const matchesPrice=!checks.unpriced || noPrice;
    const matchesOwnership=!checks.absent || missing;
    if(matchesPrice){
      if(missing)canShowMissing=true;else canHideOwned=true;
    }
    if(matchesOwnership){
      if(noPrice)canShowUnpriced=true;else canHidePriced=true;
    }
    if(matchesOwnership && matchesPrice)visible.add(id);
  }
  return {visible,absent:canHideOwned && canShowMissing,unpriced:canHidePriced && canShowUnpriced};
}

function listAmount(amount,currency,rate,locale){
  const usd=currency==='USD';
  const value=usd && amount!==0 ? amount*rate : amount;
  if(!Number.isFinite(value))return '—';
  return (usd?'$':'€')+'\u00a0'+value.toLocaleString(locale,{minimumFractionDigits:2,maximumFractionDigits:2});
}

function listSpending(list){
  if(list.kind!=='collection')return 0;
  const cents=list.favorites.reduce((sum,id)=>sum+Math.round((list.purchases?.[id]??0)*100),0);
  return cents/100;
}

function filterOwnedCards(ids,cards,filters) {
  const matchesSearch=searchMatcher(filters.query);
  return ids.map(id=>cards.get(id)).filter(card=>card && (!matchesSearch || matchesSearch(searchableCardText(card,filters.expansionNames,false,filters.effectLanguage))));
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
