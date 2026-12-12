const STORAGE_KEY = 'tcg-art-atlas.collection.v1';
const LEGACY_STORAGE_KEYS = ['tcg-art-collector.collection.v1', 'clist.collection.v1'];
const emptyCollection = () => ({ schemaVersion: 1, favorites: [], notes: {} });
function cardmarketQuote(data, card, productId, language) {
  const entry = !data?.game || data.game === card.game ? priceEntry(data,card.id,productId,language) : undefined;
  const marketLanguage = {en:1,ja:7}[language];
  const game = card.game === 'pokemon' ? 'Pokemon' : 'OnePiece';
  const savedLink = card.marketLinks?.[language];
  const directLink = typeof savedLink === 'string' && savedLink.startsWith(`https://www.cardmarket.com/en/${game}/Products/Singles/`) ? savedLink : null;
  if (!Number.isInteger(entry?.idProduct) || entry.idProduct <= 0 || !marketLanguage) {
    const search = card.game === 'pokemon' ? [card.name,String(cardExportCode(card) || '').split('/')[0]].filter(Boolean).join(' ') : card.code === 'DON!!' ? 'Don!! '+productId : card.code || card.name;
    return {price:'N.D.',hasTrend:false,metric:null,matched:!!directLink,date:data?.createdAt?.slice(0,10)||'',url:directLink || `https://www.cardmarket.com/en/${game}/Products/Search?searchString=${encodeURIComponent(search)}${marketLanguage ? '&language='+marketLanguage : ''}`};
  }
  const hasTrend = Number.isFinite(entry.trend) && entry.trend > 0;
  const metric = marketPriceMetric(entry);
  return {idProduct:entry.idProduct,price:metric ? new Intl.NumberFormat('it-IT', {style:'currency', currency:'EUR'}).format(entry[metric]) : 'N.D.', hasTrend, metric, matched:true, sourceName:entry.sourceName || '', date:data.createdAt?.slice(0,10) || '', url:directLink || `https://www.cardmarket.com/${game}/Products?idProduct=${entry.idProduct}&language=${marketLanguage}`};
}
function marketPriceMetric(entry) {
  return entry && ['trend','low','avg1','avg7','avg30','avg'].find(field => Number.isFinite(entry[field]) && entry[field] > 0) || null;
}
const priceIndexes = new WeakMap();
function priceEntry(guide,cardId,product,language){
  if(!guide)return;
  let index=priceIndexes.get(guide);
  if(!index){
    index=new Map(guide.entries.map(entry=>[JSON.stringify([entry.cardId,entry.productId,entry.language]),entry]));
    priceIndexes.set(guide,index);
  }
  return index.get(JSON.stringify([cardId,product,language]));
}
const cardmarketPricesRequests = new Map();
function loadCardmarketPrices(game = 'onepiece') {
  const file = {onepiece:'cardmarket-prices.json',pokemon:'cardmarket-pokemon-prices.json'}[game];
  if (!file) return Promise.reject(new Error('Gioco non supportato'));
  if (cardmarketPricesRequests.has(game)) return cardmarketPricesRequests.get(game);
  const request = fetch('./'+file, {cache:'no-cache'}).then(response => {
    if (!response.ok) throw new Error('Listino non disponibile');
    return response.json();
  }).then(data => {
    if (data.game !== game || !Array.isArray(data.entries)) throw new Error('Listino del gioco errato');
    return data;
  }).catch(error => {cardmarketPricesRequests.delete(game); throw error;});
  cardmarketPricesRequests.set(game, request);
  return request;
}

const collectionList = () => ({id:'collection',name:'Collezione',kind:'collection',favorites:[],notes:{},prints:{},purchases:{}});
const emptyLibrary = () => ({ schemaVersion: 2, listOrder: 'newest-first', lists: [{ id: 'preferiti', name: 'Preferiti', favorites: [], notes: {} },collectionList()], defaultListId: null });
const MAX_PURCHASE_PRICE = 999999.99;
function purchasePrice(value=1){
  const amount=Number(value);
  if(!Number.isFinite(amount)||amount<0||amount>1000000)throw Error('Prezzo di acquisto non valido.');
  return Math.min(MAX_PURCHASE_PRICE,Math.round(amount*100)/100);
}
function parsePurchaseInput(value) {
  if (!/^\d{1,6}(?:,\d{1,2})?$/.test(value)) throw Error('Prezzo di acquisto non valido.');
  return Number(value.replace(',','.'));
}
const purchaseInputValue = amount => String(amount).replace('.',',');
const normalize = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const activeSearchQuery = value => {
  const query = normalize(value || '').trim().replace(/\s+/g,' ');
  return query.replace(/\s/g,'').length >= 2 ? query : '';
};
function bindSearchInput(input, state, key, redraw, {delay = 0, active = () => true} = {}) {
  let timer;
  input.addEventListener('input', event => {
    const previous = activeSearchQuery(state[key]);
    state[key] = event.target.value;
    if (activeSearchQuery(state[key]) !== previous) {
      if (timer !== undefined) clearTimeout(timer);
      const update = () => { if (active()) redraw(); };
      if (delay && activeSearchQuery(state[key])) timer = setTimeout(update,delay);
      else update();
    }
  });
}

const traitNames = { Grass: 'Erba', Fire: 'Fuoco', Water: 'Acqua', Lightning: 'Elettro', Psychic: 'Psico', Fighting: 'Lotta', Darkness: 'Buio', Metal: 'Acciaio', Dragon: 'Drago', Fairy: 'Folletto', Colorless: 'Incolore', Trainer: 'Addestramento', Stadium: 'Stadio', Energy: 'Energia', Extra: 'Extra', Unknown: 'Non indicato', Red: 'Rosso', Green: 'Verde', Blue: 'Blu', Purple: 'Viola', Black: 'Nero', Yellow: 'Giallo' };
const categoryNames = { LEADER: 'Leader', CHARACTER: 'Personaggio', EVENT: 'Evento', STAGE: 'Stage', 'DON!!': 'DON!!' };
const onepieceRarityNames = { C: 'Common', UC: 'Uncommon', R: 'Rare', SR: 'Super Rare', SEC: 'Secret Rare', 'SP CARD': 'Special Card', TR: 'Treasure Rare', L: 'Leader' };
const rarityOrders = {
  pokemon: ['Common', 'Uncommon', 'Rare', 'Holo Rare', 'Amazing Rare', 'Double Rare', 'Super Rare', 'Ultra Rare', 'Prism Rare', 'LEGEND', 'Shining Rare', 'Gold Star', 'Promo', 'Unknown'],
  onepiece: ['C', 'UC', 'R', 'SR', 'SEC', 'SP CARD', 'TR', 'L', 'Promo (P)'],
};
const pokemonRarityAliases = {'Common (C)':'Common','Uncommon (U)':'Uncommon','Rare (R)':'Rare','Double Rare (RR)':'Double Rare','Super Rare (SR)':'Super Rare','Ultra Rare (UR)':'Ultra Rare','Unknow':'Unknown'};
const onepieceRarityAliases = {P:'Promo (P)',PR:'Promo (P)',SP:'SP CARD'};
const canonicalRarity = (value, game) => {
  const name = (game === 'pokemon' ? pokemonRarityAliases[value] : onepieceRarityAliases[value]) || value;
  return game === 'pokemon' && typeof name === 'string' ? name.replace(/\s+\([^()]+\)$/, '') : name;
};
const cardRarities = card => card.game === 'onepiece' && card.category === 'DON!!' ? [] : [...new Set((card.rarities || [card.rarity]).filter(Boolean).map(value => canonicalRarity(value,card.game)))];
const traitColors = {Grass:'#8bd58b',Fire:'#ff9878',Water:'#82bfff',Lightning:'#ffe05a',Psychic:'#d9a1ec',Fighting:'#e8a17b',Darkness:'#b7a9d2',Metal:'#b9cbd5',Dragon:'#d8bd74',Fairy:'#f2accf',Colorless:'#e1e3e8',Trainer:'#b9c5de',Stadium:'#9ccdb2',Energy:'#e9d497',Extra:'#c7b9e9',Unknown:'#a6adbf',Red:'#ff8585',Green:'#88d59c',Blue:'#82bfff',Purple:'#c6a2f4',Black:'#b7bdc9',Yellow:'#ffe05a'};
function orderedTraits(values, game) {
  const last = game === 'pokemon' ? ['Trainer','Stadium','Energy','Extra','Unknown'] : ['Unknown'];
  const rank = value => last.includes(value) ? last.indexOf(value) + 1 : 0;
  return [...new Set(values.filter(value => value && value !== 'DON!!'))].sort((a,b) => rank(a)-rank(b) || (traitNames[a] || a).localeCompare(traitNames[b] || b,'it'));
}
function hasCatalogFilters(filters) {
  return !!(activeSearchQuery(filters.query) || ['sets','categories','rarities','traits'].some(key=>filters[key]?.length) || (filters.game === 'onepiece' && filters.art && filters.art !== 'all'));
}
function catalogSortOptions(game) {
  return [['recent','Uscita più recente'],['oldest','Uscita meno recente'],...(game !== 'pokemon' ? [['index','Numero crescente'],['index-desc','Numero decrescente']] : []),['name','Nome A–Z'],['name-desc','Nome Z–A'],['price-desc','Più costose'],['price','Meno costose']];
}
const numberSort = sort => sort === 'index' || sort === 'index-desc';
const priceSort = sort => sort === 'price' || sort === 'price-desc';
function sortByMarketPrice(cards, sort, priceOf) {
  return cards.map(card=>({card,price:priceOf(card)})).sort((a,b)=>{
    if (!a.price || !b.price) return Number(!a.price)-Number(!b.price);
    return sort === 'price' ? a.price-b.price : b.price-a.price;
  }).map(item=>item.card);
}
function orderByCardNumber(a,b,sort) {
  if (a.game !== b.game) return Number(a.game === 'onepiece')-Number(b.game === 'onepiece');
  if (a.game === 'pokemon') return sort === 'index' ? (a.releaseDate || '').localeCompare(b.releaseDate || '') : (b.releaseDate || '').localeCompare(a.releaseDate || '');
  const comparison = a.code.localeCompare(b.code,'en',{numeric:true});
  return (sort === 'index' ? comparison : -comparison) || Number(a.isAlternative === true)-Number(b.isAlternative === true);
}
function filterDefaultLabel(key, game) {
  return {sets:'Ogni espansione',categories:'Ogni tipo',rarities:'Ogni rarità',traits:game === 'pokemon' ? 'Ogni tipo' : 'Ogni colore'}[key];
}
const defaultCatalogSort = () => 'recent';
const defaultCatalogFilters = game => ({query:'',sets:[],categories:[],rarities:[],traits:[],art:'all',sort:defaultCatalogSort(game)});
const defaultExpansionFilters = game => ({expansionQuery:'',expansionLanguage:game === 'onepiece' ? 'all' : 'en',expansionCategory:game === 'onepiece' ? 'all' : 'expansion'});
function routeSelection(hash, currentGame = 'pokemon') {
  const [name, game, rawSet = ''] = String(hash || '').replace(/^#/, '').split('/');
  const view = !name || name === 'home' ? 'home' : ({illustratore:'illustrator',illustratori:'illustrators',espansioni:'expansions',preferiti:'favorites',collezione:'favorites'})[name] || 'catalog';
  const selectedGame=view === 'illustrator' ? rawSet : game;
  return {view, game:['pokemon','onepiece'].includes(selectedGame) ? selectedGame : currentGame, rawIllustrator:view === 'illustrator' ? game || '' : '', rawSet:view === 'illustrator' ? '' : rawSet};
}
function changeHeaderGame(state, game, {navigate, syncHeader}) {
  if (!['pokemon','onepiece'].includes(game)) return;
  syncHeader(game);
  if (state.game !== game && ['catalog','expansions','illustrators','illustrator'].includes(state.view)) return navigate(state.view,game);
  state.game = game;
}
function preloadHomeImages(urls, {createImage = () => new Image(), connection = globalThis.navigator?.connection, concurrency = 2} = {}) {
  let stopped = false, cursor = 0;
  const pending = new Set(), queue = [...new Set(urls)];
  const stop = () => { stopped = true; for (const image of pending) { image.onload = image.onerror = null; image.removeAttribute('src'); } pending.clear(); };
  if (connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || '')) return stop;
  function next() {
    if (stopped || cursor >= queue.length) return;
    const image = createImage(); pending.add(image);
    image.decoding = 'async'; image.fetchPriority = 'low';
    image.onload = image.onerror = () => { pending.delete(image); image.onload = image.onerror = null; next(); };
    image.src = queue[cursor++];
  }
  for (let i = 0; i < Math.min(concurrency,queue.length); i++) next();
  return stop;
}
function imageAssetURL(image, base, revision) {
  const url = new URL(image.replace(/^\//,''),base);
  url.searchParams.set('v',[revision,'webp82'].filter(Boolean).join('-'));
  return url.href;
}
function rememberViewFilters(memory, state) {
  if (state.view === 'illustrator') { memory.set(`illustrator:${state.game}:${illustratorKey(state.illustrator)}`, {artistCardQuery:state.artistCardQuery,sort:state.sort}); return; }
  const defaults = state.view === 'catalog' ? defaultCatalogFilters(state.game) : state.view === 'expansions' ? defaultExpansionFilters(state.game) : null;
  if (defaults) memory.set(`${state.view}:${state.game}`, Object.fromEntries(Object.keys(defaults).map(key => [key, Array.isArray(state[key]) ? [...state[key]] : state[key]])));
}
function restoredViewFilters(memory, view, game, selectedSets, illustrator = '') {
  const defaults = view === 'expansions' ? defaultExpansionFilters(game) : defaultCatalogFilters(game);
  const restored = {...defaults, ...memory.get(`${view}:${game}`)};
  if (view === 'catalog' && selectedSets !== undefined && selectedSets.join('|') !== restored.sets.join('|')) Object.assign(restored, {sets:selectedSets, ...(selectedSets.includes('onepiece:DOUBLE_PACKS') ? {art:'all'} : {}), sort:defaultCatalogSort(game,selectedSets)});
  if (view === 'illustrator' || view === 'favorites') restored.art = 'all';
  if (view === 'illustrator') Object.assign(restored,{artistCardQuery:''},memory.get(`illustrator:${game}:${illustratorKey(illustrator)}`));
  return restored;
}
const validListName = name => typeof name === 'string' && !!name.trim() && /^[\p{L}\p{N} _.,-]{1,15}$/u.test(name);
function cardExportCode(card) {
  return card.game === 'pokemon' ? (Object.hasOwn(card,'printedNumber') ? card.printedNumber || null : card.number || card.code) : card.code;
}
function cardPrintCode(card) {
  const code = cardExportCode(card);
  return card.game === 'pokemon' ? code ? `#${code}` : 'Senza numero' : code;
}
function cardSearchText(card) {
  // Pokémon source codes often contain an internal expansion slug, not a printed code.
  const numbers = [card.printedNumber, ...[card.number, ...(card.numbers || [])].filter(value=>/^[a-z]*\d+(?:[a-z]|\/\d+)?$/i.test(value))].filter(Boolean);
  const codes = card.game === 'pokemon' ? [cardExportCode(card)] : [card.code, ...(card.codes || [])];
  return normalize([card.name, ...codes, ...numbers, card.illustrator].join(' '));
}
function artistCardSearchText(card, names) {
  return normalize([card.name, ...(card.setIds || [card.setId]).map(id => names?.get(`${card.game}:${id}`) || ''),
    ...(card.productVersions || []).map(product => names?.get(`${card.game}:${product.productId || product.setId}`) || '')].join(' '));
}
function popupLanguages(images) {
  const choices = images.filter(image => image.language !== 'fr');
  return choices.length ? choices : images;
}
function pokemonPrintTypes(card) {
  const names = {holo:'Holo',reverse:'Reverse holo',firstEdition:'1° edizione',wPromo:'W Promo'};
  const values = [...new Set([...(card.printings || [card]).flatMap(print=>print.finishes || []), ...(card.editions || [])])].filter(value=>value && !['normal','standard','non_holo','non holo','non-holo'].includes(normalize(value)));
  return values.map(value=>names[value] || value).join(' · ');
}

function orderedRarities(values, game) {
  const order = rarityOrders[game] || [];
  const rank = value => order.includes(value) ? order.indexOf(value) : order.length;
  return [...new Set(values.filter(value => typeof value === 'string' && value.trim()).map(value => canonicalRarity(value,game)))].sort((a, b) => rank(a) - rank(b));
}
function cardTraits(card) {
  return card.game === 'pokemon' ? card.types?.length ? card.types : [card.category === 'Trainer' ? 'Trainer' : card.category === 'Energy' ? 'Energy' : 'Unknown'] : card.category === 'DON!!' ? [] : card.colors?.length ? card.colors : ['Unknown'];
}
function languageImages(card) {
  const versions = card.imageVersions?.length ? card.imageVersions : [{ language: card.imageLanguage || 'und', image: card.image }];
  return versions.map(version => ({ ...version, language: ({ jp: 'ja', jap: 'ja', ita: 'it', eng: 'en', source: 'und' }[String(version.language).toLowerCase()] || String(version.language).toLowerCase()) }));
}
const matchesAny = (selected, values) => !selected || selected === 'all' || (Array.isArray(selected) ? !selected.length || selected.some(value => values.includes(value)) : values.includes(selected));


function listExportFilename(name) {
  return String(name).trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_') + '_TCGArtAtlas.json';
}

function bindMobileFilterToggle(button, {toggle}) {
  button.addEventListener('click', event => {
    event.preventDefault(); event.stopPropagation();
    toggle(event.detail === 0);
  });
}
function bindOutsideMenuDismiss(menu, root, letClickThrough = () => false) {
  let pointer, consumeClick = false;
  const block = event => { event.preventDefault(); event.stopImmediatePropagation(); };
  root.addEventListener('pointerdown', event => {
    consumeClick = false;
    if (!menu.open || menu.contains(event.target) || letClickThrough(event)) return;
    pointer = event.pointerId;
    consumeClick = true;
    block(event);
  }, true);
  root.addEventListener('pointerup', event => {
    if (pointer !== event.pointerId) return;
    pointer = undefined;
    block(event);
    menu.open = false;
  }, true);
  root.addEventListener('pointercancel', () => { pointer = undefined; consumeClick = false; }, true);
  root.addEventListener('click', event => {
    if (!consumeClick && (!menu.open || menu.contains(event.target))) return;
    if (!consumeClick && letClickThrough(event)) { menu.open = false; return; }
    consumeClick = false;
    block(event);
    menu.open = false;
  }, true);
}
function bindBackToTop(button, {activate, position, stopMomentum, hold = setTimeout, clearHold = clearTimeout}) {
  let pointer, startX, offset, timer, dragging = false, suppressClick = false;
  const finish = () => { clearHold(timer); pointer = undefined; dragging = false; button.classList.remove('dragging'); };
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick = false; dragging = false; pointer = event.pointerId; startX = event.clientX;
    offset = event.clientX - (button.getBoundingClientRect().left + button.offsetWidth / 2);
    if (event.pointerType !== 'mouse') { event.preventDefault(); stopMomentum(); }
    button.setPointerCapture(event.pointerId);
    timer = hold(() => { dragging = true; suppressClick = true; button.classList.add('dragging'); }, 260);
  });
  button.addEventListener('pointermove', event => {
    if (pointer !== event.pointerId) return;
    if (!dragging && Math.abs(event.clientX - startX) > 6) { clearHold(timer); dragging = true; suppressClick = true; button.classList.add('dragging'); }
    if (dragging) position(event.clientX - offset);
  });
  button.addEventListener('pointerup', event => {
    if (pointer !== event.pointerId) return;
    const touchTap = event.pointerType !== 'mouse' && !dragging;
    finish();
    if (touchTap) { event.preventDefault(); suppressClick = true; activate(); }
  });
  button.addEventListener('pointercancel', () => { suppressClick = true; finish(); });
  button.addEventListener('lostpointercapture', finish);
  button.addEventListener('click', event => {
    event.preventDefault(); event.stopPropagation();
    if (suppressClick && event.detail !== 0) { suppressClick = false; return; }
    suppressClick = false; activate();
  });
}

function backToTopPlacement(box, width, height, viewportWidth, viewportHeight, fraction = 1, clientX, gap = 22) {
  const left = Math.max(0, box.left) + 10;
  const right = Math.min(viewportWidth, box.right) - 10;
  const top = Math.max(0, box.top) + 10;
  const bottom = Math.min(viewportHeight, box.bottom) - 10;
  if (right - left < width || bottom - top < height) return null;
  const minX = left + width / 2, maxX = right - width / 2;
  const x = Math.max(minX, Math.min(maxX, clientX ?? minX + (maxX - minX) * fraction));
  const y = Math.max(top, Math.min(viewportHeight - gap - height, bottom - height));
  return {x, y, fraction: maxX > minX ? (x - minX) / (maxX - minX) : fraction};
}

const cardFilterCache = new WeakMap(), catalogFilterCache = new WeakMap();
function cardFilterData(card) {
  let data = cardFilterCache.get(card);
  if (!data) {
    data = {text:cardSearchText(card),sets:(card.setIds || [card.setId]).map(set=>card.game+':'+set),rarities:cardRarities(card),traits:cardTraits(card),artists:illustratorSections(card.illustrator).map(illustratorKey)};
    cardFilterCache.set(card,data);
  }
  return data;
}
function orderedFilterCards(cards, filters) {
  let cache = catalogFilterCache.get(cards);
  if (!cache) { cache = new Map(); catalogFilterCache.set(cards,cache); }
  const key = JSON.stringify([filters.game,filters.sort,filters.game === 'onepiece' && filters.sets?.length === 1]);
  if (cache.has(key)) return cache.get(key);
  const result = cards.filter(card=>filters.game === 'all' || card.game === filters.game);
  if (numberSort(filters.sort)) result.sort((a,b)=>orderByCardNumber(a,b,filters.sort));
  if (filters.sort === 'name-desc') result.sort((a, b) => b.name.localeCompare(a.name, 'it') || a.id.localeCompare(b.id));
  if (filters.sort === 'name') result.sort((a, b) => a.name.localeCompare(b.name, 'it') || a.id.localeCompare(b.id));
  if (filters.sort === 'recent') result.sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || ''));
  if (filters.sort === 'oldest') result.sort((a, b) => (a.releaseDate || '').localeCompare(b.releaseDate || ''));
  // Keep resource cards after playable cards, regardless of the selected sort.
  result.sort((a, b) => Number(a.game === 'onepiece' && a.category === 'DON!!') - Number(b.game === 'onepiece' && b.category === 'DON!!'));
  if(filters.game==='onepiece'){
    const groups=new Map();
    for(const card of result){
      const id=JSON.stringify([card.productId||card.setId,card.code,card.category==='DON!!'?card.id:'']);
      if(!groups.has(id))groups.set(id,[]);
      groups.get(id).push(card);
    }
    cache.set(key,Array.from(groups.values()).flat());
    return cache.get(key);
  }
  cache.set(key,result);
  return result;
}
function filterCards(cards, filters, favorites = []) {
  const query = activeSearchQuery(filters.query).split(' ').filter(Boolean);
  const favoriteSet = favorites instanceof Set ? favorites : new Set(favorites);
  const selectedRarities = (filters.rarities ?? filters.rarity)?.map?.(value=>canonicalRarity(value,filters.game)) || canonicalRarity(filters.rarities ?? filters.rarity,filters.game);
  const selectedSets = filters.sets ?? filters.set;
  const artist = filters.illustrator && illustratorKey(illustratorSectionName(filters.illustrator));
  // Standard artwork is determined across products, before applying set filters.
  const standardCodes = filters.game !== 'pokemon' && filters.art === 'standard' ? new Set(cards.filter(card=>card.game === 'onepiece' && !card.isAlternative && matchesAny(selectedRarities,cardFilterData(card).rarities) && (card.category !== 'DON!!' || matchesAny(selectedSets,cardFilterData(card).sets))).map(cardArtworkKey)) : null;
  return orderedFilterCards(cards,filters).filter(card => {
    const data = cardFilterData(card);
    if (card.game === 'onepiece' && card.category === 'DON!!' && !filters.onlyFavorites && !filters.illustrator && ![].concat(filters.categories || []).includes('DON!!')) return false;
    if (artist && !data.artists.includes(artist) || !matchesAny(filters.categories,[card.category]) || !matchesAny(selectedSets,data.sets) || !matchesAny(selectedRarities,data.rarities) || !matchesAny(filters.traits,data.traits) || filters.onlyFavorites && !favoriteSet.has(card.id)) return false;
    if (card.game !== 'pokemon' && filters.art && filters.art !== 'all' && card.isAlternative !== (filters.art === 'alternative') && !(filters.art === 'standard' && !standardCodes.has(cardArtworkKey(card)))) return false;
    if (!query.length) return true;
    if (filters.searchExpansions && data.expansionNames !== filters.expansionNames) {
      data.expansionNames = filters.expansionNames;
      data.expansionText = artistCardSearchText(card,filters.expansionNames);
    }
    return query.every(word=>(filters.searchExpansions ? data.expansionText ?? artistCardSearchText(card,filters.expansionNames) : data.text).includes(word));
  });
}

function cardArtworkKey(card) {
  const artwork = card.game === 'onepiece' && card.category === 'DON!!' ? card.artworkGroup || card.id : card.game === 'pokemon' && card.artworkGroup ? card.artworkGroup : card.code;
  return `${card.game}:${artwork}`;
}
// Verified Pokemon reprints share an illustration; each printed card keeps its own ID.
function groupCardResults(cards) {
  const groups = new Map();
  for (const card of cards) {
    const key = cardArtworkKey(card);
    const previous = groups.get(key);
    if (!previous || (card.game === 'onepiece' && previous.isAlternative && !card.isAlternative)) groups.set(key, card);
  }
  return [...groups.values()];
}
function visibleCardResults(cards, art = 'standard') {
  if (art === 'standard') return groupCardResults(cards);
  const translations = new Map(), translationKeys = new Map();
  for (const card of cards) {
    const confirmed = card.productVersions?.find(product=>product.translationGroup)?.translationGroup;
    if (confirmed) {
      translationKeys.set(card.id,`confirmed:${card.game}:${confirmed}`);
      continue;
    }
    if (card.game !== 'onepiece' || !card.imageVersions || card.imageVersions.length < 2) continue;
    const signature = JSON.stringify([card.code,(card.productVersions || []).map(product=>product.productId).sort(),card.imageVersions.map(image=>`${image.language}:${image.image}`).sort()]);
    if (!translations.has(signature)) translations.set(signature,[]);
    translations.get(signature).push(card);
  }
  for (const [signature,prints] of translations) {
    if (new Set(prints.map(card=>card.imageLanguage)).size < 2 || !prints.every(card=>card.imageVersions.some(image=>image.language===card.imageLanguage&&image.image===card.image))) continue;
    for (const card of prints) translationKeys.set(card.id,`translation:${signature}`);
  }
  const illustrations = new Map();
  for (const card of cards) {
    // Shared scans and verified translations have one tile; popup editions remain intact.
    const translation = translationKeys.get(card.id);
    const key = card.game === 'pokemon' ? cardArtworkKey(card) : translation || `onepiece:${card.code}:${card.image}`;
    const previous = illustrations.get(key);
    if (!previous || (translation && previous.imageLanguage !== 'en' && card.imageLanguage === 'en')) illustrations.set(key,card);
  }
  return [...illustrations.values()];
}
function cardVariants(cards, card) {
  return cards.filter(other => cardArtworkKey(other) === cardArtworkKey(card))
    .sort((a, b) => Number(a.game === 'onepiece' && a.isAlternative) - Number(b.game === 'onepiece' && b.isAlternative) || (a.releaseDate || '').localeCompare(b.releaseDate || '') || a.id.localeCompare(b.id));
}
// A scan can be reused by several products without hiding those product editions.
function cardProductImages(card, setId) {
  const images = languageImages(card);
  const product = card.productVersions?.find(version => (version.productId || version.setId) === setId) || card.productVersions?.find(version=>version.setId===setId);
  return product ? images.filter(image => product.languages.includes(image.language)) : images;
}
function mergePopupLanguages(versions) {
  const signatures = new Map();
  const signatureFor = version => JSON.stringify([
    version.game === 'onepiece' ? version.productId || version.setId : null,
    version.translationGroup || version.imageVersions.map(image=>`${image.language}:${image.image}`).sort(),
  ]);
  for (const version of versions) {
    const signature = signatureFor(version);
    if (!signatures.has(signature)) signatures.set(signature, []);
    signatures.get(signature).push(version);
  }
  const combined = [], handled = new Set();
  for (const version of versions) {
    if (handled.has(version)) continue;
    const signature = signatureFor(version);
    const peers = signatures.get(signature);
    const languages = new Set(peers.map(peer=>peer.imageLanguage));
    // Reciprocal scan pairs identify translations, not merely a shared illustration.
    const exclusive = version.translationGroup || !versions.some(other=>(version.game !== 'onepiece' || other.productId === version.productId) && !peers.includes(other) && version.imageVersions.some(image=>image.image===other.image));
    const uniquePrints = version.game === 'onepiece' || languages.size === peers.length && new Set(peers.map(peer=>peer.id)).size === peers.length;
    const translations = languages.size > 1 && uniquePrints && exclusive && peers.every(peer=>peer.imageVersions.some(image=>image.language===peer.imageLanguage && image.image===peer.image));
    const prints = translations ? peers : [version];
    prints.forEach(print=>handled.add(print));
    const primary = prints.find(print=>print.imageLanguage==='en') || version;
    const languagePrints = translations && primary.game==='onepiece' && primary.imageLanguage==='en'
      ? prints.map(print=>({...print,variantLabel:primary.variantLabel,provenanceLabel:primary.provenanceLabel}))
      : prints;
    combined.push({...primary, imageVersions:primary.imageVersions, languagePrints});
  }
  return combined.map(version => ({...version, imageVersions:version.imageVersions.filter(image => {
    if (image.language === version.imageLanguage || version.languagePrints.length > 1) return true;
    // An unverified shared translation must not act as another version's image.
    return !combined.some(other=>other!==version && other.languagePrints.some(print=>print.id!==version.id && (print.image===image.image || (print.image!==version.image && print.imageVersions.some(view=>view.language===image.language && view.image===image.image)))));
  })}));
}
function cardPopupVersions(cards, card, sets, productCatalog = []) {
  const versions = cardVariants(cards, card).flatMap(other => {
    const products = other.productVersions?.length ? other.productVersions : [{ setId: other.setId }];
    return products.map(product => {
      const productId=product.productId || product.setId;
      const set = productCatalog.find(set=>set.game===other.game && set.id===productId) || sets.find(set => set.game === other.game && set.id === product.setId);
      const images = cardProductImages(other, productId);
      const image = images.find(image => image.language === other.imageLanguage) || images[0];
      let label = other.game === 'pokemon' && other.artworkGroup
        ? `${set?.name || other.setId} · ${Object.hasOwn(other, 'printedNumber') && !other.printedNumber ? 'Senza numero' : other.printedNumber || other.number || other.code}${other.variantLabel && other.variantLabel !== 'Standard' ? ` · ${other.variantLabel.replace(/Prima edizione/gi,'1° edizione')}` : ''}`
        : other.game === 'onepiece' && (product.setId !== other.setId || !other.variantLabel || other.variantLabel === 'Standard') && set ? setPreviewTitle(set) : other.variantLabel;
      if (product.productId && set) {
        const suffix=other.variantLabel && other.variantLabel!=='Standard' && !normalize(other.variantLabel).includes(normalize(set.name)) ? ' · '+other.variantLabel.replace(/Prima edizione/gi,'1° edizione') : '';
        label=other.game==='pokemon' ? `${set.name} · ${cardPrintCode(other)}${suffix}` : `${setFullLabel(set)}${suffix}`;
      }
      const provenanceLabel = collectionProvenance(other, set);
      if (provenanceLabel) label = `${setFullLabel(set)} · ${provenanceLabel}`;
      return { ...other, setId: product.setId, productId, product:set, provenanceLabel, translationGroup:product.translationGroup, versionKey: `${other.id}:${productId}`, variantLabel: label, imageVersions: images, image: image.image, imageLanguage:image.language };
    });
  });
  const confirmed = new Map();
  for (const version of versions) {
    if (!version.translationGroup) continue;
    const group = confirmed.get(version.translationGroup) || [];
    group.push(version);
    confirmed.set(version.translationGroup,group);
  }
  for (const group of confirmed.values()) {
    if (group.length < 2) continue;
    const images = group.map(print=>print.imageVersions.find(view=>view.language===print.imageLanguage));
    for (const version of group) version.imageVersions = images;
  }
  return mergePopupLanguages(versions);
}
function popupVariantPreviews(versions, activeVersion) {
  const groups = [];
  for (const version of versions) {
    const images = version.imageVersions;
    const group = version.game === 'onepiece' && groups.find(peers => peers[0].game === 'onepiece' &&
      peers.some(peer => peer.imageVersions.some(image => images.some(other => other.language === image.language && other.image === image.image))) &&
      peers.every(peer => peer.imageVersions.every(image => !images.some(other => other.language === image.language && other.image !== image.image))));
    if (group) group.push(version); else groups.push([version]);
  }
  return groups.map(peers => ({...(peers.find(version => version.versionKey === activeVersion?.versionKey) ||
    peers.reduce((best, version) => version.imageVersions.length > best.imageVersions.length ? version : best)),
    previewKey:peers.map(version=>version.versionKey).sort().join('|')}));
}
function popupExpansionReferences(versions, activeVersion, language) {
  if (activeVersion.game !== 'onepiece') return [activeVersion];
  const image = activeVersion.imageVersions.find(image => image.language === language);
  const references = new Map();
  for (const version of versions.flatMap(version => version.languagePrints || [version])) {
    if (version.code !== activeVersion.code || !version.imageVersions.some(view => view.language === language && view.image === image?.image)) continue;
    const key = `${version.productId}:${version.provenanceLabel || ''}`;
    const previous=references.get(key);
    if (!previous || previous.imageLanguage !== language && version.imageLanguage === language) references.set(key, version);
  }
  return references.size ? [...references.values()] : [activeVersion];
}
function selectPopupVersion(versions, cardId, setId) {
  const prints = version=>version.languagePrints || [version];
  const version = versions.find(version=>prints(version).some(print=>print.id===cardId && print.productId===setId)) || versions.find(version=>prints(version).some(print=>print.id===cardId && print.setId===setId)) || versions.find(version=>prints(version).some(print=>print.id===cardId));
  if (!version) return undefined;
  const print = prints(version).find(print=>print.id===cardId && (print.productId===setId || print.setId===setId)) || prints(version).find(print=>print.id===cardId) || version;
  return {...version, ...print, versionKey:version.versionKey, imageVersions:version.imageVersions, languagePrints:version.languagePrints};
}
function cardDisplaySet(card, selectedSets, sets) {
  const memberships = card.setIds || [card.setId];
  const selected = (Array.isArray(selectedSets) ? selectedSets : selectedSets && selectedSets !== 'all' ? [selectedSets] : [])
    .find(key => key.startsWith(`${card.game}:`) && memberships.includes(key.slice(card.game.length + 1)) && !sets.find(set => `${set.game}:${set.id}` === key)?.collection);
  const id = selected ? selected.slice(card.game.length + 1) : card.setId;
  return sets.find(set => set.game === card.game && set.id === id);
}
function resolveAlias(id, aliases = {}) {
  const seen = new Set();
  while (!seen.has(id)) {
    seen.add(id);
    const target=aliases[id] || aliases[legacyIdHash(id)];
    if (!target) break;
    id=target;
  }
  return id;
}
function legacyIdHash(value) {
  let a=2166136261,b=2246822519;
  for (const char of value) {a=Math.imul(a^char.codePointAt(0),16777619);b=Math.imul(b^char.codePointAt(0),3266489917);}
  return '~'+(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
const favoriteCardIndexes = new WeakMap();
function indexFavorites(cards, favorites) {
  const ids = new Set(favorites);
  if (!ids.size) return {ids,known:[]};
  let index = favoriteCardIndexes.get(cards);
  if (!index) { index = new Map(cards.map((card,order)=>[card.id,{card,order}])); favoriteCardIndexes.set(cards,index); }
  return {ids,known:[...ids].map(id=>index.get(id)).filter(Boolean).sort((a,b)=>a.order-b.order).map(entry=>entry.card)};
}
function setDisplayLabels(sets) {
  const counts = new Map();
  for (const set of sets) {
    const key = `${set.game}:${normalize(set.name)}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return new Map(sets.map(set => {
    const region = set.region || ({ en: 'Internazionale', ja: 'Giappone', jp: 'Giappone', it: 'Italia' }[set.language] || '');
    const duplicate = counts.get(`${set.game}:${normalize(set.name)}`) > 1;
    return [`${set.game}:${set.id}`, duplicate && region ? `${set.name} · ${region}` : set.name];
  }));
}
function formatSetName(name, game) {
  if (game === 'onepiece') {
    const collections = { 'carte da prodotti speciali': 'Carte da prodotti speciali', 'carte da eventi e campagne': 'Carte da eventi e campagne', 'carte promozionali giapponesi': 'Carte Promo Giapponesi', 'carte promo giapponesi': 'Carte Promo Giapponesi', 'prodotti speciali giapponesi': 'Prodotti speciali Giapponesi' };
    const collection = collections[String(name).trim().toLocaleLowerCase('it')];
    if (collection) return collection;
  }
  const acronyms = new Set(['EX','GX','XY','HGSS','HS','BW','DP','SM','SV','VMAX','VSTAR','V','ME','TCG','OP','EB','ST','PRB','VS','ADV','PCG','JP','CMT','ADP','FTW','SWSH','SP','SVG','POP','GO','3D2Y']);
  let title = String(name).replaceAll('Pok�', 'Poké').replace(/pre[-‐‑‒–— ]release/gi, 'Prerelease');
  if (game === 'onepiece') title = title.replace(/^(?:(?:red|green|blue|purple|black|yellow)(?:\/(?:red|green|blue|purple|black|yellow))*)(?=\s)/i, color => color.toUpperCase());
  return title.split(/([\s\-(/:.]+)/).map(part => {
    if (!/\p{L}/u.test(part)) return part;
    if (/^\d+(?:st|nd|rd|th)$/i.test(part)) return part.toLowerCase();
    if (/^(RED|GREEN|BLUE|PURPLE|BLACK|YELLOW)$/.test(part) || acronyms.has(part)) return part;
    if (/[a-zà-ÿ]/.test(part) && /[A-ZÀ-Þ]/.test(part)) return part[0].toUpperCase() + part.slice(1);
    return part.toLocaleLowerCase('en').replace(/\p{L}/u, letter => letter.toLocaleUpperCase('en'));
  }).join('');
}
function prereleaseSetCode(set) {
  return set.game === 'onepiece' ? /^(OP\d{2}|ST\d{2}|EB\d{2}|PRB\d{2})_(?:PRE|RELEASE)$/.exec(set.id)?.[1] : undefined;
}
function setPreviewTitle(set) {
  const prerelease = prereleaseSetCode(set);
  if (prerelease) return `[${prerelease}] ${set.name.replace(/\s*\([^)]*\)\s*$/, '')} (Prerelease)`;
  if (set.game !== 'onepiece' || /^PCC_BS\d+$/.test(set.id)) return set.name;
  let name = set.name.replace(/^(?:Extra|Premium)\s+Booster\b\s*[:–-]?\s*/i, '');
  if (/^ST\d{2}(?:_PRE)?$/.test(set.id)) name = name.replace(/^(?:(?:red|green|blue|purple|black|yellow)(?:\/(?:red|green|blue|purple|black|yellow))*)\s+/i, '');
  name = name.replace(/(^|\s)-+|-+(?=\s|$)/g, '$1').trim();
  return /^(?:(?:OP|EB|PRB|ST|LD|SD)\d{2}(?:_PRE)?|P)$/.test(set.id) ? `[${set.id.replace('_PRE', ' PRE')}] ${name}` : name;
}
function setFullLabel(set) {
  if (prereleaseSetCode(set)) return setPreviewTitle(set);
  return set.game === 'onepiece' && /^(?:(?:OP|EB|PRB|ST|LD|SD)\d{2}(?:_PRE)?|P)$/.test(set.id) ? `[${set.id.replace('_PRE', ' PRE')}] ${set.name}` : set.name;
}
function donProvenanceLabel(card, setId, products) {
  const product=card.productVersions?.find(p=>p.setId===setId)||card.productVersions?.[0];
  const origin=products.find(p=>p.game===card.game&&p.id===(product?.productId||setId));
  if (/^(?:OP|EB|PRB|ST|DP|LD|SD)\d{2}(?:_PRE)?$/.test(origin?.id||setId)) return (origin?.id||setId).replace('_PRE',' PRE');
  const label=collectionProvenance(card,origin).replace(/^DON!!(?: Card)?[\s·:–—-]*/i,'');
  const parts=[...label.matchAll(/\(([^()]*)\)/g)].map(match=>match[1]);
  return parts.length>1 ? parts.slice(1).join(' · ') : label.replace(/^\((.*)\)$/,'$1') || origin?.name || setId;
}
function collectionProvenance(card, product) {
  if (card.game !== 'onepiece' || !product?.collection) return '';
  let label = String(card.variantLabel || '').trim();
  const prefixes = [setFullLabel(product), product.name, 'Carte da prodotti speciali', 'Carte da eventi e campagne', 'Carte da eventi o campagne', 'Carte promozionali giapponesi', 'Carte Promo Giapponesi', 'Prodotti speciali Giapponesi'];
  let previous;
  do {
    previous = label;
    for (const prefix of prefixes.filter(Boolean)) {
      if (normalize(label) === normalize(prefix)) label = '';
      else if (normalize(label).startsWith(normalize(prefix)) && /^[\s]*[·:|–—-]/.test(label.slice(prefix.length))) label = label.slice(prefix.length).replace(/^[\s·:|–—-]+/, '').trim();
    }
  } while (label !== previous);
  return label && normalize(label) !== 'standard' ? label : '';
}
function popupExpansionLabel(version, fallback) {
  return version.provenanceLabel || setFullLabel(version.product || fallback);
}
function setFilterLabel(set, labels = new Map()) {
  return set.game === 'onepiece' ? setPreviewTitle(set) : labels.get(`${set.game}:${set.id}`) || set.name;
}
function releaseDateRows(set) {
  if (!set.releaseDates) return [{ region: '', date: set.releaseDate || '' }];
  const rows = [['ja','JAP'],['en','INT']].filter(([key]) => Object.prototype.hasOwnProperty.call(set.releaseDates, key))
    .map(([key, region]) => ({ region, date: set.releaseDates[key] || '' }));
  if (rows.length === 2 && rows[0].date && rows[0].date === rows[1].date) return [{ region: '', date: rows[0].date }];
  return rows.length ? rows : [{ region: '', date: '' }];
}
function popupReleaseDateRows(set, card) {
  return releaseDateRows(set.collection && card?.releaseDates ? card : set);
}
function factValue(value) {
  const text = String(value ?? '').trim();
  return !text || /^(unknown|undefined|null)$/i.test(text) ? 'N.D.' : text;
}
function reconcileChildren(root, items, create) {
  const previous = new Map([...root.children].map(node => [node.dataset.renderKey, node]));
  let cursor = root.firstElementChild, changed = false;
  for (const item of items) {
    let node = previous.get(item.key);
    if (node) previous.delete(item.key);
    else { node = create(item); node.dataset.renderKey = item.key; }
    if (node === cursor) cursor = cursor.nextElementSibling;
    else { root.insertBefore(node, cursor); changed = true; }
  }
  for (const node of previous.values()) { node.remove(); changed = true; }
  return changed;
}
function markupNode(markup) {
  const template = document.createElement('template');
  template.innerHTML = markup;
  return template.content.firstElementChild;
}

// Updating a print must preserve thumbnail nodes, loaded images and their scroll.
function patchPopupContent(dialog, markup) {
  const template = document.createElement('template');
  template.innerHTML = markup;
  const next = template.content;
  for (const selector of ['.detail-heading','.detail-facts','.card-observation-form','.detail-navigation']) {
    dialog.querySelector(selector).replaceWith(next.querySelector(selector));
  }
  const image = dialog.querySelector('#detail-image'), replacement = next.querySelector('#detail-image');
  if ((image.dataset.src || image.getAttribute('src')) !== replacement.dataset.src) image.replaceWith(replacement);
  const enlarge = dialog.querySelector('.detail-image-open');
  enlarge.setAttribute('aria-label',next.querySelector('.detail-image-open').getAttribute('aria-label'));
  dialog.querySelector('[data-image-tab]').href = next.querySelector('[data-image-tab]').href;
  const list = dialog.querySelector('.variant-list'), nextList = next.querySelector('.variant-list');
  if (!list || !nextList) return false;
  const items = [...nextList.children].map(node=>({key:node.dataset.renderKey,node}));
  let changed = reconcileChildren(list,items,item=>item.node);
  const desired = new Map(items.map(item=>[item.key,item.node]));
  for (const node of list.children) {
    const other = desired.get(node.dataset.renderKey);
    for (const name of ['class','data-variant','data-variant-set','title','aria-label','aria-pressed']) {
      if (node.getAttribute(name) !== other.getAttribute(name)) node.setAttribute(name,other.getAttribute(name));
    }
    const caption = node.querySelector('span'), nextCaption = other.querySelector('span');
    if (caption.textContent !== nextCaption.textContent) caption.textContent = nextCaption.textContent;
    const thumb = node.querySelector('img'), nextThumb = other.querySelector('img');
    if ((thumb.dataset.src || thumb.getAttribute('src')) !== nextThumb.dataset.src) {
      thumb.replaceWith(nextThumb); changed = true;
    }
  }
  return changed;
}
function printedDateLabel(date, short = false, year = 'numeric') {
  if (!/^\d{4}(?:-\d{2}){0,2}$/.test(date || '')) return factValue(date);
  if (date.length === 4) return date;
  const parsed = new Date(`${date.length === 7 ? date + '-01' : date}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat('it-IT', { ...(date.length > 7 ? {day: short ? '2-digit' : 'numeric'} : {}), month: short ? '2-digit' : 'long', year, timeZone:'UTC' }).format(parsed);
}
function compareExpansionDates(a, b) {
  return (b.releaseDate || '').localeCompare(a.releaseDate || '') ||
    (a.game === 'onepiece' && b.game === 'onepiece' ? b.id.localeCompare(a.id, 'en', {numeric:true}) : a.name.localeCompare(b.name));
}
const expansionCategoryNames = {
  expansion: 'Espansioni normali', special: 'Espansioni speciali', deck: 'Mazzi',
  'world-deck': 'Mazzi World Championships', 'trainer-kit': 'Trainer Kit',
  box: 'Collezioni e Box', promo: 'Carte promozionali e premi', collaboration: 'Collaborazioni', energy: 'Energie', other: 'Altro',
};
const onepieceExpansionCategoryNames = {expansion:'Espansioni classiche',extra:'Extra Booster',premium:'Premium Booster',deck:'Mazzi Starter',promo:'Promo',other:'Altri prodotti'};
function expansionCategoryMap(sets) {
  const counts = new Map();
  for (const set of sets) counts.set(set.category || 'other', (counts.get(set.category || 'other') || 0) + 1);
  return new Map(sets.map(set => [`${set.game}:${set.id}`, set.game === 'onepiece' ? ({'Espansioni classiche':'expansion','Extra Booster':'extra','Premium Booster':'premium','Mazzi Starter':'deck','Promo':'promo'}[set.group] || 'other') : (counts.get(set.category || 'other') || 0) > 2 ? set.category || 'other' : 'other']));
}
// A directory shortcut selects the real products; inventories remain separate.
function expansionTiles(sets) {
  if (sets.some(set=>set.game==='onepiece' && set.id==='DOUBLE_PACKS')) return sets;
  const packs = sets.filter(set => set.game === 'onepiece' && /^DP\d+$/.test(set.id));
  if (!packs.length) return sets;
  const lead = packs[0];
  return [...sets.filter(set => !packs.includes(set)), { ...lead, id: 'DOUBLE_PACKS', name: 'Double Pack Set', group: 'Altri prodotti', groupOrder: 6, setIds: packs.map(set => set.id) }];
}
function catalogSetSelections(game, setId, sets, aliases = {}) {
  if (game === 'onepiece' && /^STARTER_DECKS_\d{4}$/.test(setId)) return sets.filter(set => set.game === game && /^ST\d+(?:_PRE)?$/.test(set.id) && set.releaseDate?.startsWith(setId.slice(-4))).map(set => `${game}:${set.id}`);
  if (game === 'onepiece' && setId === 'DOUBLE_PACKS' && !sets.some(set=>set.game===game && set.id===setId)) return sets.filter(set => set.game === game && /^DP\d+$/.test(set.id)).map(set => `${game}:${set.id}`);
  const key = resolveAlias(`${game}:${setId}`, aliases);
  return sets.some(set => `${set.game}:${set.id}` === key) ? [key] : [];
}
function filterExpansionSets(sets, filters, categories = expansionCategoryMap(sets.filter(set => set.game === filters.game))) {
  const words = activeSearchQuery(filters.query).split(' ').filter(Boolean);
  return sets.filter(set => set.game === filters.game && words.every(word => normalize(`${set.name} ${set.id}`).includes(word)) &&
    (!filters.language || filters.language === 'all' || (set.languages || [set.language]).includes(filters.language)) &&
    (!filters.category || filters.category === 'all' || categories.get(`${set.game}:${set.id}`) === filters.category));
}
let illustratorAliases = globalThis.TCG_ART_ATLAS_CATALOG?.illustratorAliases || {};
let illustratorAliasIndex = new Map(Object.entries(illustratorAliases).map(([alias, name]) => [normalize(alias), name]));
function setIllustratorAliases(aliases = {}) {
  illustratorAliases = aliases;
  illustratorAliasIndex = new Map(Object.entries(aliases).map(([alias,name])=>[normalize(alias),name]));
}
function formatIllustratorName(name) {
  const brands = new Set(['ONE PIECE TREASURE CRUISE','TOMATO MARKET']);
  const acronyms = new Set(['CG','CR','BN','TCG','TV','USA','UK','JP']);
  return String(name || '').trim().replace(/\s+/g, ' ').split(/(\s*[&,+]\s*)/).map(part => {
    const credit = part.trim();
    if (credit === credit.toUpperCase() && /\p{L}/u.test(credit) && /\s/.test(credit) && !brands.has(credit)) {
      return part.replace(/\p{L}+/gu, word => acronyms.has(word) ? word : word.toLowerCase());
    }
    return part;
  }).join('').replace(/(^|[^\p{L}])\p{Ll}/gu, word => word.toUpperCase());
}
function canonicalIllustrator(name) {
  const clean = String(name || '').trim().replace(/\s+/g, ' ');
  return formatIllustratorName(illustratorAliasIndex.get(normalize(clean)) || clean);
}
const illustratorKey = name => normalize(canonicalIllustrator(name));
const illustratorCredits = name => [...new Set(canonicalIllustrator(name).split(/\s*(?:&|,)\s*/).filter(Boolean).map(canonicalIllustrator))];
const illustratorSectionName = name => canonicalIllustrator(name).replace(/^\d{4}\s+(Pikachu Project)$/i,'$1');
const illustratorSections = name => [...new Set(illustratorCredits(name).map(illustratorSectionName))];
function indexIllustrators(cards) {
  const artists = new Map(), creditsByName = new Map();
  for (const card of cards) {
    if (!creditsByName.has(card.illustrator)) creditsByName.set(card.illustrator,illustratorCredits(card.illustrator));
    const credits = creditsByName.get(card.illustrator);
    for (const name of new Set(credits.map(illustratorSectionName))) {
      const key = illustratorKey(name);
      if (!artists.has(key)) artists.set(key, { name, searchNames:new Set([name]), games: new Map() });
      const artist = artists.get(key);
      for (const credit of credits) if (illustratorSectionName(credit) === name) artist.searchNames.add(credit);
      if (!artist.games.has(card.game)) artist.games.set(card.game, new Set());
      artist.games.get(card.game).add(cardArtworkKey(card));
    }
  }
  return [...artists.values()].map(artist => ({ name: artist.name, searchNames: [...artist.searchNames, ...Object.keys(illustratorAliases).filter(alias => illustratorKey(alias) === illustratorKey(artist.name))], games: Object.fromEntries([...artist.games].map(([game, codes]) => [game, codes.size])) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'it', { sensitivity: 'base' }));
}
function filterIllustrators(artists, query, game = 'all') {
  const words = illustratorKey(activeSearchQuery(query)).split(/\s+/).filter(Boolean);
  return artists.filter(artist => (game === 'all' || artist.games[game] > 0) && words.every(word => normalize((artist.searchNames || [artist.name]).join(' ')).includes(word)));
}
function groupExpansionSets(sets) {
  const groups = new Map();
  for (const set of [...sets].sort((a, b) => (a.groupOrder ?? 999) - (b.groupOrder ?? 999) || compareExpansionDates(a, b))) {
    const name = set.group || set.seriesName || 'Altre espansioni';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(set);
  }
  return [...groups].map(([name, items]) => ({ name, sets: items.sort(compareExpansionDates) }))
    .sort((a, b) => Math.min(...a.sets.map(set => set.groupOrder ?? 999)) - Math.min(...b.sets.map(set => set.groupOrder ?? 999)));
}

function portableList(list, cards) {
  const byId = new Map(cards.map(card=>[card.id,card]));
  const ids = [...new Set(list.favorites)];
  return {name:list.name,cards:ids.map(id=>({code:byId.has(id) ? cardExportCode(byId.get(id)) : null,variant:id,...(list.kind==='collection'?{purchasePrice:list.purchases?.[id]??1}:{})}))};
}
function portableContent(value, cards) {
  if (!value || typeof value.name !== 'string' || !value.name.trim() || value.name.length>80 || !Array.isArray(value.cards) || value.cards.length>50000) throw new Error('JSON della lista non valido.');
  const byId = new Map(cards.map(card=>[card.id,card]));
  const favorites = value.cards.map(entry=>{
    if (!entry || typeof entry !== 'object' || (entry.code!==null && (typeof entry.code!=='string' || !entry.code || entry.code.length>200))) throw new Error('Codice carta non valido.');
    if (entry.variant !== undefined) {
      if (typeof entry.variant !== 'string' || !entry.variant || entry.variant.length>200) throw new Error('Variante non valida.');
      const id=entry.variant,card=byId.get(id);
      if (card && entry.code!==null && ![card.code,...(card.codes || []),cardExportCode(card)].includes(entry.code)) throw new Error('Codice e variante non corrispondono.');
      return id;
    }
    const matches=cards.filter(card=>entry.code!==null && [card.code,...(card.codes || []),cardExportCode(card)].includes(entry.code));
    if (!matches.length || new Set(matches.map(card=>`${card.game}:${card.code}`)).size>1) throw new Error('Codice mancante o ambiguo: '+entry.code);
    return (matches.find(card=>card.game === 'onepiece' && !card.isAlternative) || matches[0]).id;
  });
  const purchases=Object.fromEntries(value.cards.flatMap((entry,index)=>entry.purchasePrice===undefined?[]:[[favorites[index],purchasePrice(entry.purchasePrice)]]));
  return {schemaVersion:1,favorites:[...new Set(favorites)],notes:{},...(Object.keys(purchases).length?{purchases}:{})};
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

function mergeCollections(current, incoming) {
  return { schemaVersion: 1, favorites: [...new Set([...current.favorites, ...incoming.favorites])], notes: { ...current.notes, ...incoming.notes } };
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
    const personal=list.kind==='collection'||list.id==='collection'||normalize(list.name)==='collezione';
    return { id: list.id, name: personal?'Collezione':list.name.trim(), favorites: content.favorites, notes: content.notes,...(personal?{kind:'collection',prints:Object.fromEntries(content.favorites.filter(id=>typeof list.prints?.[id]?.product==='string' && typeof list.prints[id].language==='string').map(id=>[id,{product:list.prints[id].product,language:list.prints[id].language}])),purchases:Object.fromEntries(content.favorites.map(id=>[id,purchasePrice(list.purchases?.[id]??1)]))}:{}) };
  });
  if (value.listOrder !== 'newest-first') lists.reverse();
  if(!lists.some(list=>list.kind!=='collection'))lists.unshift({id:ids.has('preferiti')?'preferiti-1':'preferiti',name:'Preferiti',favorites:[],notes:{}});
  if(!lists.some(list=>list.kind==='collection'))lists.push(collectionList());
  return { schemaVersion: 2, listOrder: 'newest-first', lists, defaultListId: lists.some(l=>l.kind!=='collection' && l.id===value.defaultListId) ? value.defaultListId : null };
}
function listContent(list) {
  return validateCollection({ schemaVersion: 1, favorites: list.favorites, notes: list.notes });
}
function importListContent(library, listId, value, cards = []) {
  const incoming = Array.isArray(value?.cards) ? portableContent(value,cards) : validateCollection(value);
  if (!library.lists.some(list => list.id === listId)) throw new Error('La lista scelta non è più disponibile.');
  return { ...library, lists: library.lists.map(list => {
    if (list.id !== listId) return list;
    const merged = mergeCollections(list, incoming);
    return { ...list, favorites: merged.favorites, notes: merged.notes,...(list.kind==='collection'?{purchases:Object.fromEntries(merged.favorites.map(id=>[id,purchasePrice(incoming.purchases?.[id]??list.purchases?.[id]??1)]))}:{}) };
  }) };
}
function assignFavoriteLists(library, cardId, listIds, price) {
  const selected = new Set(listIds);
  const id = cardId;
  return { ...library, lists: library.lists.map(list => {
    const exists = list.favorites.includes(id);
    if (list.kind === 'collection' && !exists && selected.has(list.id) && (!Number.isFinite(price) || price < 0 || price > MAX_PURCHASE_PRICE)) throw Error('Prezzo di acquisto non valido.');
    const favorites = selected.has(list.id) ? exists ? list.favorites : [...list.favorites, id] : list.favorites.filter(value => value !== id);
    const purchases=list.kind==='collection'?Object.fromEntries(favorites.map(key=>[key,key===id?purchasePrice(price??list.purchases?.[key]??1):list.purchases?.[key]??1])):null;
    const prints = purchases ? Object.fromEntries(Object.entries(list.prints || {}).filter(([key])=>Object.hasOwn(purchases,key))) : null;
    return { ...list, favorites,...(purchases?{purchases,prints}:{}) };
  }) };
}
function saveFavoriteSelection(library, cardId, listIds, price) {
  if (!cardId || !listIds.length || listIds.some(id=>!library.lists.some(list=>list.id===id))) throw new Error('Seleziona almeno una lista.');
  return assignFavoriteLists(library, cardId, listIds, price);
}
function listChangeMessages(name,lists,previous,next) {
  const messages=[];
  for (const list of lists) {
    const was=previous.includes(list.id), is=next.includes(list.id);
    if (was===is) continue;
    if (list.kind==='collection') messages.push(`${name} ${is?'inserito nella Collezione':'rimosso dalla Collezione'}`);
    else messages.push(`${name} ${is?'inserito in':'rimosso da'} ${list.name}`);
  }
  return messages;
}
function clearFavoriteList(library, listId) {
  if (!library.lists.some(list=>list.id===listId)) throw new Error('Lista non disponibile.');
  return {...library,lists:library.lists.map(list=>list.id===listId ? {...list,favorites:[],notes:{},...(list.kind==='collection'?{purchases:{}}:{})} : list)};
}
function loadCollection(storage) {
  const current = storage.getItem(STORAGE_KEY);
  const legacy = current ? null : LEGACY_STORAGE_KEYS.map(key => storage.getItem(key)).find(Boolean);
  const value = current || legacy ? JSON.parse(current || legacy) : null;
  return { collection: value ? validateLibrary(value) : emptyLibrary(), needsMigration: !!value && (!current || value.schemaVersion === 1 || value.listOrder !== 'newest-first') };
}


function trackImageLoading(image, complete = () => {}) {
  image.classList?.remove('image-error');
  image.classList?.add('image-pending');
  const stop = () => {
    image.removeEventListener('load', finish);
    image.removeEventListener('error', finish);
  };
  const finish = event => {
    stop();
    image.classList?.remove('image-pending');
    if (event?.type === 'error') image.classList?.add('image-error');
    complete();
  };
  image.addEventListener('load', finish);
  image.addEventListener('error', finish);
  if (image.complete && image.getAttribute?.('src')) finish({type:image.naturalWidth ? 'load' : 'error'});
  return stop;
}

function loadVisibleImages(root, {Observer = globalThis.IntersectionObserver, concurrency = 16} = {}) {
  if (!root) return () => {};
  // Native HTML sources are discovered immediately; the browser prioritizes the viewport.
  const nativeImages=new Set([...root.querySelectorAll('img[src][loading]')].filter(image=>image.getAttribute?.('src')));
  const nativeStops=[...nativeImages].map(image=>trackImageLoading(image));
  const pending = [...root.querySelectorAll('img[data-src], image[data-src], img.image-pending, image.image-pending')];
  const resumed = pending.filter(image => !image.dataset.src&&!nativeImages.has(image)).map(image => trackImageLoading(image));
  const images = pending.filter(image => image.dataset.src);
  const targetFor = image => image.ownerSVGElement || image;
  const targets = new Map(images.map(image => [targetFor(image), image]));
  const load = image => {
    const source = image.dataset.src;
    if (!source) return;
    if (image.ownerSVGElement) image.setAttribute('href', source);
    else image.src = source;
    image.removeAttribute('data-src');
  };
  if (!Observer) {
    const stops = images.map(image => { const stop = trackImageLoading(image); load(image); return stop; });
    return () => [...stops, ...resumed,...nativeStops].forEach(stop => stop());
  }
  const waiting = new Set(), active = new Map();
  let stopped = false;
  const pump = () => {
    while (!stopped && active.size < concurrency && waiting.size) {
      const image = waiting.values().next().value;
      waiting.delete(image);
      const stop = trackImageLoading(image, () => {
        active.delete(image);
        pump();
      });
      active.set(image, stop);
      observer.unobserve(targetFor(image));
      load(image);
    }
  };
  const observer = new Observer(entries => {
    for (const entry of entries) {
      const image = targets.get(entry.target);
      if (entry.isIntersecting) waiting.add(image);
      else waiting.delete(image);
    }
    pump();
  }, {rootMargin:'900px'});
  images.forEach(image => observer.observe(targetFor(image)));
  return () => {
    stopped = true;
    observer.disconnect();
    waiting.clear();
    for (const stop of active.values()) stop();
    resumed.forEach(stop => stop());
    nativeStops.forEach(stop=>stop());
    active.clear();
  };
}

function cardGamesForView(view, game) {
  return ['home','expansions'].includes(view) ? [] : view === 'favorites' ? ['pokemon','onepiece'] : [game];
}
function createCatalogLoader(metadata, loadFile, transform = card => card) {
  const files = metadata.cardFiles || [], chunks = new Map(), requests = new Map();
  const queue=[];let active=0;
  const pump=()=>{
    while(active<2&&queue.length){
      const {file,resolve,reject}=queue.shift();active++;
      Promise.resolve().then(()=>loadFile(file)).then(cards=>{
        if(!Array.isArray(cards)||cards.length!==file.count||cards.some(card=>card.game!==file.game))throw Error('Blocco catalogo non valido');
        chunks.set(file.key,cards.map(transform));
      }).then(resolve,reject).finally(()=>{active--;pump();});
    }
  };
  const matches=(file,{sets=[],group,keys}={})=>keys ? keys.has(file.key) : group ? !file.groups||file.groups.includes(group) : !sets.length||!file.sets||sets.some(set=>set.startsWith(file.game+':')&&file.sets.includes(set.slice(file.game.length+1)));
  const ready = (game,selection) => !metadata.cardFiles || files.filter(file=>file.game===game&&matches(file,selection)).every(file=>chunks.has(file.key));
  return {ready, async load(games,selection) {
    const needed=files.filter(file=>games.includes(file.game)&&matches(file,selection));
    const waiting=needed.map(file=>{
      if(!requests.has(file.key))requests.set(file.key,new Promise((resolve,reject)=>queue.push({file,resolve,reject})).catch(error=>{requests.delete(file.key);throw error;}));
      return requests.get(file.key);
    });
    pump();await Promise.all(waiting);
    return metadata.cardFiles ? files.flatMap(file=>chunks.get(file.key)||[]) : metadata.cards;
  }};
}
function filterCardProjection(card) {
  const result = {};
  for (const key of ['id','game','name','code','codes','number','numbers','printedNumber','illustrator','category','rarity','rarities','types','colors','isAlternative','artworkGroup','image','imageLanguage','releaseDate','setId','setIds']) if (Object.hasOwn(card,key)) result[key]=card[key];
  if (card.imageVersions) result.imageVersions=card.imageVersions.map(({image,language})=>({image,language}));
  if (card.productVersions) result.productVersions=card.productVersions.map(({productId,setId,translationGroup})=>({productId,setId,translationGroup}));
  return result;
}
function createCardFilterWorker(url, {Worker: WorkerClass = globalThis.Worker} = {}) {
  if (!WorkerClass || new URL(url).protocol === 'file:') return null;
  let worker;
  try { worker=new WorkerClass(url); } catch { return null; }
  let sequence=0, failed=false;
  const pending=new Map();
  const fail=()=>{failed=true;worker.terminate();for(const {reject,timer} of pending.values()){clearTimeout(timer);reject(new Error('Filtro in background non disponibile'));}pending.clear();};
  worker.onerror=fail;worker.onmessageerror=fail;
  worker.onmessage=({data})=>{const job=pending.get(data.id);if(!job)return;pending.delete(data.id);clearTimeout(job.timer);data.error ? job.reject(new Error(data.error)) : job.resolve(data.ids);};
  return {
    setCards(cards, aliases, names) { if (!failed) worker.postMessage({type:'catalog',cards:cards.map(filterCardProjection),aliases,names:[...names]}); },
    search(filters, favorites) {
      if (failed) return Promise.reject(new Error('Filtro in background non disponibile'));
      for(const job of pending.values()){clearTimeout(job.timer);job.resolve(null);}pending.clear();
      const id=++sequence,{expansionNames,...values}=filters;
      return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject,timer:setTimeout(fail,15000)});worker.postMessage({type:'search',id,filters:values,favorites:[...favorites]});});
    },
    close:fail,
  };
}

function startApp(catalogData, assetBase) {
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shapes = {
  cards: '<rect x="3" y="5" width="14" height="16" rx="2"/><path d="M7 2h12a2 2 0 0 1 2 2v13M6 15h8M6 18h5"/><circle cx="10" cy="10" r="2.5"/>',
  layers: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  collection: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M6 3h12M3 10h18m-11 4h4"/>',
  account: '<circle cx="12" cy="8" r="3.3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  scan: '<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4M7 12h10"/>',
  filter: '<path d="M4 8h16M4 16h16"/><circle cx="9" cy="8" r="2" fill="var(--filter-icon-fill,var(--surface))"/><circle cx="15" cy="16" r="2" fill="var(--filter-icon-fill,var(--surface))"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  euro: '<path d="M18 5.75a6 6 0 0 0-4-1.5c-4 0-6.75 3.25-6.75 7.75s2.75 7.75 6.75 7.75a6 6 0 0 0 4-1.5M6 10h9.5M6 14H15"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  reset: '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
  artists: '<path d="m15 4 5 5M4 20l4-1 12-12-4-4L4 15v5Z"/><path d="M3 22h18"/>',
  external: '<path d="M14 3h7v7m0-7L10 14M10 3H3v18h18v-7"/>',
  expand: '<path d="M8 3H3v5M16 3h5v5M3 16v5h5m13-5v5h-5"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name] || shapes.cards}</svg>`;
$$('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });

const initialRoute = routeSelection(location.hash);
const state = { game: initialRoute.game, view: initialRoute.view, illustrator: '', artistCardQuery: '', artistQuery: '', ...defaultExpansionFilters(initialRoute.game), ...defaultCatalogFilters(initialRoute.game), favoriteSort:'recent', ownedSort:'recent', size: window.matchMedia('(max-width: 700px)').matches ? 'small' : 'medium' };
const viewFilterMemory = new Map();
let catalog;
let catalogRequest, catalogIdleTimer;
let catalogLoader, filterEngine, artistExpansionNames;
let cardsById = new Map();
let stopHomeImages = () => {}, homeImagesStarted = false, homeImagesTimer;
let routeReady = false;
let stopDetailImage = () => {};
let stopGalleryImages = () => {}, stopVariantImages = () => {}, stopExpansionImages = () => {}, stopFullscreenImage = () => {};
let collection = emptyLibrary();
let libraryStore, libraryLoading = false;
let pendingAccount;
let activeListId = collection.lists[0].id;
let pendingFavoriteId;
let pendingListAction;
let favoriteIndex = { ids: new Set(), known: [] };
let setLabels = new Map();
let illustratorIndex = [];
let expansionCategories = new Map();
const collapsedExpansionGroups = new Set();
let results = [];
const reviewDrafts = new Map();
let currentCardId;
let currentCardSetId;
let currentCardProductId;
let filteredCardIds = [];
let filteredCardIndex = 0;
let toastTimer;
let storageAvailable = true;
const imageLanguages = new Map();
let popupLanguage;
let visibleCount = 100;
let galleryObserver;
const backTop = $('#back-to-top');
let backTopPosition = 1;

function positionBackTop(clientX) {
  const area = state.view === 'expansions' ? $('#expansions-grid') : $('#gallery');
  const gap = parseFloat(getComputedStyle(backTop).getPropertyValue('--back-top-gap')) || 22;
  const box = area.getBoundingClientRect();
  const bounds = state.view !== 'expansions' && $('#gallery-more').hidden ? {...box, left:box.left, right:box.right, top:box.top, bottom:$('#cards-page').getBoundingClientRect().bottom + parseFloat(getComputedStyle($('.catalog')).paddingBottom)} : box;
  const dockHeight = $('.mobile-dock').offsetHeight;
  const placement = backToTopPlacement(bounds, backTop.offsetWidth, backTop.offsetHeight, innerWidth, innerHeight-dockHeight, backTopPosition, clientX, gap);
  if (!placement) { backTop.hidden = true; return; }
  backTopPosition = placement.fraction;
  backTop.style.left = `${placement.x}px`;
  backTop.style.top = `${placement.y}px`;
  backTop.style.bottom = 'auto';
}
function returnToTop() {
  window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
}
bindBackToTop(backTop, {activate:returnToTop, position:positionBackTop, stopMomentum:()=>window.scrollTo({top:window.scrollY,behavior:'instant'})});
window.addEventListener('resize', () => syncBackToTop());
const languageName = code => ({ en: 'Inglese', ja: 'Giapponese', it: 'Italiano', de: 'Tedesco', fr: 'Francese', es: 'Spagnolo', pt: 'Portoghese', ko: 'Coreano', pl: 'Polacco', nl: 'Olandese', 'zh-hant': 'Cinese tradizionale', und: 'N.D.' }[code] || code.toUpperCase());
const gameName = value => value === 'pokemon' ? 'Pokémon' : 'One Piece';
const favoriteIds = () => favoriteIndex.ids;
const numbersLabel = card => card.game === 'pokemon' ? Object.hasOwn(card, 'printedNumber') ? card.printedNumber ? '#' + card.printedNumber : 'Senza numero' : '#' + (card.numbers || [card.number]).join(' / ') : card.code;
const dateLabel = date => printedDateLabel(date);
const shortDateLabel = (date, year = 'numeric') => printedDateLabel(date,true,year);
async function renderCardmarketPrice(panel, references, language) {
  if (!panel) return;
  try {
    const data=await pricesWithHistory(references[0]?.game || 'onepiece');
    if (!panel.isConnected) return;
    panel.innerHTML = references.map(reference => {
      const quote = cardmarketQuote(data, reference, reference.productId, language);
      const description = {trend:'Trend ufficiale aggregato del prodotto',low:'Prezzo minimo del prodotto (Trend non disponibile)',avg1:'Media di vendita di 1 giorno (Trend e minimo non disponibili)',avg7:'Media di vendita di 7 giorni (Trend e minimo non disponibili)',avg30:'Media di vendita di 30 giorni (Trend e minimo non disponibili)',avg:'Media di vendita generale (Trend e minimo non disponibili)'}[quote.metric] || (quote.matched ? 'Trend, minimo e medie non disponibili' : 'Cerca su CardMarket: stampa non ancora associata');
      return `<span class="price-reference"><span>${esc(quote.price)}</span><a href="${esc(quote.url)}" target="_blank" rel="noopener noreferrer" aria-label="${quote.matched ? 'Apri' : 'Cerca'} su CardMarket: ${esc(quote.sourceName || reference.product?.name || reference.productId)} — ${esc(languageName(language))}" title="${esc(description)}${quote.sourceName ? '; '+esc(quote.sourceName) : ''}; listino del ${esc(shortDateLabel(quote.date))}; offerte filtrate per lingua, spedizione esclusa">${icon('external')}</a></span>${trendChart(data,quote.idProduct)}`;
    }).join('');
  } catch {
    if (panel.isConnected) panel.innerHTML = references.map(reference=>{ const quote=cardmarketQuote(null,reference,reference.productId,language); return `<span class="price-reference"><span>N.D.</span><a href="${esc(quote.url)}" target="_blank" rel="noopener noreferrer" aria-label="Cerca su CardMarket" title="Listino non disponibile">${icon('external')}</a></span>`; }).join('');
  }
}

async function pricesWithHistory(game){
  const guide=await loadCardmarketPrices(game);
  if(!guide.game || guide.history || guide.createdAt.slice(0,10)>'2027-01-10')return guide;
  if(!guide.bootstrapHistory)Object.defineProperty(guide,'bootstrapHistory',{value:fetch('./data/history_'+game+'.json').then(r=>r.ok?r.json():{}).catch(()=>({}))});
  guide.history=await guide.bootstrapHistory;
  return guide;
}
function trendChart(data,id){
  if(!id)return '';
  const day=data.createdAt.slice(0,10),end=Date.parse(day),entry=data.entries.find(e=>e.idProduct===id);
  const monthStart=new Date(end);
  monthStart.setUTCDate(1);monthStart.setUTCMonth(monthStart.getUTCMonth()-1);
  const lastDay=new Date(Date.UTC(monthStart.getUTCFullYear(),monthStart.getUTCMonth()+1,0)).getUTCDate();
  monthStart.setUTCDate(Math.min(new Date(end).getUTCDate(),lastDay));
  const values=[(end-monthStart.getTime())/86400000,21,14,7,0].map(offset=>{const date=new Date(end-offset*86400000).toISOString().slice(0,10);return {date,value:offset?data.history?.[date]?.[id]?.[0]:entry?.trend};});
  const valid=values.filter(p=>p.value>0);
  if(!valid.length)return '<small>Storico trend non disponibile</small>';
  const prices=valid.map(p=>p.value), bottom=Math.min(...prices),top=Math.max(...prices);
  const lo=bottom===top?Math.max(0,bottom-.02):bottom,hi=bottom===top?top+.02:top;
  let marks='',path='';
  for(let i=0;i<5;i++){
    const x=62+i*84,y=12+i*22,amount=hi-(hi-lo)*i/4;
    marks+='<path class="gridline" d="M62 '+y+'h336 M'+x+' 12v88"/><text x="56" y="'+(y+3)+'" text-anchor="end">'+amount.toFixed(2)+' €</text><text transform="translate('+x+' 109) rotate(-35)" text-anchor="end">'+values[i].date.split('-').reverse().join('.')+'</text>';
  }
  let connected=false;
  values.forEach(({date,value},i)=>{
    if(!(value>0)){connected=false;return;}
    const x=62+i*84,y=100-88*(value-lo)/(hi-lo);
    path+=(connected?' L':' M')+x+' '+y;connected=true;
    marks+='<circle cx="'+x+'" cy="'+y+'" r="3" fill="white"><title>'+date+' · '+value+' €</title></circle>';
  });
  return '<svg class="trend-chart" viewBox="0 0 412 148" role="img" aria-label="Trend dell’ultimo mese">'+marks+'<path d="'+path+'" stroke="white" fill="none" stroke-width="2"/></svg>';
}
function toast(message) {
  const messages = Array.isArray(message) ? message : [message];
  if (!messages.length) return;
  $('#toast').replaceChildren(...messages.map(text => {
    const row=document.createElement('span');
    row.textContent=text;
    return row;
  }));
  $('#toast').showPopover?.();
  $('#toast').classList.remove('visible');
  void $('#toast').offsetWidth;
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').classList.remove('visible'); $('#toast').hidePopover?.(); }, mobileFilterMedia.matches ? 3000 : 4500);
}
function persist() {
  try { if (libraryStore) libraryStore.save(collection); else localStorage.setItem(STORAGE_KEY, JSON.stringify(collection)); storageAvailable = true; }
  catch { storageAvailable = false; toast('Salvataggio non disponibile. Esporta un backup prima di chiudere.'); }
}
function populateFilters() {
  const sets = groupExpansionSets(catalog.sets.filter(set => set.game === state.game)).flatMap(group => group.sets);
  const cards = catalog.cards.filter(card => card.game === state.game);
  const rarities = orderedRarities(cards.flatMap(cardRarities), state.game);
  const traits = orderedTraits(cards.flatMap(cardTraits),state.game);
  const checkbox = (key, value, label) => `<label class="check-option"${key === 'traits' && value !== 'all' ? ` data-trait="${esc(value)}" style="--trait-color:${traitColors[value] || traitColors.Unknown}"` : ''}><input type="checkbox" data-filter="${key}" value="${esc(value)}"/><span>${esc(label)}</span></label>`;
  for (const [id, key, options] of [
    ['set-filter', 'sets', sets.map(set => [`${set.game}:${set.id}`, setFilterLabel(set, setLabels)])],
    ['category-filter', 'categories', Object.entries(categoryNames).filter(([value]) => cards.some(card => card.category === value))],
    ['rarity-filter', 'rarities', rarities.map(value => [value, state.game === 'onepiece' && onepieceRarityNames[value] ? `${onepieceRarityNames[value]} (${value})` : value])],
    ['type-filter', 'traits', traits.map(value => [value, traitNames[value] || 'Non indicato'])],
  ]) {
    $('.filter-options', document.getElementById(id)).innerHTML = checkbox(key, 'all', filterDefaultLabel(key, state.game)) + options.map(([value, label]) => checkbox(key, value, label)).join('');
  }
  $('#type-filter-label').textContent = state.game === 'pokemon' ? 'Tipo' : 'Colore';
  $('#category-filter').hidden = state.game !== 'onepiece';
  $('#type-filter .filter-options').setAttribute('aria-label', state.game === 'pokemon' ? 'Tipi Pokémon' : 'Colori One Piece');
  syncFilters();
  $('#art-filter').closest('label').hidden = state.game === 'pokemon';
  $('#art-filter').value = state.art;
  $('#search').value = state.query;
}
function syncSortOptions() {
  const game = ['catalog','illustrator'].includes(state.view) ? state.game : 'all';
  const select = $('#sort'), key = currentSortKey();
  if (select.dataset.game !== game) {
    select.innerHTML = catalogSortOptions(game).map(([value,label])=>`<option value="${value}">${label}</option>`).join('');
    select.dataset.game = game;
  }
  if (![...select.options].some(option=>option.value===state[key])) state[key] = 'recent';
  select.value=state[key];
}
function currentSortKey() {
  return collectionRoute() ? 'ownedSort' : state.view === 'favorites' ? 'favoriteSort' : 'sort';
}
function syncFilters() {
  for (const [id, key] of [['set-filter', 'sets'], ['category-filter', 'categories'], ['rarity-filter', 'rarities'], ['type-filter', 'traits']]) {
    const root = document.getElementById(id);
    $$('input', root).forEach(input => { input.checked = input.value === 'all' ? !state[key].length : state[key].includes(input.value); });
    const count = state[key].length;
    const masculine = key === 'traits' || key === 'categories';
    const suffix = masculine ? count === 1 ? 'o' : 'i' : count === 1 ? 'a' : 'e';
    const nouns = {sets:['espansione','espansioni'],categories:['tipo','tipi'],rarities:['rarità','rarità'],traits:state.game==='pokemon'?['tipo','tipi']:['colore','colori']};
    const selectedLabel = count === 1 ? $$('input',root).find(input => input.value === state[key][0])?.closest('label')?.querySelector('span')?.textContent : null;
    $('.filter-value', root).textContent = selectedLabel || (count ? `${count} ${nouns[key][count===1?0:1]} selezionat${suffix}` : filterDefaultLabel(key,state.game));
    root.classList.toggle('has-selection', count > 0);
  }
}
const mobileFilterMedia = window.matchMedia('(max-width: 700px)');
const desktopFilters=window.matchMedia('(min-width:701px)');
function positionCatalogSearch(){
  const controls=$('.catalog-search-controls'),row=$('.catalog-search-row'),chips=$('#filter-chips');
  if(desktopFilters.matches) $('#filters').append(row,chips);
  else { controls.prepend(row); $('.catalog-toolbar').append(chips); }
}
desktopFilters.addEventListener('change',positionCatalogSearch);
positionCatalogSearch();
const headerNavigation = $('.view-tabs'), headerAccount = $('.account-menu'), headerLanguage = $('#site-language');
let mobileCardsView='expansions', mobileListsView='favorites';
function syncHeaderLayout() {
  const menu=$('#site-menu'), picker=$('#game-picker'), header=$('.app-header-inner'), deleteAccount=$('#delete-account');
  const mobile=mobileFilterMedia.matches;
  deleteAccount.disabled=$('#google-logout').hidden;
  deleteAccount.hidden=mobile && deleteAccount.disabled;
  headerLanguage.open=mobile;
  $('.mobile-dock').hidden=!mobile;
  if(mobile){
    $('#mobile-game-slot').append(picker);
    $('#account-mobile-controls').prepend(headerAccount);
    $('#account-language-row').append(headerLanguage);
    $('#mobile-account-links').append(deleteAccount);
  }
  else {
    header.insertBefore(picker,headerNavigation);
    header.append(headerAccount,headerLanguage);
    $('#desktop-account-actions').append(deleteAccount);
    menu.open = false;
  }
  syncMobileNavigation();
}
function syncMobileNavigation() {
  const cardView=state.view==='illustrator'?'illustrators':state.view;
  const cards=['catalog','expansions','illustrators'].includes(cardView), lists=state.view==='favorites';
  const owned=lists && location.hash.split('/')[0]==='#collezione';
  if(cards) mobileCardsView=cardView;
  if(lists) mobileListsView=owned?'collection':'favorites';
  $('#mobile-card-tabs').hidden=!mobileFilterMedia.matches || !cards;
  $('#mobile-list-tabs').hidden=!mobileFilterMedia.matches || !lists;
  for(const [id,active] of [['mobile-cards',cards],['mobile-lists',lists]]) {
    const button=document.getElementById(id);
    if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  }
}
syncHeaderLayout();
mobileFilterMedia.addEventListener('change', syncHeaderLayout);
let mobileFiltersOpen = false;
const choiceSelects = new Map();
function dismissFilterPopover(panel) {
  if (!panel.hasAttribute('popover')) return;
  panel.hidePopover();
  panel.removeAttribute('popover');
  panel.removeAttribute('style');
}
function openSheetFilterPopover(panel, anchor) {
  const {left, top, width} = anchor.getBoundingClientRect();
  const above = top - Math.max(0, $('.app-header').getBoundingClientRect().bottom) - 12;
  const maxHeight = Math.max(40,Math.min(260,above));
  const bottom = top - 5;
  const close = $('#mobile-filter-close').getBoundingClientRect();
  const menuWidth = bottom > close.top && bottom - maxHeight < close.bottom
    ? Math.min(width, close.left - left - 6) : width;
  panel.setAttribute('popover','manual');
  Object.assign(panel.style,{
    position:'fixed', left:`${left}px`, width:`${menuWidth}px`, maxWidth:`${menuWidth}px`,
    top:'auto', bottom:`${innerHeight - bottom}px`,
    maxHeight:`${maxHeight}px`
  });
  if (!panel.matches(':popover-open')) panel.showPopover();
}
function closeChoicePanels(except) {
  for (const choice of choiceSelects.values()) {
    if (choice.root === except) continue;
    choice.root.classList.remove('is-open');
    choice.trigger.setAttribute('aria-expanded','false');
    dismissFilterPopover(choice.options);
    choice.options.hidden = true;
  }
}
function syncChoiceSelects() {
  for (const [select,choice] of choiceSelects) {
    const selected = select.selectedOptions[0];
    if (choice.trigger.textContent !== (selected?.textContent || '')) choice.trigger.textContent = selected?.textContent || '';
    choice.trigger.setAttribute('aria-label', `${choice.label}: ${selected?.textContent || ''}`);
    choice.trigger.disabled = select.disabled;
    if (select.disabled) { dismissFilterPopover(choice.options); choice.options.hidden = true; choice.root.classList.remove('is-open'); choice.trigger.setAttribute('aria-expanded','false'); }
    const options = [...select.options].filter(option => !option.hidden);
    const signature = JSON.stringify(options.map(option => [option.value, option.textContent, option.disabled]));
    if (choice.signature !== signature) {
      choice.options.innerHTML = options.map(option => `<button type="button" role="option" aria-selected="${option.selected}" data-choice-value="${esc(option.value)}" ${option.disabled ? 'disabled' : ''}>${esc(option.textContent)}</button>`).join('');
      choice.signature = signature;
    } else $$('[data-choice-value]',choice.options).forEach(option => option.setAttribute('aria-selected', String(option.dataset.choiceValue === select.value)));
  }
}
function openChoicePanel(choice) {
  closeFilterPanels();
  choice.root.classList.add('is-open');
  choice.trigger.setAttribute('aria-expanded','true');
  choice.options.hidden = false;
  if(mobileFilterMedia.matches && choice.root.closest('#filters') && typeof choice.options.showPopover === 'function'){
    openSheetFilterPopover(choice.options,choice.trigger);
    return;
  }
  const box = choice.trigger.getBoundingClientRect();
  const below = innerHeight - box.bottom - 12;
  const above = box.top - Math.max(0,$('.app-header').getBoundingClientRect().bottom) - 12;
  const upward = (mobileFilterMedia.matches && !!choice.root.closest('#filters')) || (below < 170 && above > below);
  Object.assign(choice.options.style,{top:upward ? 'auto' : 'calc(100% + 5px)',bottom:upward ? 'calc(100% + 5px)' : 'auto',maxHeight:`${Math.max(40,Math.min(260,upward ? above : below))}px`});
}
for (const id of ['sort','art-filter','expansion-category','card-size','favorite-list','default-favorite-list']) {
  const select = document.getElementById(id);
  const label = select.getAttribute('aria-label') || select.labels[0]?.querySelector('span')?.textContent || 'Opzioni';
  const root = document.createElement('div');
  const always = ['sort','card-size','favorite-list','default-favorite-list'].includes(id);
  root.className = 'choice-select' + (always ? ' choice-always' : ''); root.dataset.select = id;
  root.innerHTML = `<button type="button" class="choice-trigger" aria-haspopup="listbox" aria-expanded="false" aria-controls="choice-${id}-options"></button><div id="choice-${id}-options" class="choice-options filter-options" role="listbox" aria-label="${esc(label)}" hidden></div>`;
  select.classList.add(always ? 'choice-native-always' : 'mobile-native-select'); select.after(root);
  const choice = {root,trigger:$('.choice-trigger',root),options:$('.choice-options',root),label};
  choiceSelects.set(select,choice);
  choice.trigger.addEventListener('click', event => {
    event.preventDefault(); event.stopPropagation();
    if (root.classList.contains('is-open')) closeChoicePanels(); else openChoicePanel(choice);
  });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeChoicePanels(); choice.trigger.focus({preventScroll:true}); return; }
    if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const opened = root.classList.contains('is-open');
    if (!opened) openChoicePanel(choice);
    const options = $$('[role="option"]:not(:disabled)',root);
    const current = options.indexOf(document.activeElement);
    const selected = options.findIndex(option => option.getAttribute('aria-selected') === 'true');
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? options.length-1 : !opened ? Math.max(0,selected) : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options[index]?.focus({preventScroll:true});
    options[index]?.scrollIntoView({block:'nearest'});
  });
  choice.options.addEventListener('click', event => {
    const option = event.target.closest('[data-choice-value]');
    if (!option || option.disabled || select.disabled) return;
    event.preventDefault(); event.stopPropagation();
    if (select.value !== option.dataset.choiceValue) {
      select.value = option.dataset.choiceValue;
      select.dispatchEvent(new Event('change',{bubbles:true}));
    }
    syncChoiceSelects();
    closeChoicePanels(); choice.trigger.focus({preventScroll:true});
  });
}
syncChoiceSelects();
function currentFilterPanel() {
  return state.view === 'catalog' ? $('#filters') : null;
}
function syncMobileFilters() {
  const headerBottom = Math.max(0, $('.app-header').getBoundingClientRect().bottom);
  document.documentElement.style.setProperty('--filter-header-height', `${headerBottom}px`);
  const panel = currentFilterPanel();
  const available = mobileFilterMedia.matches && !!panel;
  if (!available) mobileFiltersOpen = false;
  const open = available && mobileFiltersOpen;
  const toggle = $('#mobile-filter-toggle');
  toggle.hidden = !available;
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', 'Altri filtri');
  if (open) $('#site-menu').open = false;
  if (panel) toggle.setAttribute('aria-controls', panel.id);
  $('#mobile-filter-backdrop').hidden = !open;
  document.documentElement.classList.toggle('mobile-filters-open', open);
  for (const candidate of [$('#filters'), $('#expansion-filters')]) {
    candidate.classList.toggle('mobile-drawer-open', open && candidate === panel);
    candidate.inert = mobileFilterMedia.matches && candidate.id === 'filters' && !open;
    if (candidate.inert) candidate.setAttribute('aria-hidden', 'true');
    else candidate.removeAttribute('aria-hidden');
  }
}
function setMobileFiltersOpen(open) {
  mobileFiltersOpen = open;
  if (!open) closeFilterPanels();
  syncMobileFilters();
}
function toggleMobileFilters(focusSearch = false) {
  if (!currentFilterPanel()) return;
  // Stop momentum before locking the page.
  if (!mobileFiltersOpen) window.scrollTo({top:window.scrollY,behavior:'instant'});
  setMobileFiltersOpen(!mobileFiltersOpen);
  if (mobileFiltersOpen && focusSearch) $('summary, button, select', currentFilterPanel())?.focus({preventScroll:true});
}
bindMobileFilterToggle($('#mobile-filter-toggle'), {
  toggle: toggleMobileFilters,
});
$('#mobile-filter-close').addEventListener('click', event => {
  event.preventDefault(); event.stopPropagation(); setMobileFiltersOpen(false);
  $('#mobile-filter-toggle').focus({preventScroll:true});
});
$('#mobile-filter-backdrop').addEventListener('click', () => setMobileFiltersOpen(false));
mobileFilterMedia.addEventListener('change', () => {
  setMobileFiltersOpen(false);
  syncCardSize();
});
window.addEventListener('pageshow', () => {
  syncChoiceSelects();
});
function closeFilterPanels(except) {
  $$('.multi-filter[open]').forEach(filter => {
    if (filter === except) return;
    dismissFilterPopover($('.filter-options',filter));
    filter.open = false;
  });
  closeChoicePanels();
}
function positionFilterPanel(filter) {
  const trigger = $('.filter-value', filter);
  const panel = $('.filter-options', filter);
  const mobile = mobileFilterMedia.matches;
  const inSheet = mobile && !!filter.closest('#filters');
  if(inSheet && typeof panel.showPopover === 'function'){
    if (filter.open) openSheetFilterPopover(panel,trigger);
    else panel.setAttribute('popover','manual');
    return;
  }
  const anchor = trigger.getBoundingClientRect();
  const filterBox = filter.getBoundingClientRect();
  const headerBottom = Math.max(0, $('.app-header').getBoundingClientRect().bottom);
  const below = window.innerHeight - anchor.bottom - 12;
  const above = anchor.top - headerBottom - 12;
  const upward = inSheet || (below < 170 && above > below);
  const maxHeight = Math.max(40, Math.min(260, upward ? above : below));
  Object.assign(panel.style, {
    position: mobile ? 'absolute' : 'fixed', width: `${anchor.width}px`, maxWidth: `${anchor.width}px`,
    left: mobile ? '0px' : `${anchor.left}px`, maxHeight: `${maxHeight}px`, top: 'auto', bottom: 'auto',
  });
  if (upward) panel.style.bottom = `${mobile ? filterBox.bottom - anchor.top + 5 : window.innerHeight - anchor.top + 5}px`;
  else panel.style.top = `${mobile ? anchor.bottom - filterBox.top + 5 : anchor.bottom + 5}px`;
}
$$('.multi-filter').forEach(filter => {
  // Native details opens after click; position its menu before that first paint.
  filter.addEventListener('click', event => {
    if (!filter.open && event.target.closest('summary')) positionFilterPanel(filter);
  });
  filter.addEventListener('toggle', () => {
    if (!filter.open) { dismissFilterPopover($('.filter-options',filter)); return; }
    closeFilterPanels(filter);
    positionFilterPanel(filter);
  });
});
document.addEventListener('click', event => {
  if (!event.target.closest('.multi-filter, .choice-select')) closeFilterPanels();
  if (!event.target.closest('#list-options')) $('#list-options').open=false;
  if (!event.target.closest('.game-picker')) $('#game-picker').open = false;
  if (!mobileFilterMedia.matches && !event.target.closest('.locale-picker')) headerLanguage.open = false;
  if (!event.target.closest('.site-menu')) $('#site-menu').open = false;
});
$('#site-menu').addEventListener('toggle', () => {
  const open = $('#site-menu').open;
  $('#site-menu summary').setAttribute('aria-label', open ? 'Chiudi impostazioni account' : 'Impostazioni account');
  if (open) { $('#game-picker').open = false; setMobileFiltersOpen(false); }
  else syncMobileFilters();
});
bindOutsideMenuDismiss($('#site-menu'), document, event => !$('#logout-confirm').hidden || !!event.target.closest('.mobile-dock'));
window.addEventListener('resize', () => { closeFilterPanels(); syncMobileFilters(); });
window.addEventListener('scroll', event => {
  if (!(event.target instanceof Element) || !event.target.closest('.filter-options')) closeFilterPanels();
}, true);
function syncBackToTop() {
  const expansions = state.view === 'expansions';
  backTop.hidden = ['home','illustrators'].includes(state.view) || window.scrollY < 240 || (expansions ? !$('#expansions-empty').hidden : !results.length || $('.catalog-toolbar').getBoundingClientRect().bottom > 0);
  if (!backTop.hidden) positionBackTop();
}
window.addEventListener('scroll', syncBackToTop, { passive: true });
function expansionArtwork(set) {
  if (!set.image) return `<span class="expansion-wordmark">${esc(set.name)}</span>`;
  if (set.imageFit) return `<svg class="expansion-product" viewBox="${set.imageFit.viewBox.join(' ')}" role="img" aria-label="${esc(set.name)}" focusable="false"><image data-src="${esc(set.image)}" width="${set.imageFit.width}" height="${set.imageFit.height}"/></svg>`;
  return `<img src="${esc(set.image)}" loading="lazy" alt="${esc(set.name)}" width="720" height="400" decoding="async"/>`;
}
function renderIllustrators() {
  if (!illustratorIndex.length) illustratorIndex=indexIllustrators(catalog.cards);
  const artists = filterIllustrators(illustratorIndex, state.artistQuery, state.game);
  if ($('#illustrator-search').value !== state.artistQuery) $('#illustrator-search').value = state.artistQuery;
  $('#illustrators-count').textContent = `${artists.length} ${artists.length === 1 ? 'illustratore' : 'illustratori'}`;
  $('#illustrators-grid').innerHTML = artists.map(artist => `<button class="illustrator-tile" data-illustrator="${esc(artist.name)}" title="${esc(artist.name)}"><span class="illustrator-name">${esc(artist.name)}</span><span class="illustrator-pill"><strong>${artist.games[state.game]}</strong> ${gameName(state.game)}</span></button>`).join('');
  $('#illustrators-empty').hidden = !!artists.length;
}
function expansionDatesMarkup(set) {
  return releaseDateRows(set).map(row => `<span class="regional-date">${row.region ? `<span class="region-code">${esc(row.region)}:</span>` : ''}${row.date ? `<time datetime="${esc(row.date)}" title="${esc(dateLabel(row.date))}">${shortDateLabel(row.date, '2-digit')}</time>` : '<span>N.D.</span>'}</span>`).join('');
}
function renderExpansions() {
  stopExpansionImages();
  const pokemon = state.game === 'pokemon';
  const sets = filterExpansionSets(catalog.sets, { game: state.game, query: state.expansionQuery, language: pokemon ? state.expansionLanguage : 'all', category: state.expansionCategory }, expansionCategories)
    .sort((a, b) => (a.groupOrder ?? 999) - (b.groupOrder ?? 999) || compareExpansionDates(a, b));
  $('#expansions-page').dataset.game = state.game;
  $('#expansions-title').textContent = `Espansioni ${gameName(state.game)}`;
  $('#expansion-filters').hidden = false;
  $('#expansion-languages').hidden = !pokemon;
  const categoryNames = pokemon ? expansionCategoryNames : onepieceExpansionCategoryNames;
  const categories = new Set(catalog.sets.filter(set => set.game === state.game).map(set => expansionCategories.get(`${set.game}:${set.id}`)));
  if ($('#expansion-category').dataset.game !== state.game) {
    $('#expansion-category').innerHTML = '<option value="all">Tutte le categorie</option>' + Object.entries(categoryNames).filter(([key]) => categories.has(key)).map(([key,name]) => `<option value="${key}">${esc(name)}</option>`).join('');
    $('#expansion-category').dataset.game = state.game;
  }
  if ($('#expansion-search').value !== state.expansionQuery) $('#expansion-search').value = state.expansionQuery;
  $$('[data-expansion-language]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.expansionLanguage === state.expansionLanguage)));
  $('#expansion-category').value = state.expansionCategory;
  syncChoiceSelects();
  $('#expansions-empty').hidden = !!sets.length;
  const grid = $('#expansions-grid');
  if (grid.dataset.game !== state.game) {
  const allSets = catalog.sets.filter(set => set.game === state.game);
  grid.innerHTML = groupExpansionSets(expansionTiles(allSets)).map((group, index) => {
    const key = `${state.game}:${group.name}`;
    const collapsed = collapsedExpansionGroups.has(key);
    const gridId = `set-group-grid-${index}`;
    const toggle = `<button class="expansion-group-toggle" data-expansion-group="${esc(key)}" aria-expanded="${!collapsed}" aria-controls="${gridId}" aria-label="${collapsed ? 'Espandi' : 'Comprimi'} ${esc(group.name)}">${icon('up')}<span class="expansion-group-name">${esc(group.name)}</span></button>`;
    return `<section class="expansion-group" aria-labelledby="set-group-${index}"><h3 id="set-group-${index}" class="expansion-group-title">${toggle}</h3><div id="${gridId}" class="expansions-grid" ${collapsed ? 'hidden' : ''}>${group.sets.map(set => `<a class="expansion-tile" data-set-game="${set.game}" href="#catalogo/${set.game}/${encodeURIComponent(set.id)}" title="${esc(setPreviewTitle(set))}"><div class="expansion-art">${expansionArtwork(set)}</div><div class="expansion-caption"><div class="expansion-name">${set.symbol ? `<img class="set-symbol" data-src="${esc(set.symbol)}" alt="" width="22" height="22" decoding="async"/>` : ''}<h4>${esc(setPreviewTitle(set))}</h4></div><div class="expansion-meta">${expansionDatesMarkup(set)}</div></div></a>`).join('')}</div></section>`;
  }).join('');
  grid.dataset.game = state.game;
  }
  const visible = new Set(sets.map(set => set.id));
  $$('.expansion-tile', grid).forEach(tile => { tile.hidden = !visible.has(decodeURIComponent(tile.hash.split('/').pop())); });
  $$('.expansion-group', grid).forEach(group => { group.hidden = !$$('.expansion-tile',group).some(tile => !tile.hidden); });
  stopExpansionImages = loadVisibleImages($('#expansions-grid'));
  syncBackToTop();
}
function navigate(view, game = state.game, setId) {
  const route = view === 'home' ? 'home' : view === 'illustrator' ? `illustratore/${encodeURIComponent(state.illustrator)}/${game}` : `${view === 'expansions' ? 'espansioni' : view === 'illustrators' ? 'illustratori' : view === 'collection' ? 'collezione' : view === 'favorites' ? 'preferiti' : 'catalogo'}/${game}${setId ? '/' + encodeURIComponent(setId) : ''}`;
  navigateHash('#'+route);
}
function navigateHash(hash) {
  if (location.hash !== hash) window.history.pushState(null,'',hash);
  if ($('#scan-dialog').open) $('#scan-dialog').close();
  readRoute();
}
function showRouteLoading(){
  if(document.documentElement.dataset.appLoading)return;
  render(true);
  for(const id of ['filters','expansions-page','illustrators-page','cards-page'])$('#'+id).hidden=true;
  $('#route-loading').hidden=false;
  backTop.hidden=true;
}
function readRoute() {
  $('#route-loading').hidden=true;
  renderCardResults.version = (renderCardResults.version || 0) + 1;
  if (routeReady) rememberViewFilters(viewFilterMemory, state);
  setMobileFiltersOpen(false);
  closeFilterPanels();
  $('#list-options').open=false;
  $('#game-picker').open = false;
  $('#site-menu').open = false;
  if ($('#image-dialog').open) $('#image-dialog').close();
  if ($('#card-dialog').open) $('#card-dialog').close();
  closePreviewActions();
  if (location.hash !== readRoute.hash) {
    readRoute.hash=location.hash;
    stopGalleryImages();
    galleryObserver?.disconnect();
    $('#gallery').replaceChildren();
    $('#empty-state').hidden=true;
    $('#gallery-more').hidden=true;
  }
  const route = routeSelection(location.hash, state.game);
  state.view = route.view;
  state.game = route.game;
  if (collectionRoute() && pendingAccount && !pendingAccount.uid) { navigate('favorites'); return; }
  if (state.view === 'home') { delete document.documentElement.dataset.appLoading; render(); window.scrollTo({top:0}); return; }
  if (!catalog) { showRouteLoading(); requestCatalog(); return; }
  try { state.illustrator = state.view === 'illustrator' ? illustratorSectionName(decodeURIComponent(route.rawIllustrator)) : ''; } catch { state.illustrator = ''; }
  let setId;
  try { setId = decodeURIComponent(route.rawSet); } catch { setId = ''; }
  const selectedSets = catalogSetSelections(state.game, setId, catalog.sets, catalog.setAliases);
  if (state.view==='catalog' && setId && selectedSets.length===1) {
    const canonicalSet=selectedSets[0].slice(state.game.length+1);
    if (canonicalSet!==setId) window.history.replaceState(null,'',`#catalogo/${state.game}/${encodeURIComponent(canonicalSet)}`);
  }
  Object.assign(state, restoredViewFilters(viewFilterMemory,state.view,state.game,setId ? selectedSets : undefined,state.illustrator));
  if (state.view === 'illustrator' && window.matchMedia('(max-width:700px)').matches) state.size = 'small';
  const needed = collectionRoute() ? [] : cardGamesForView(state.view,state.game);
  const selection=state.view==='catalog'?{sets:state.sets}:undefined;
  if (needed.some(game=>!catalogLoader.ready(game,selection))) {
    showRouteLoading();
    const hash=location.hash;
    requestCards(needed,selection).then(()=>{if(location.hash===hash)readRoute();}).catch(error=>{if(location.hash===hash)showCatalogError(error);});
    return;
  }
  if (!collectionRoute()) populateFilters();
  render();
  if (!['catalog','favorites','illustrator'].includes(state.view)) delete document.documentElement.dataset.appLoading;
  window.scrollTo({ top: 0 });
}
function favoriteMarkup(card, detail = false, product=card.setId,language=card.imageLanguage) {
  const on = isFavoriteCard(card.id);
  const remove = state.view === 'favorites' && !ownedView() && on;
  const label = remove ? `Rimuovi da ${activeList().name}` : on ? 'Gestisci liste' : 'Aggiungi ai preferiti';
  const heart = `<button class="${detail ? 'detail-favorite icon-button' : 'favorite-button'} ${on ? 'is-favorite' : ''}" data-favorite="${esc(card.id)}" ${libraryLoading ? 'disabled' : ''} aria-label="${esc(label)}: ${esc(card.name)} — ${esc(card.code)} — ${esc(card.variantLabel)}" aria-pressed="${on}">${icon('heart')}</button>`;
  const owned = isOwnedCard(card.id);
  const actions=`<span class="card-actions"><button type="button" data-actions="${esc(card.id)}" aria-label="Azioni carta" aria-expanded="false">+</button>${heart}<button type="button" data-owned="${esc(card.id)}" data-product="${esc(product)}" data-language="${esc(language)}" aria-label="${owned?'Rimuovi dalla collezione':'Aggiungi alla collezione'}" aria-pressed="${owned}" ${libraryLoading?'disabled':''}>${icon('euro')}</button></span>`;
  return detail ? `<span class="detail-action-slot">${actions}</span>` : actions;
}
function displayedPrint(card,saved) {
  const displaySet=cardDisplaySet(card,state.sets,catalog.sets).id;
  const product=saved?.product || card.productVersions?.find(print=>print.setId===displaySet || print.productId===displaySet)?.productId || displaySet;
  const images=cardProductImages(card,product);
  const image=images.find(image=>image.language===(saved?.language || card.imageLanguage)) || images[0];
  return {product,language:image.language,image};
}
function tile(card) {
  const list = ownedView() ? activeList() : null;
  const {image,product}=displayedPrint(card,list?.prints?.[card.id]);
  const subtitle = card.category === 'DON!!' ? donProvenanceLabel(card,product,catalog.products) : [cardPrintCode(card), ...cardRarities(card).filter(rarity => rarity && rarity !== 'Unknown')].join(' · ');
  const purchase = list ? `<div class="purchase-price"><label for="price-${esc(card.id)}">Prezzo di acquisto</label><div class="purchase-price-controls"><div class="purchase-price-field"><input id="price-${esc(card.id)}" type="text" inputmode="decimal" lang="it" maxlength="9" data-purchase-price="${esc(card.id)}" aria-label="Prezzo di acquisto: ${esc(card.name)}"/><span class="purchase-currency" aria-hidden="true">€</span></div><button type="button" class="icon-button" data-confirm-price aria-label="Conferma prezzo" title="Conferma prezzo" disabled>${icon('check')}</button></div></div>` : '';
  return `<article class="card-tile" data-card-game="${card.game}"><div class="card-art"><button class="art-open" data-open-card="${esc(card.id)}" aria-label="Apri ${esc(card.name)} — ${esc(card.code)} — ${esc(card.variantLabel)}"><img src="${image.image}" loading="lazy" alt="${esc(card.name)} — ${esc(card.variantLabel)}" width="${card.imageWidth}" height="${card.imageHeight}" decoding="async"/></button>${favoriteMarkup(card,false,product,image.language)}</div><div class="card-caption"><button class="card-name" data-open-card="${esc(card.id)}" title="${esc(card.name)}">${esc(card.name)}</button><p class="card-subtitle" title="${esc(subtitle)}">${esc(subtitle)}</p>${purchase}</div></article>`;
}
function syncHeaderGame(game = state.game) {
  $$('#game-picker [data-game]').forEach(button => {
    const active = button.dataset.game === game;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  const logo = $('#current-game-logo');
  const source = new URL(`logos/${game}/${game}_logo.webp`, assetBase).href;
  if (logo.src !== source) logo.src = source;
  logo.alt = game === 'pokemon' ? 'Pokémon Trading Card Game' : 'One Piece Card Game';
}
function render(loading = false) {
  const home = state.view === 'home';
  document.documentElement.dataset.view = state.view;
  $('#home-page').hidden = !home;
  $('.layout').hidden = home;
  $('.skip-link').href = home ? '#home-page' : '#gallery';
  $('.skip-link').textContent = home ? 'Vai al contenuto' : 'Vai alle carte';
  $('#home-link').href = '#home';
  $('#home-link').setAttribute('aria-label', 'TCG Art Atlas — Homepage');
  $$('[data-view]').forEach(button => { const active = button.dataset.view === state.view || (state.view === 'illustrator' && button.dataset.view === 'illustrators'); button.classList.toggle('active', active); if (active) button.setAttribute('aria-current','page'); else button.removeAttribute('aria-current'); });
  if(ownedView()){for(const button of document.querySelectorAll('.view-tabs [data-view]')){button.classList.toggle('active',button.dataset.view==='collection');if(button.dataset.view==='collection')button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');}}
  for (const button of $$('#mobile-list-tabs [data-view]')) {
    const active=state.view==='favorites' && (button.dataset.view==='collection')===collectionRoute();
    button.classList.toggle('active',active);
    if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  }
  syncMobileNavigation();
  syncHeaderGame();
  if (loading) return;
  if (home) { stopGalleryImages(); stopExpansionImages(); galleryObserver?.disconnect(); backTop.hidden = true; syncMobileFilters(); warmHomeImages(); return; }
  clearTimeout(homeImagesTimer); stopHomeImages(); homeImagesStarted = false;
  if (!catalog || !collectionRoute() && cardGamesForView(state.view,state.game).some(game=>!catalogLoader.ready(game,state.view==='catalog'?{sets:state.sets}:undefined))) return;
  if (['expansions','illustrators'].includes(state.view)) { stopGalleryImages(); galleryObserver?.disconnect(); }
  if (state.view !== 'expansions') stopExpansionImages();
  syncLibraryIndexes();
  const expansions = state.view === 'expansions';
  const artist = state.view === 'illustrator';
  const directory = state.view === 'illustrators';
  const favorites = state.view === 'favorites';
  $('#illustrators-page').hidden = !directory;
  $('#expansions-page').hidden = !expansions;
  $('#cards-page').hidden = expansions || directory;
  $('#filters').hidden = expansions || artist || directory || favorites;
  $('#catalog-search').hidden = state.view !== 'catalog';
  $('.layout').classList.toggle('show-expansions', expansions || artist || directory || favorites);
  $('.app-header').classList.toggle('directory-header', expansions || artist || directory || favorites);
  syncMobileFilters();
  $('#illustrator-heading').hidden = !artist;
  $('#favorites-heading').hidden = state.view !== 'favorites';
  if (state.view === 'favorites') renderFavoriteLists();
  if (directory) { renderIllustrators(); syncBackToTop(); return; }
  if (expansions) { renderExpansions(); syncBackToTop(); return; }
  syncSortOptions();
  renderCardResults();
}
function renderCardResults() {
  const request = renderCardResults.version = (renderCardResults.version || 0) + 1;
  if(typeof catalogLoader!=='undefined'&&state.view==='catalog'&&!catalogLoader.ready(state.game,{sets:state.sets})){
    $('#gallery').setAttribute('aria-busy','true');
    requestCards([state.game],{sets:state.sets}).then(()=>{if(request===renderCardResults.version){populateFilters();renderCardResults();}}).catch(showCatalogError);return;
  }
  const view = state.view;
  const artist = state.view === 'illustrator', favorites = state.view === 'favorites';
  galleryObserver?.disconnect();
  visibleCount = 100;
  stopGalleryImages();
  const expansionNames = artist ? artistExpansionNames : null;
  const filters = favorites ? {game:'all',art:'all',sort:collectionRoute()?state.ownedSort:state.favoriteSort,onlyFavorites:true} : artist ? {game:state.game,art:'all',sort:state.sort,illustrator:state.illustrator,query:state.artistCardQuery,searchExpansions:true,expansionNames} : {...state};
  const commit = cards => {
  if (!cards || request !== renderCardResults.version || state.view !== view) return;
  results = cards;
  $('#gallery').removeAttribute('aria-busy');
  $('#gallery').inert = false;
  delete document.documentElement.dataset.appLoading;
  if (artist) {
    $('#illustrator-title').textContent = state.illustrator || 'Illustratore';
    if ($('#artist-card-search').value !== state.artistCardQuery) $('#artist-card-search').value = state.artistCardQuery;
  }
  appendCardBatch(false);
  $('#empty-state').hidden = !!results.length;
  if (!results.length && ownedView()) { $('#empty-state').textContent=activeList().favorites.length ? 'Nessuna carta corrisponde ai filtri.' : 'La collezione è vuota'; } else if (!results.length) {
    const emptyList = favorites && !activeList().favorites.length;
    $('#empty-state').innerHTML = `<p>${emptyList ? 'La lista è ancora vuota' : favorites ? 'Nessuna carta disponibile in questa lista' : 'Nessuna carta trovata.'}</p>${emptyList ? '<p class="secondary-text">Clicca sul bottone con il cuore delle carte che vuoi aggiungere</p><button class="secondary-button" data-view="catalog">Esplora il catalogo</button>' : favorites ? '' : `<button class="secondary-button filter-reset" data-action="reset" ${hasCatalogFilters(state) ? '' : 'disabled'}>${icon('reset')}<span>Azzera filtri</span></button>`}`;
  }
  renderFilterChips();
  if (artist || favorites) $('#filter-chips').hidden = true;
  syncBackToTop();
  };
  const drawResults = cards => {
    if (!priceSort(filters.sort) || !cards.length) return commit(cards);
    if (request !== renderCardResults.version || state.view !== view) return;
    $('#gallery').setAttribute('aria-busy','true');
    const savedPrints = ownedView() ? activeList().prints : null;
    const guides = [...new Set(cards.map(card=>card.game))].map(async game=>[game,await loadCardmarketPrices(game).catch(()=>null)]);
    Promise.all(guides).then(entries=>{
      if (request !== renderCardResults.version || state.view !== view) return;
      const byGame = new Map(entries);
      commit(sortByMarketPrice(cards,filters.sort,card=>{
        const {product,language} = displayedPrint(card,savedPrints?.[card.id]);
        const price = priceEntry(byGame.get(card.game),card.id,product,language);
        const metric = marketPriceMetric(price);
        return metric ? price[metric] : null;
      }));
    });
  };
  if (collectionRoute()) {
    if (!ownedView() || libraryLoading) { commit([]); $('#empty-state').hidden=true; return; }
    const list=activeList();
    const draw=()=>drawResults(orderedFilterCards(filterOwnedCards(list.favorites,cardsById,ownedFilters),{game:ownedFilters.game,sort:filters.sort}));
    const missing=list.favorites.filter(id=>!cardsById.has(id)&&!unavailableOwnedCards.has(id));
    if (!missing.length) draw();
    else {
      $('#gallery').setAttribute('aria-busy','true');
      requestOwnedCards(missing).then(() => {
        if (request!==renderCardResults.version || !ownedView()) return;
        draw();
        renderOwnedSummary();
      }).catch(error=>{if(request===renderCardResults.version)showCatalogError(error);});
    }
    return;
  }
  const fallback = () => { if (request === renderCardResults.version && state.view === view) drawResults(visibleCardResults(filterCards(catalog.cards,filters,favoriteIds()),filters.art)); };
  if (typeof filterEngine !== 'undefined' && filterEngine) {
    $('#gallery').setAttribute('aria-busy','true');$('#gallery').inert=true;
    filterEngine.search(filters,favoriteIds()).then(ids=>{if(ids)drawResults(ids.map(id=>cardsById.get(id)).filter(Boolean));}).catch(()=>{filterEngine?.close();filterEngine=null;fallback();});
  } else fallback();
}
function appendCardBatch(extend = true) {
  if (extend) visibleCount = Math.min(results.length,visibleCount + 100);
  const list = state.view === 'favorites' && ownedView() ? activeList() : null;
  const batch = results.slice(0,visibleCount);
  const items = batch.map(card=>{
    const {image,product}=displayedPrint(card,list?.prints?.[card.id]);
    return {key:`${card.id}:${product}:${image.image}:${list?'collection':''}`,card};
  });
  stopGalleryImages();
  reconcileChildren($('#gallery'),items,item=>markupNode(tile(item.card)));
  syncFavoriteButtons($('#gallery'));
  if(list)for(const input of $('#gallery').querySelectorAll('[data-purchase-price]'))updatePurchaseEditor(input,list.purchases[input.dataset.purchasePrice]??1);
  for(const image of [...$('#gallery').querySelectorAll('img')].slice(0,12)){image.loading='eager';image.fetchPriority='high';}
  syncCardSize();
  stopGalleryImages = loadVisibleImages($('#gallery'));
  const more = visibleCount < results.length;
  $('#gallery-more').hidden = !more;
  $('#gallery-more').disabled = false;
  galleryObserver?.disconnect();
  if (more && globalThis.IntersectionObserver) {
    const observer = new IntersectionObserver(entries=>{
      if (galleryObserver !== observer || !entries.some(entry=>entry.isIntersecting) || $('#cards-page').hidden || $('#card-dialog').open) return;
      observer.disconnect();
      appendCardBatch();
    },{rootMargin:'500px'});
    galleryObserver = observer;
    observer.observe($('#gallery-more'));
  }
  syncBackToTop();
}
$('#gallery-more').addEventListener('click',()=>appendCardBatch());

function renderFilterChips() {
  const items = [];
  if (activeSearchQuery(state.query)) items.push(['query', '', `Ricerca: ${state.query.trim()}`]);
  for (const [key, values] of [['sets', state.sets], ['categories', state.categories], ['rarities', state.rarities], ['traits', state.traits]]) {
    for (const value of values) {
      const set = key === 'sets' ? catalog.sets.find(set => `${set.game}:${set.id}` === value) : null;
      const label = key === 'sets' ? set ? setFilterLabel(set, setLabels) : value : key === 'categories' ? categoryNames[value] || value : key === 'traits' ? traitNames[value] || value : value;
      items.push([key, value, label]);
    }
  }
  if (state.game === 'onepiece' && state.art !== 'all') items.push(['art', '', state.art === 'standard' ? 'Artwork standard' : 'Artwork alternativi']);
  $('#reset-filters').disabled = !hasCatalogFilters(state);
  $('#filter-chips').hidden = !items.length;
  reconcileChildren($('#filter-chips'), items.map(([key,value,label])=>({key:JSON.stringify([key,value,label]),filter:key,value,label})), item=>markupNode(`<button class="filter-chip" data-remove-filter="${item.filter}" data-filter-value="${esc(item.value)}" aria-label="Rimuovi filtro: ${esc(item.label)}">${esc(item.label)}${icon('close')}</button>`));
}

function resetFilters() {
  if (!hasCatalogFilters(state)) return;
  Object.assign(state, defaultCatalogFilters(state.game));
  syncFilters(); $('#art-filter').value = state.art; $('#sort').value = state.sort; $('#search').value = state.query; renderCardResults();
}
function collectionRoute(){return state.view==='favorites' && location.hash.split('/')[0]==='#collezione';}
function ownedView(){return collectionRoute() && !!libraryStore?.scope?.uid;}
const ownedFilters={game:'all',query:''};
let ownedSize='medium';
function syncCardSize() {
  const select = $('#card-size'), owned = collectionRoute();
  select.querySelector('option[value=small]').hidden = owned;
  select.value = owned ? ownedSize : state.size;
  $('#gallery').dataset.size = select.value;
  syncChoiceSelects();
}
let ownedCardLocations;
const unavailableOwnedCards=new Set();
function filterOwnedCards(ids,cards,filters) {
  const query=activeSearchQuery(filters.query).split(' ').filter(Boolean);
  return ids.map(id=>cards.get(id)).filter(card=>card && (filters.game==='all'||card.game===filters.game) &&
    (!query.length || query.every(word=>cardFilterData(card).text.includes(word))));
}
async function requestOwnedCards(ids) {
  const index=catalogData.collectionIndex;
  if (index) {
    ownedCardLocations ??= loadCatalogFile(index).then(rows=>new Map(rows.flatMap((ids,position)=>ids.map(id=>[id,catalogData.cardFiles[position].key]))))
      .catch(error=>{ownedCardLocations=undefined;throw error;});
    const locations=await ownedCardLocations;
    const keys=new Set(ids.map(id=>locations.get(id)).filter(Boolean));
    if (keys.size) await requestCards(['pokemon','onepiece'],{keys},false);
  } else await requestCards(['pokemon','onepiece'],undefined,false);
  for (const id of ids) if (!cardsById.has(id)) unavailableOwnedCards.add(id);
}
function ordinaryLists(){return collection.lists.filter(l=>l.kind!=='collection');}
function personalCollection(){return collection.lists.find(l=>l.kind==='collection');}
function activeList() {
  if(ownedView())return personalCollection();
  return ordinaryLists().find(list => list.id === activeListId) || ordinaryLists()[0];
}
let ownedIds = new Set();
function syncLibraryIndexes() {
  const ids = state.view === 'favorites' && !ownedView() ? activeList().favorites : ordinaryLists().flatMap(list=>list.favorites);
  favoriteIndex = indexFavorites(catalog.cards,ids);
  ownedIds = new Set(libraryStore?.scope?.uid ? personalCollection().favorites : []);
}
const isFavoriteCard = id => favoriteIds().has(id);
const isOwnedCard = id => ownedIds.has(id);
function memberLists(id) {
  return collection.lists.filter(list => list.favorites.some(value => value === id)).map(list => list.id);
}
async function renderOwnedSummary(){
  const list=activeList(), panel=$('#owned-summary'), generation=panel.generation=(panel.generation||0)+1;
  const ids=list.favorites, euro=n=>new Intl.NumberFormat(globalThis.TCG_I18N?.locale || 'it-IT',{style:'currency',currency:'EUR'}).format(n);
  const spent=ids.reduce((sum,id)=>sum+(list.purchases[id]??1),0);
  $('#owned-spent').textContent=euro(spent);
  $('#owned-value').textContent='…';
  $('#owned-missing').hidden=true;
  const games=[...new Set(ids.map(id=>cardsById.get(id)?.game).filter(Boolean))];
  const guides=new Map(await Promise.all(games.map(async game=>[game,await pricesWithHistory(game).catch(()=>null)])));
  let value=0, missing=0;
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Rome'}), day=Date.parse(today);
  const guideDates=new Map([...guides].map(([game,guide])=>[game,{
    age:(day-Date.parse(guide?.createdAt?.slice(0,10)))/86400000,
    history:Object.entries(guide?.history||{}).filter(([date])=>{
      const age=(day-Date.parse(date))/86400000;
      return age>=0 && age<=7;
    }).map(([,rows])=>rows),
  }]));
  for(const id of ids){
    const card=cardsById.get(id),guide=guides.get(card?.game),lang=list.prints?.[id]?.language||card?.imageLanguage||card?.imageVersions?.[0]?.language;
    const savedProduct=list.prints?.[id]?.product;
    const product=card?.productVersions?.length === 1
      ? card.productVersions[0].productId : savedProduct || card?.productId || card?.setId;
    const entry=card && priceEntry(guide,id,product,lang);
    if (!entry) { missing++; continue; }
    const {age:guideAge,history}=guideDates.get(card.game);
    const lows=[];
    for (const rows of history) if (rows[entry.idProduct]?.[1]>0) lows.push(rows[entry.idProduct][1]);
    if(guideAge>=0 && guideAge<=7 && entry?.low>0)lows.push(entry.low);
    const amount=(guideAge===0 && entry?.low)||(lows.length?Math.min(...lows):0)||entry?.trend;
    if(amount>0)value+=amount;else missing++;
  }
  if(panel.generation!==generation || !ownedView()) return;
  $('#owned-value').textContent=missing && missing===ids.length?'N.D.':euro(value);
  $('#owned-missing').textContent=missing===1?'Prezzo non disponibile per 1 carta':`Prezzo non disponibile per ${missing} carte`;
  $('#owned-missing').hidden=!missing;
}
function renderFavoriteLists() {
  $('#owned-summary').hidden=!ownedView();
  for(const node of document.querySelectorAll('#favorites-heading .favorites-title-row,#favorites-heading .list-toolbar,#favorites-heading .favorites-settings'))node.hidden=collectionRoute();
  if (collectionRoute()) {
    if (ownedView() && !libraryLoading && activeList().favorites.every(id=>cardsById.has(id)||unavailableOwnedCards.has(id))) renderOwnedSummary();
    return;
  }
  activeListId = activeList().id;
  const options = ordinaryLists().map(list => `<option value="${esc(list.id)}">${esc(list.name)} (${indexFavorites(catalog.cards, list.favorites).ids.size})</option>`).join('');
  $('#favorite-list').innerHTML = $('#default-favorite-list').innerHTML = options;
  $('#favorite-list').value = activeListId;
  $('#default-favorite-list').value = collection.defaultListId || activeListId;
  $('#auto-save-list').checked = !!collection.defaultListId;
  $('.favorite-preference').classList.toggle('has-auto-save',!!collection.defaultListId);
  for (const control of $$('#favorites-heading button, #favorites-heading input, #favorites-heading select')) control.disabled = libraryLoading;
  $('#delete-list').disabled = libraryLoading || ordinaryLists().length === 1 || activeList().kind==='collection';
  $('#rename-list').disabled = libraryLoading || activeList().kind==='collection';
  $('#clear-list').disabled = libraryLoading || !activeList().favorites.length && !Object.keys(activeList().notes).length;
}
function refreshFavorites(message, changedIds) {
  persist();
  if (!changedIds || state.view === 'favorites') render();
  else syncLibraryIndexes();
  const changed = changedIds && new Set(changedIds);
  const buttons = changed ? $$('[data-favorite]') : $('#card-dialog').open ? [$('.detail-favorite')] : [];
  syncFavoriteButtons(null, buttons, changed);
  syncOwnedButtons(document,changed);
  if (storageAvailable && message) toast(message);
}
function syncFavoriteButtons(root, buttons = $$('[data-favorite]', root), changed) {
  for (const button of buttons) {
    if (changed && !changed.has(button.dataset.favorite)) continue;
    const card = cardsById.get(button.dataset.favorite);
    if (!card) continue;
    const on = isFavoriteCard(card.id);
    const label = state.view === 'favorites' && !ownedView() && on ? `Rimuovi da ${activeList().name}` : on ? 'Gestisci liste' : 'Aggiungi ai preferiti';
    button.classList.toggle('is-favorite', on);
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', `${label}: ${card.name} — ${card.code} — ${card.variantLabel}`);
  }
  if(root)syncOwnedButtons(root,changed);
}
function syncOwnedButtons(root,changed) {
  for (const button of $$('[data-owned]',root)) {
    if (changed && !changed.has(button.dataset.owned)) continue;
    const owned = isOwnedCard(button.dataset.owned);
    button.disabled=libraryLoading;
    button.setAttribute('aria-pressed',String(owned));
    button.setAttribute('aria-label',owned?'Rimuovi dalla collezione':'Aggiungi alla collezione');
  }
}
function renderFavoriteChoices(selected = memberLists(pendingFavoriteId)) {
  $('#favorite-list-choices').innerHTML = ordinaryLists().map(list => `<label class="check-option"><input type="checkbox" name="favorite-list-choice" value="${esc(list.id)}" ${selected.includes(list.id) ? 'checked' : ''}/><span>${esc(list.name)}</span></label>`).join('');
  $('#favorite-form button[type="submit"]').disabled = !ordinaryLists().some(list=>selected.includes(list.id));
}
function toggleFavorite(id) {
  if (libraryLoading) return;
  const memberships = memberLists(id);
  const target = state.view === 'favorites' && !ownedView() && memberships.includes(activeList().id) ? activeList().id : ordinaryLists().find(l=>l.id===collection.defaultListId)?.id;
  if (target) {
    const on = memberships.includes(target);
    saveCardMemberships(id,memberships,on ? memberships.filter(value => value !== target) : [...memberships,target]);
    return;
  }
  pendingFavoriteId = id;
  const card = cardsById.get(id);
  $('#favorite-card-label').textContent = `${card.name} · ${cardPrintCode(card)}`;
  renderFavoriteChoices();
  $('#favorite-dialog').showModal();
  $('#favorite-dialog').scrollTop = 0;
  $('#favorite-list-choices').scrollTop = 0;
}
function saveCardMemberships(id,previous,next,purchase) {
  const messages=listChangeMessages(cardsById.get(id).name,collection.lists,previous,next);
  if (!messages.length) return;
  collection=assignFavoriteLists(collection,id,next,purchase?.amount);
  if (purchase) personalCollection().prints[id]={product:purchase.product,language:purchase.language};
  refreshFavorites(messages,[id]);
}
function openListName(action) {
  if (libraryLoading) return;
  pendingListAction = action;
  $('#list-name-form button[type="submit"]').textContent = action === 'rename' ? 'Aggiorna nome' : 'Crea lista';
  $('#list-name-title').textContent = action === 'rename' ? 'Rinomina lista' : 'Nuova lista';
  $('#list-name').value = action === 'rename' ? activeList().name : '';
  $('#list-name-error').textContent = '';
  $('#list-name-dialog').showModal();
  $('#list-name').focus();
}
function openCard(id, mode = 'card', productSetId, preferredLanguage) {
  const saved = ['card','step'].includes(mode) && state.view==='favorites' && ownedView() ? activeList().prints?.[id] : null;
  productSetId ||= saved?.product;
  preferredLanguage ||= saved?.language;
  let card = catalog.cards.find(card => card.id === id);
  if (!card) return;
  const selection={group:cardArtworkKey(card)};
  if(typeof catalogLoader!=='undefined'&&!catalogLoader.ready(card.game,selection)){
    const request=openCard.request=(openCard.request||0)+1;
    requestCards([card.game],selection).then(()=>{if(openCard.request===request)openCard(id,mode,productSetId,preferredLanguage);}).catch(error=>toast(error.message));return;
  }
  stopDetailImage();
  const previous = catalog.cards.find(card => card.id === currentCardId);
  const sameArtwork = previous && cardArtworkKey(previous) === cardArtworkKey(card) && $('#card-dialog').open;
  if (!sameArtwork) { stopVariantImages(); imageLanguages.clear(); popupLanguage = undefined; }
  currentCardId = id;
  const dialog = $('#card-dialog');
  const preservePosition = dialog.open && ['variant','language','refresh'].includes(mode);
  const popupScroll = preservePosition ? {dialog:dialog.scrollTop,content:$('.detail-info-content')?.scrollTop || 0,body:$('.detail-body')?.scrollTop || 0} : {dialog:0,content:0,body:0};
  const hadVariantFocus = !!document.activeElement.closest('.variant-list');
  const hadLanguageFocus = !!document.activeElement.closest('.language-switch');
  dialog.dataset.cardGame = card.game;
  if (mode === 'card' || mode === 'scan') {
    filteredCardIds = mode==='scan' ? [id] : results.map(card => card.id);
    filteredCardIndex = Math.max(0, filteredCardIds.indexOf(id));
  }
  dialog.classList.toggle('instant-version', mode === 'variant' || mode === 'language');
  const variants = cardPopupVersions(catalog.cards, card, catalog.sets, catalog.products);
  const preferredSetId = productSetId || (mode === 'refresh' ? currentCardProductId : '') || cardDisplaySet(card, state.sets, catalog.sets).id;
  let activeVersion = selectPopupVersion(variants, id, preferredSetId);
  const versions = popupLanguages(activeVersion.imageVersions);
  if (preferredLanguage) popupLanguage = preferredLanguage;
  const image = versions.find(version => version.language === popupLanguage) || versions.find(version=>version.language===card.imageLanguage) || versions[0];
  if (!popupLanguage) popupLanguage = image.language;
  const translatedPrint = activeVersion.languagePrints?.find(print=>print.imageLanguage===image.language);
  if (translatedPrint) {
    card = catalog.cards.find(card=>card.id===translatedPrint.id);
    activeVersion = selectPopupVersion(variants,translatedPrint.id,translatedPrint.productId);
    currentCardId = card.id;
  }
  currentCardSetId = activeVersion.setId;
  currentCardProductId = activeVersion.productId;
  let displaySet = activeVersion.product || catalog.sets.find(set => set.game === card.game && set.id === currentCardSetId);
  if (card.game === 'pokemon' && card.releaseDate && !displaySet.releaseDates) displaySet = {...displaySet,releaseDate:card.releaseDate};
  imageLanguages.set(activeVersion.versionKey, image.language);
  const expansionReferences = popupExpansionReferences(variants, activeVersion, image.language);
  const facts = [
    ['Espansione', expansionReferences.map(reference => `<span class="expansion-reference"><a class="text-button" href="#catalogo/${card.game}/${encodeURIComponent(reference.setId)}" draggable="false" data-open-set="${esc(reference.setId)}" data-set-game="${card.game}">${esc(popupExpansionLabel(reference, displaySet))}</a></span>`).join(''), true],
    ['Illustratore', card.illustrator ? illustratorCredits(card.illustrator).map(name=>`<a href="#illustratore/${encodeURIComponent(illustratorSectionName(name))}" data-illustrator="${esc(illustratorSectionName(name))}">${esc(name)}</a>`).join(' &amp; ') : 'N.D.', true],
  ];
  const previewVersions = popupVariantPreviews(variants, activeVersion);
  const printTypes = card.game === 'pokemon' ? pokemonPrintTypes(card) : '';
  const variantItems = previewVersions.map(entry => {
    const remembered = entry.imageVersions.find(view=>view.language===imageLanguages.get(entry.versionKey));
    const other = entry.versionKey === activeVersion.versionKey ? {...activeVersion,image:image.image} : {...entry,image:remembered?.image || entry.image};
    return `<button data-render-key="${esc(entry.previewKey)}" class="variant-thumb ${other.versionKey === activeVersion.versionKey ? 'selected' : ''}" data-variant="${esc(other.id)}" data-variant-set="${esc(other.productId || other.setId)}" title="${esc(other.variantLabel)}" aria-label="${esc(other.variantLabel)} — ${esc(cardPrintCode(other))}" aria-pressed="${other.versionKey === activeVersion.versionKey}"><img data-src="${esc(other.image)}" alt="" decoding="async"/><span>${esc(other.variantLabel)}</span></button>`;
  }).join('');
  const markup = `
    <button class="detail-close icon-button" data-close="card-dialog" aria-label="Chiudi carta">${icon('close')}</button>
    <div class="detail-body">
    <div class="detail-art"><div class="detail-image-frame"><button class="detail-image-open" data-enlarge-image aria-label="Schermo intero: ${esc(card.name)}"><img id="detail-image" fetchpriority="high" decoding="async" data-src="${esc(image.image)}" width="${image.width || card.imageWidth}" height="${image.height || card.imageHeight}" alt="${esc(card.name)} — ${esc(card.code)} — ${esc(languageName(image.language))}"/></button><div class="detail-image-actions"><button class="detail-fullscreen" data-enlarge-image>${icon('expand')}Schermo intero</button><a class="detail-new-tab" data-image-tab href="${esc(image.image)}" target="_blank" rel="noopener">Immagine in una nuova scheda${icon('external')}</a></div></div><p class="detail-image-hint">Tocca l’immagine per ingrandirla</p></div>
    <div class="detail-info"><div class="detail-info-content">
      <header class="detail-heading">${favoriteMarkup(card,true,activeVersion.productId||card.setId,image.language)}<h2 id="detail-title">${esc(card.name)}</h2></header>
      <dl class="detail-facts">${facts.map(([name, value, markup], index) => `<div><dt>${esc(name)}</dt><dd>${markup ? factValue(value) : esc(factValue(value))}</dd></div>${index === 0 && card.category !== 'DON!!' ? `<div class="card-identity-row"><dt class="inline-facts"><span>${card.game === 'pokemon' ? 'Numero' : 'Codice'}</span><span>Rarità</span></dt><dd class="inline-facts"><span class="card-number">${esc(numbersLabel(card))}</span><span>${esc(factValue(cardRarities(card).join(' / ')))}</span></dd></div>` : ''}`).join('')}
        <div class="language-row"><dt>Lingua</dt><dd>${versions.length > 1 ? `<div class="language-switch" role="group" aria-label="Lingua della carta">${versions.map(version => `<button type="button" data-image-language="${esc(version.language)}" aria-pressed="${version.language === image.language}">${esc(languageName(version.language))}</button>`).join('')}</div>` : `<span>${esc(languageName(image.language))}</span>`}</dd></div>
        ${printTypes ? `<div class="print-types-row"><dt>Tipologie</dt><dd>${esc(printTypes)}</dd></div>` : ''}
        <div class="release-date-row"><dt>Uscita</dt><dd class="inline-facts release-date-values">${popupReleaseDateRows(displaySet,card).map(row => `<span>${row.region ? `<span class="region-code">${esc(row.region)}:</span> ` : ''}${row.date ? `<time datetime="${esc(row.date)}" title="${esc(dateLabel(row.date)+(card.releaseDateDayDefault ? " — giorno 1 convenzionale: la fonte indica solo il mese" : card.releaseDateSharedJapanese ? " — prima distribuzione giapponese" : ""))}">${shortDateLabel(row.date)}</time>` : 'N.D.'}</span>`).join('')}</dd></div>
        <div class="cardmarket-price-row"><dt>Prezzo (trend)</dt><dd class="cardmarket-price-value" aria-live="polite">${expansionReferences.map(() => '<span class="price-reference">N.D.</span>').join('')}</dd></div>
      </dl>
      <form class="card-observation-form" data-card-id="${esc(card.id)}" data-product-set="${esc(currentCardSetId)}" data-product-id="${esc(currentCardProductId)}" data-version-key="${esc(card.id+':'+currentCardProductId)}" data-language="${esc(image.language)}"><label for="card-observation">Osservazioni</label><div class="observation-fields"><textarea id="card-observation" name="text" maxlength="5000" rows="2" placeholder="Segnala un problema con questa variante" required>${esc(reviewDrafts.get(card.id+':'+currentCardProductId)?.text || '')}</textarea><button type="submit" class="secondary-button">Invia</button></div><p class="observation-status" role="status" aria-live="polite"></p></form>
      ${previewVersions.length > 1 ? `<section class="detail-variants" aria-labelledby="variants-title"><h3 id="variants-title">Varianti</h3><div class="variant-list" tabindex="0" aria-label="Varianti disponibili">${variantItems}</div></section>` : ''}
    </div><nav class="detail-navigation page-controls" aria-label="Navigazione carte filtrate"><button class="icon-button" data-step="-1" aria-label="Carta precedente" ${filteredCardIds.length < 2 ? 'disabled' : ''}>${icon('left')}</button><span aria-live="polite">${filteredCardIndex + 1}/${filteredCardIds.length}</span><button class="icon-button" data-step="1" aria-label="Carta successiva" ${filteredCardIds.length < 2 ? 'disabled' : ''}>${icon('right')}</button></nav></div></div>`;
  const variantsChanged = sameArtwork ? patchPopupContent(dialog,markup) : (dialog.innerHTML = markup, true);
  renderCardmarketPrice($('.cardmarket-price-value', dialog), expansionReferences, image.language);
  if (!dialog.open) dialog.showModal();
  if (!preservePosition) $('.detail-close').focus({preventScroll:true});
  else if (hadVariantFocus) $('.variant-thumb.selected')?.focus({preventScroll:true});
  else if (hadLanguageFocus) $('[data-image-language][aria-pressed=true]')?.focus({preventScroll:true});
  dialog.scrollTop = popupScroll.dialog;
  $('.detail-info-content').scrollTop = popupScroll.content;
  $('.detail-body').scrollTop = popupScroll.body;
  stopDetailImage = loadVisibleImages($('.detail-art',dialog));
  if (variantsChanged) { stopVariantImages(); stopVariantImages = loadVisibleImages($('.detail-variants',dialog)); }
}
$('#card-dialog').addEventListener('close',()=>{ imageLanguages.clear(); popupLanguage = undefined; stopDetailImage(); stopVariantImages(); if (visibleCount < results.length) { galleryObserver?.disconnect(); galleryObserver?.observe($('#gallery-more')); } });
function selectPopupLanguage(language) {
  const card = catalog.cards.find(card => card.id === currentCardId);
  if (!card) return;
  const version = selectPopupVersion(cardPopupVersions(catalog.cards,card,catalog.sets,catalog.products),card.id,currentCardProductId);
  if (!version || !popupLanguages(version.imageVersions).some(image=>image.language===language)) return;
  const print = version.languagePrints?.find(print=>print.imageLanguage===language) || version;
  openCard(print.id,'language',print.productId,language);
}
function stepCard(delta) {
  if (filteredCardIds.length < 2) return;
  filteredCardIndex = (filteredCardIndex + delta + filteredCardIds.length) % filteredCardIds.length;
  openCard(filteredCardIds[filteredCardIndex], 'step');
}
let openPreviewActions;
function setCardActionsOpen(actions, open) {
  actions.classList.toggle('expanded',open);
  actions.querySelector('[data-actions]').setAttribute('aria-expanded',String(open));
  if (open && actions.closest('.card-tile')) openPreviewActions=actions;
  else if (!open && openPreviewActions===actions) openPreviewActions=undefined;
}
function closePreviewActions() {
  if (openPreviewActions) setCardActionsOpen(openPreviewActions,false);
}
const collectionTooltip = $('#collection-tooltip');
let collectionTooltipAnchor;
function hideCollectionTooltip() {
  if (!collectionTooltipAnchor) return;
  collectionTooltipAnchor.removeAttribute('aria-describedby');
  collectionTooltipAnchor=undefined;
  collectionTooltip.hidePopover?.();
  collectionTooltip.hidden=true;
}
function showCollectionTooltip(button) {
  hideCollectionTooltip();
  collectionTooltipAnchor=button;
  button.setAttribute('aria-describedby',collectionTooltip.id);
  collectionTooltip.hidden=false;
  collectionTooltip.showPopover?.();
  const rect=button.getBoundingClientRect(),width=collectionTooltip.offsetWidth,height=collectionTooltip.offsetHeight;
  const left=Math.max(8,Math.min(innerWidth-width-8,rect.left+(rect.width-width)/2));
  const top=rect.bottom+8+height<=innerHeight ? rect.bottom+8 : rect.top-height-8;
  Object.assign(collectionTooltip.style,{left:`${left}px`,top:`${Math.max(8,top)}px`});
}
window.addEventListener('resize',hideCollectionTooltip);
window.addEventListener('scroll',() => {
  closePreviewActions();
  hideCollectionTooltip();
}, {capture:true,passive:true});
document.addEventListener('keydown',event=>{
  if(!collectionTooltipAnchor || event.key!=='Escape')return;
  event.preventDefault();
  event.stopImmediatePropagation();
  hideCollectionTooltip();
},true);
document.addEventListener('click', event => {
  const clickedActions = event.target.closest('.card-actions');
  const actionButton = event.target.closest('[data-owned],[data-favorite]');
  const guestOwned = actionButton?.hasAttribute('data-owned') && !libraryStore?.scope?.uid;
  if (collectionTooltipAnchor && !collectionTooltipAnchor.contains(event.target)) hideCollectionTooltip();
  for(const actions of $$('.card-actions.expanded')) {
    if(actions===clickedActions && actionButton && !guestOwned) $('[data-actions]',actions).focus({preventScroll:true});
    if(actions!==clickedActions || actionButton && !guestOwned) setCardActionsOpen(actions,false);
  }
  if (event.target.closest('[data-reload-catalog]')) { location.reload(); return; }
  const enlarge = event.target.closest('[data-enlarge-image]');
  if (enlarge) {
    event.preventDefault();
    const image = $('#detail-image');
    $('#image-dialog').dataset.cardGame = $('#card-dialog').dataset.cardGame;
    stopFullscreenImage();
    $('#fullscreen-image').src = image.dataset.src || image.src;
    stopFullscreenImage = trackImageLoading($('#fullscreen-image'));
    $('#fullscreen-image').alt = image.alt;
    $('#image-dialog').showModal();
    return;
  }
  const artist = event.target.closest('[data-illustrator]');
  if (artist) {
    event.preventDefault();
    const game = artist.closest('#card-dialog') ? cardsById.get(currentCardId)?.game || state.game : state.game;
    navigateHash(`#illustratore/${encodeURIComponent(artist.dataset.illustrator)}/${game}`);
    return;
  }
  const expansion = event.target.closest('a[data-open-set]');
  if (expansion) {
    const selection = window.getSelection();
    if (event.detail && selection && !selection.isCollapsed && selection.containsNode(expansion, true)) {
      event.preventDefault();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    $('#card-dialog').close();
    navigate('catalog', expansion.dataset.setGame, expansion.dataset.openSet);
    return;
  }
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.close) return document.getElementById(button.dataset.close).close();
  if (button.closest('#list-options')) $('#list-options').open=false;
  if (button.id==='mobile-cards') return navigate(mobileCardsView);
  if (button.id==='mobile-lists') return navigate(libraryStore?.scope?.uid ? mobileListsView : 'favorites');
  if (button.dataset.view === 'collection' && !libraryStore?.scope?.uid) return showCollectionTooltip(button);
  if (button.dataset.view) return navigate(button.dataset.view);
  if (button.dataset.game) {
    changeHeaderGame(state,button.dataset.game,{navigate,syncHeader:syncHeaderGame});
    $('#game-picker').open = false;
    return;
  }
  if (!catalog) return;
  if (libraryLoading && button.matches('[data-favorite],[data-new-list],#rename-list,#clear-list,#delete-list,#confirm-clear-list,#confirm-delete-list')) return;
  if (button.dataset.removeFilter) {
    const key = button.dataset.removeFilter;
    if (key === 'query') state.query = '';
    else if (key === 'art') state.art = 'all';
    else if (['sets', 'categories', 'rarities', 'traits'].includes(key)) state[key] = state[key].filter(value => value !== button.dataset.filterValue);
    syncFilters(); $('#search').value = state.query; $('#art-filter').value = state.art; renderCardResults(); return;
  }
  if(button.dataset.actions){setCardActionsOpen(clickedActions,!clickedActions.classList.contains('expanded'));return;}
  if (button.dataset.ownedGame && ownedView()) {
    if (ownedFilters.game === button.dataset.ownedGame) return;
    ownedFilters.game=button.dataset.ownedGame;
    for (const option of $$('[data-owned-game]')) {
      const active=option===button;
      option.classList.toggle('active',active);
      option.setAttribute('aria-pressed',String(active));
    }
    renderCardResults();
    return;
  }
  if(guestOwned)return showCollectionTooltip(button);
  if(button.dataset.owned && !libraryLoading && libraryStore?.scope?.uid){
    const id=button.dataset.owned;
    if(isOwnedCard(id)) {
      const previous=memberLists(id);
      saveCardMemberships(id,previous,previous.filter(key=>key!==personalCollection().id));
      return;
    }
    const dialog=$('#purchase-dialog');
    Object.assign(dialog.dataset,{card:id,product:button.dataset.product,language:button.dataset.language,owner:libraryStore.scope.uid});
    $('#owned-amount').value='';
    $('#owned-amount').dataset.validPrice='';
    $('#owned-save').disabled=true;
    dialog.showModal();
    return;
  }
  if (button.dataset.favorite) return toggleFavorite(button.dataset.favorite);
  if (button.dataset.imageLanguage) return selectPopupLanguage(button.dataset.imageLanguage);
  if (button.dataset.variant) return openCard(button.dataset.variant, 'variant', button.dataset.variantSet);
  if (button.dataset.openCard) return openCard(button.dataset.openCard);
  if (button.dataset.step) return stepCard(Number(button.dataset.step));
  if (button.id === 'reset-filters' || button.dataset.action === 'reset') return resetFilters();
  if (button.hasAttribute('data-new-list')) return openListName('create');
  if (button.id === 'rename-list' && activeList().kind!=='collection') return openListName('rename');
  if (button.id === 'clear-list' && (activeList().favorites.length || Object.keys(activeList().notes).length)) {
    pendingListAction = activeList().id;
    $('#clear-list-message').textContent = `Vuoi davvero svuotare la lista '${activeList().name}'?`;
    $('#clear-list-dialog').showModal();
    return;
  }
  if (button.id === 'confirm-clear-list') {
    collection = clearFavoriteList(collection,pendingListAction);
    $('#clear-list-dialog').close();
    refreshFavorites('Lista svuotata');
  }
  if (button.id === 'delete-list' && ordinaryLists().length > 1 && activeList().kind!=='collection') {
    pendingListAction = activeList().id;
    $('#delete-list-message').textContent = `Eliminare “${activeList().name}”? Le carte salvate nelle altre liste rimangono disponibili.`;
    $('#delete-list-dialog').showModal();
    return;
  }
  if (button.id === 'confirm-delete-list') {
    if (ordinaryLists().length > 1) {
      collection.lists = collection.lists.filter(list => list.id !== pendingListAction || list.kind==='collection');
      if (collection.defaultListId === pendingListAction) collection.defaultListId = null;
      activeListId = activeList().id;
        refreshFavorites('Lista eliminata');
    }
    $('#delete-list-dialog').close();
  }
  if (button.id === 'export-list') {
    const blob = new Blob([JSON.stringify(portableList(activeList(),catalog.cards), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = listExportFilename(activeList().name); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast('Contenuto della lista esportato');
  }
});
bindSearchInput($('#artist-card-search'), state, 'artistCardQuery', renderCardResults, {delay:160,active:()=>state.view==='illustrator'});
bindSearchInput($('#illustrator-search'), state, 'artistQuery', renderIllustrators, {delay:160,active:()=>state.view==='illustrators'});
$('#expansions-grid').addEventListener('click', event => {
  const button = event.target.closest('[data-expansion-group]');
  if (!button) return;
  const collapsed = button.getAttribute('aria-expanded') === 'true';
  const key = button.dataset.expansionGroup;
  if (collapsed) collapsedExpansionGroups.add(key); else collapsedExpansionGroups.delete(key);
  button.setAttribute('aria-expanded', String(!collapsed));
  const name = $('.expansion-group-name', button.closest('.expansion-group-title')).textContent;
  button.setAttribute('aria-label', `${collapsed ? 'Espandi' : 'Comprimi'} ${name}`);
  document.getElementById(button.getAttribute('aria-controls')).hidden = collapsed;
});
bindSearchInput($('#expansion-search'), state, 'expansionQuery', renderExpansions, {delay:160,active:()=>state.view==='expansions'});
$('#expansion-languages').addEventListener('click', event => {
  const button = event.target.closest('[data-expansion-language]');
  if (!button) return;
  state.expansionLanguage = button.dataset.expansionLanguage; renderExpansions();
});
$('#expansion-category').addEventListener('change', event => { state.expansionCategory = event.target.value; renderExpansions(); });
bindSearchInput($('#search'), state, 'query', renderCardResults, {delay:160,active:()=>state.view==='catalog'});
bindSearchInput($('#owned-search'), ownedFilters, 'query', renderCardResults, {active:ownedView});
$('#home-link').addEventListener('click', event => { event.preventDefault(); navigate('home'); });
$('.skip-link').addEventListener('click', event => { event.preventDefault(); const target = state.view === 'home' ? $('#home-page') : $('#gallery'); target.focus({preventScroll:true}); target.scrollIntoView({block:'start'}); });
for (const [id, filterKey] of [['art-filter', 'art'], ['sort', 'sort'], ['card-size', 'size']]) {
  document.getElementById(id).addEventListener('change', event => {
    if (id === 'card-size') {
      if (collectionRoute()) ownedSize = event.target.value === 'large' ? 'large' : 'medium';
      else state.size = event.target.value;
      syncCardSize();
      return;
    }
    const key = id === 'sort' ? currentSortKey() : filterKey;
    if (state[key] === event.target.value) return;
    state[key] = event.target.value;
    renderCardResults();
  });
}
document.addEventListener('change', event => {
  const input = event.target;
  if (input.dataset.filter) {
    const key = input.dataset.filter;
    if (!['sets', 'categories', 'rarities', 'traits'].includes(key)) return;
    state[key] = input.value === 'all' ? [] : input.checked ? [...new Set([...state[key], input.value])] : state[key].filter(value => value !== input.value);
    syncFilters(); renderCardResults();
    if (key !== 'sets') {
      input.closest('.multi-filter').open = false;
      $('summary', input.closest('.multi-filter')).focus({preventScroll:true});
    }
  }

});
document.addEventListener('input', event => {
  if (event.target.id !== 'card-observation') return;
  const key = event.target.form.dataset.versionKey;
  reviewDrafts.set(key, {text:event.target.value, id:crypto.randomUUID()});
});
document.addEventListener('submit', async event => {
  const form=event.target;
  if (!form.matches('.card-observation-form')) return;
  event.preventDefault();
  const text=$('textarea',form).value.trim();
  if (!text) return;
  const key=form.dataset.versionKey;
  const draft=reviewDrafts.get(key) || {text,id:crypto.randomUUID()};
  reviewDrafts.set(key,draft);
  const payload={id:draft.id,cardId:form.dataset.cardId,setId:form.dataset.productSet,productId:form.dataset.productId,language:form.dataset.language,text};
  const submit=$('button[type="submit"]',form),status=$('.observation-status',form);
  if (submit.disabled) return;
  submit.disabled=true;status.textContent='Invio…';
  try {
    const entry=globalThis.TCG_REVIEW_NOTES.createObservation(catalog,payload);
    if (!globalThis.TCG_ACCOUNT) throw new Error('Accesso non disponibile. Riprova tra poco. Il testo resta disponibile.');
    await globalThis.TCG_ACCOUNT.submitObservation(entry);
    const unchanged=reviewDrafts.get(key)?.id===draft.id;
    if (unchanged) reviewDrafts.delete(key);
    const currentForm=$('.card-observation-form');
    if (currentForm?.dataset.versionKey===key && unchanged) {
      $('textarea',currentForm).value='';
      $('.observation-status',currentForm).textContent='Osservazione inviata. Grazie!';
    } else if (form.isConnected) status.textContent='Osservazione inviata. Il testo modificato non è stato inviato.';
  } catch(error) {
    status.textContent=globalThis.TCG_REVIEW_NOTES.errorMessage(error);
  } finally {submit.disabled=false;}
});
$('#favorite-list').addEventListener('change', event => {
  activeListId = event.target.value; render();
});
$('#auto-save-list').addEventListener('change', event => {
  if (libraryLoading) return;
  collection.defaultListId = event.target.checked ? $('#default-favorite-list').value : null;
  $('.favorite-preference').classList.toggle('has-auto-save',event.target.checked);
  persist();
});
$('#default-favorite-list').addEventListener('change', event => {
  if (libraryLoading) return;
  if ($('#auto-save-list').checked) { collection.defaultListId = event.target.value; persist(); }
});
$('#owned-purchase-form').addEventListener('submit',event=>{
  event.preventDefault();
  const dialog=$('#purchase-dialog'),{card:id,product,language,owner}=dialog.dataset;
  if(libraryLoading||owner!==libraryStore?.scope?.uid)return;
  let amount;
  try { amount=parsePurchaseInput($('#owned-amount').value); } catch(error) { toast(error.message); return; }
  const previous=memberLists(id);
  dialog.close();
  saveCardMemberships(id,previous,[...previous,personalCollection().id],{product,language,amount});
});
$('#favorite-form').addEventListener('submit', event => {
  event.preventDefault();
  if (libraryLoading) return;
  const selected = $$('#favorite-list-choices input:checked').map(input => input.value);
  if (!selected.length) return;
  const previous=memberLists(pendingFavoriteId);
  $('#favorite-dialog').close();
  saveCardMemberships(pendingFavoriteId,previous,[...selected,...previous.filter(id=>id===personalCollection().id)]);
});
document.addEventListener('focusin',event=>{
  const input=event.target.closest('#owned-amount,[data-purchase-price]');
  if(input)input.dataset.validPrice=input.value;
});
document.addEventListener('input',event=>{
  const input=event.target.closest('#owned-amount,[data-purchase-price]');
  if(!input || event.isComposing)return;
  if(/^\d{0,6}(?:,\d{0,2})?$/.test(input.value)) input.dataset.validPrice=input.value;
  else input.value=input.dataset.validPrice || '';
  if(input.hasAttribute('data-purchase-price'))syncPurchaseEditor(input);
  else {
    try { parsePurchaseInput(input.value); $('#owned-save').disabled=false; }
    catch { $('#owned-save').disabled=true; }
  }
});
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
$('#gallery').addEventListener('keydown',event=>{
  if(event.key==='Enter' && event.target.matches('[data-purchase-price]'))event.preventDefault();
});
$('#gallery').addEventListener('click',event=>{
  const confirm=event.target.closest('[data-confirm-price]');
  if(!confirm || confirm.disabled || !ownedView() || libraryLoading)return;
  const input=confirm.parentElement.querySelector('[data-purchase-price]');
  const list=activeList(),id=input.dataset.purchasePrice;
  if(!Object.hasOwn(list.purchases,id))return;
  try {
    list.purchases[id]=parsePurchaseInput(input.value);
    updatePurchaseEditor(input,list.purchases[id],true);
    persist();
    renderOwnedSummary();
  } catch(error) {
    toast(error.message);
  }
});
$('#favorite-list-choices').addEventListener('change', () => {
  $('#favorite-form button[type="submit"]').disabled = !$('#favorite-list-choices input:checked');
});
$('#list-name-form').addEventListener('submit', event => {
  event.preventDefault();
  if (libraryLoading) return;
  const name = $('#list-name').value.trim();
  if (!validListName(name)) { $('#list-name-error').textContent = 'Usa da 1 a 15 lettere o numeri. Sono ammessi anche spazi e - _ . ,'; return; }
  const current = pendingListAction === 'rename' ? activeList() : null;
  if (collection.lists.some(list => list.id !== current?.id && normalize(list.name) === normalize(name))) {
    $('#list-name-error').textContent = 'Esiste già una lista con questo nome.'; return;
  }
  if (current) current.name = name;
  else {
    const id = crypto.randomUUID();
    collection.lists.unshift({ id, name, favorites: [], notes: {} });
    activeListId = id;
    if ($('#favorite-dialog').open) renderFavoriteChoices([...$$('#favorite-list-choices input:checked').map(input => input.value), id]);
  }
  $('#list-name-dialog').close();
  refreshFavorites(current ? 'Lista rinominata' : 'Lista creata');
});
$('#import-list').addEventListener('change', async event => {
  $('#list-options').open=false;
  const file = event.target.files[0]; if (!file || !catalog || libraryLoading) return;
  const accountScope = libraryStore?.scope;
  const targetId = activeList().id;
  try {
    if (file.size > 2_000_000) throw new Error('Il backup supera i 2 MB.');
    const incoming = JSON.parse(await file.text());
    if (libraryLoading || libraryStore?.scope !== accountScope) throw new Error('Account cambiato: seleziona di nuovo il file.');
    collection = importListContent(collection, targetId, incoming,catalog.cards);
    refreshFavorites(`Contenuto importato in ${collection.lists.find(list => list.id === targetId).name}`);
  } catch (error) { toast(error instanceof SyntaxError ? 'JSON non valido.' : error.message); }
  event.target.value = '';
});
$('#image-dialog').addEventListener('click', event => {
  if (mobileFilterMedia.matches) return;
  event.preventDefault();
  event.stopPropagation();
  event.currentTarget.close();
});
$$('dialog').forEach(dialog => {
  dialog.addEventListener('click', event => { if (event.target === dialog && !dialog.hasAttribute('aria-busy')) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
});
document.addEventListener('keydown', event => {
  if ($$('dialog[open]').some(dialog => dialog.id !== 'card-dialog')) return;
  if (document.activeElement.closest('.language-switch') && ['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) {
    event.preventDefault();
    const buttons = $$('[data-image-language]', document.activeElement.closest('.language-switch'));
    const index = buttons.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length-1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
    selectPopupLanguage(buttons[next].dataset.imageLanguage);
    return;
  }
  const editing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (event.key === '/' && state.view === 'catalog' && !editing && !$$('dialog[open]').length) { event.preventDefault(); $('#search').focus(); }
  if ($('#card-dialog').open && !editing && !document.activeElement.closest('.variant-list') && ['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); stepCard(event.key === 'ArrowRight' ? 1 : -1); }
  if (event.key === 'Escape') {
    if (mobileFiltersOpen) { setMobileFiltersOpen(false); $('#mobile-filter-toggle').focus({preventScroll:true}); return; }
    const openFilter = $('.multi-filter[open]');
    if (openFilter) { closeFilterPanels(); $('summary', openFilter).focus(); }
    else if ($('#list-options').open) { $('#list-options').open=false; $('#list-options summary').focus({preventScroll:true}); }
    else if ($('#site-menu').open) { $('#site-menu').open = false; $('#site-menu summary').focus({preventScroll:true}); }
    else if ($('#game-picker').open) $('#game-picker').open = false;
  }
});
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY || !catalog || libraryStore?.scope?.uid) return;
  try {
    collection = event.newValue ? validateLibrary(JSON.parse(event.newValue)) : emptyLibrary();
    if (libraryStore?.scope) libraryStore.scope.value = validateLibrary(collection);
    render();
    if ($('#favorite-dialog').open) renderFavoriteChoices();
    if ($('#card-dialog').open) openCard(currentCardId, 'refresh');
  }
  catch { toast('Impossibile leggere la selezione aggiornata.'); }
});
window.addEventListener('tcg-account-changed', event => {
  pendingAccount = event.detail;
  hideCollectionTooltip();
  if (!libraryStore || libraryStore.scope?.uid === event.detail.uid) return;
  for (const id of ['purchase-dialog','favorite-dialog','list-name-dialog','clear-list-dialog','delete-list-dialog']) if ($('#'+id).open) $('#'+id).close();
  if(!event.detail.uid && location.hash.startsWith('#collezione/'))navigate('favorites');
  libraryStore.switchAccount(event.detail.uid,() => event.detail.connect(event.detail.uid));
});
window.addEventListener('online', () => libraryStore?.retry());
globalThis.TCG_SCAN_CATALOG = {
  game:()=>state.game,
  async load(game){
    if(!await requestCatalog()) throw new Error('Catalogo non disponibile');
    await requestCards([game],undefined,false);
    return catalog.cards.filter(card=>card.game===game);
  },
  number:cardExportCode,
  open:card=>openCard(card.id,'scan',card.productVersions?.[0]?.productId || card.setId,card.imageLanguage),
};
globalThis.TCG_PURGE_LIBRARY = (...args) => {
  if(!libraryStore) throw new Error('Attendi la sincronizzazione delle liste e riprova.');
  return libraryStore.deleteAccount(...args);
};
window.addEventListener('hashchange', () => {
  if(location.hash==='#gallery')return;
  if($('#scan-dialog').open)$('#scan-dialog').close();
  readRoute();
});
function warmHomeImages() {
  if (!catalog || homeImagesStarted || document.hidden) return;
  homeImagesStarted = true;
  homeImagesTimer = setTimeout(() => {
    if (state.view !== 'home' || document.hidden) { homeImagesStarted = false; return; }
    const urls = ['pokemon','onepiece'].map(game=>(catalogData.homeImages?.[game]||[]).map(view=>imageAssetURL(view.image,assetBase,view.revision)));
    stopHomeImages = preloadHomeImages(Array.from({length:8},(_,i)=>urls.flatMap(game=>game[i] ? [game[i]] : [] )).flat());
  },150);
}
function loadCatalogFile(file) {
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.async=true;script.src=new URL(file.file,assetBase).href;
    script.onload=()=>{const cards=globalThis.TCG_CATALOG_CHUNKS?.[file.key];if(globalThis.TCG_CATALOG_CHUNKS)delete globalThis.TCG_CATALOG_CHUNKS[file.key];script.remove();resolve(cards);};
    script.onerror=()=>{script.remove();reject(new Error('Blocco catalogo non disponibile'));};
    document.head.append(script);
  });
}
function displayCard(card) {
  return {...card,setName:setLabels.get(card.game+':'+card.setId),image:imageAssetURL(card.image,assetBase,card.imageRevision),imageVersions:card.imageVersions?.map(version=>({...version,image:imageAssetURL(version.image,assetBase,card.imageRevision)}))};
}
function requestCards(games,selection,prepareWorker=true) {
  return catalogLoader.load(games,selection).then(cards=>{
    const changed = cards.length !== catalog.cards.length;
    if (changed) {
      catalog.cards=cards;cardsById=new Map(cards.map(card=>[card.id,card]));illustratorIndex=[];
    }
    if (!prepareWorker && !filterEngine) return;
    if (!changed && filterEngine?.cardCount===cards.length) return;
    filterEngine ||= createCardFilterWorker(new URL('filter-worker.js',assetBase));
    try { if (filterEngine) { filterEngine.setCards(cards,catalogData.illustratorAliases,artistExpansionNames); filterEngine.cardCount=cards.length; } }
    catch { filterEngine?.close();filterEngine=null; }
  });
}
function showCatalogError(error) {
  $('#route-loading').hidden=true;
  if (state.view !== 'home') {
    for (const id of ['expansions-page','illustrators-page','filters']) $('#'+id).hidden=true;
    $('#cards-page').hidden=false;$('#empty-state').hidden=false;
    $('#empty-state').innerHTML='<p>Impossibile caricare il catalogo.</p><button class="secondary-button" data-reload-catalog>Riprova</button>';
    delete document.documentElement.dataset.appLoading;
  }
  console.error(error);
}
function requestCatalog() {
  clearTimeout(catalogIdleTimer);
  if (catalogRequest) return catalogRequest;
  const loaded = catalogData ? Promise.resolve(catalogData) : new Promise((resolve,reject) => {
    const script = document.createElement('script'); script.src = new URL('catalog.js',assetBase).href; script.async = true;
    script.fetchPriority = state.view === 'home' ? 'low' : 'high';
    script.onload = () => { const data = globalThis.TCG_ART_ATLAS_CATALOG; delete globalThis.TCG_ART_ATLAS_CATALOG; script.remove(); data?.cards && data?.sets ? resolve(data) : reject(new Error('Catalogo non valido')); };
    script.onerror = () => { script.remove(); reject(new Error('Catalogo non disponibile')); };
    document.head.append(script);
  });
  catalogRequest = loaded.then(data => { catalogData = data; initialize(); return catalog; }).catch(error => {
    catalogRequest = null;
    showCatalogError(error);
  });
  return catalogRequest;
}
function initialize() {
  try {
    const displaySets = catalogData.sets.map(set => ({ ...set, name: formatSetName(set.name, set.game) }));
    setLabels = setDisplayLabels(displaySets);
    setIllustratorAliases(catalogData.illustratorAliases);
    expansionCategories = new Map(['pokemon','onepiece'].flatMap(game => [...expansionCategoryMap(displaySets.filter(set => set.game === game))]));
    catalog = {...catalogData,cards:catalogData.cards.map(displayCard),sets:displaySets.map(set=>({...set,image:set.image?new URL(set.image.replace(/^\//,''),assetBase).href:'',symbol:set.symbol?new URL(set.symbol,assetBase).href:''}))};
    catalogLoader=createCatalogLoader(catalogData,loadCatalogFile,displayCard);
    artistExpansionNames=new Map([...setLabels,...catalog.products.map(product=>[product.game+':'+product.id,product.name])]);
    cardsById=new Map(catalog.cards.map(card=>[card.id,card]));
    try { const saved = loadCollection(localStorage); collection = saved.collection; if (saved.needsMigration) persist(); }
    catch { toast('Preferiti non leggibili. Puoi ripristinare un backup.'); }
    globalThis.TCG_LIBRARIES.validate = validateLibrary;
    libraryStore = new globalThis.TCG_LIBRARIES.AccountLibraries({storage:localStorage,guestKey:STORAGE_KEY,empty:emptyLibrary,validate:globalThis.TCG_LIBRARIES.validate,
      onChange(value,{loading}) {
        const changed = JSON.stringify(collection) !== JSON.stringify(value) || libraryLoading !== loading;
        collection = validateLibrary(value); libraryLoading = loading;
        if (routeReady && changed) { render(); if ($('#card-dialog').open) openCard(currentCardId,'refresh'); }
      },
      onStatus(message) { $('#library-status').textContent = message; $('#library-status').hidden = !message; },
    });
    libraryStore.switchAccount(null);
    if (pendingAccount?.uid) libraryStore.switchAccount(pendingAccount.uid,() => pendingAccount.connect(pendingAccount.uid));
    readRoute();
    routeReady = true;
  } catch (error) {
    $('#cards-page').hidden = false; $('#expansions-page').hidden = true; $('#empty-state').hidden = false;
    $('#empty-state').innerHTML = '<p>Impossibile leggere il catalogo. Riapri index.html dalla cartella public di TCG Art Atlas.</p>'; console.error(error);
  } finally { if (catalog && cardGamesForView(state.view,state.game).every(game=>catalogLoader.ready(game)) && !['catalog','favorites','illustrator'].includes(state.view)) delete document.documentElement.dataset.appLoading; }
}
if (catalogData) { initialize(); catalogRequest = Promise.resolve(catalog); }
else {
  readRoute();
  if (state.view === 'home' && !navigator.connection?.saveData && !/(^|-)2g$/.test(navigator.connection?.effectiveType || '')) catalogIdleTimer = setTimeout(() => {
    if (state.view === 'home') { if (window.requestIdleCallback) window.requestIdleCallback(requestCatalog,{timeout:1500}); else requestCatalog(); }
  },1000);
}
for (const name of ['pointerover','focusin']) document.addEventListener(name,event => { if (event.target.closest('[data-home-game]')) requestCatalog(); });
}

if (typeof document !== 'undefined') {
  startApp(globalThis.TCG_ART_ATLAS_CATALOG, new URL('./', document.currentScript.src));
  delete globalThis.TCG_ART_ATLAS_CATALOG;
}
