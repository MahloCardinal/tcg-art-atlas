// Catalogo e filtri condivisi con filter-worker.js. Nessun accesso al DOM.

const normalize = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const activeSearchQuery = value => {
  const query = normalize(value || '').trimStart().replace(/\s+/g,' ');
  return query.replace(/ /g,'').length >= 2 ? query : '';
};

function searchMatcher(value) {
  const query = activeSearchQuery(value);
  if (!query) return null;
  const terms = query.split(' ');
  const prefix = terms.pop();
  const words = terms.map(term => {
    const literal = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^\\p{L}\\p{N}])${literal}(?![\\p{L}\\p{N}])`, 'u');
  });
  return text => (!prefix || text.includes(prefix)) && words.every(word => word.test(text));
}

const traitNames = { Grass: 'Erba', Fire: 'Fuoco', Water: 'Acqua', Lightning: 'Elettro', Psychic: 'Psico', Fighting: 'Lotta', Darkness: 'Buio', Metal: 'Acciaio', Dragon: 'Drago', Fairy: 'Folletto', Colorless: 'Incolore', Trainer: 'Allenatore', Stadium: 'Stadio', Energy: 'Energia', Extra: 'Extra', Unknown: 'Non indicato', Red: 'Rosso', Green: 'Verde', Blue: 'Blu', Purple: 'Viola', Black: 'Nero', Yellow: 'Giallo' };
const categoryNames = { LEADER: 'Leader', CHARACTER: 'Character', EVENT: 'Event', STAGE: 'Stage', 'DON!!': 'DON!!' };
const onepieceRarityNames = { C: 'Common', UC: 'Uncommon', R: 'Rare', SR: 'Super Rare', SEC: 'Secret Rare', 'SP CARD': 'Special Card', TR: 'Treasure Rare', L: 'Leader' };
// International rarity families. Keep regional print labels available as narrower filters.
const pokemonRarityRows = [
  ['Common','●',''],
  ['Uncommon','◆',''],
  ['Rare','★','','Trainer Rare'],
  ['Holofoil Rare','★',''],
  ['Double Rare','★★','','Triple Rare'],
  ['Ultra Rare','★★','silver','Gold Star','LEGEND','Prism Rare','Amazing Rare','Radiant Rare'],
  ['Shiny Rare','☆','gold','Shiny Ultra Rare','Shiny Super Rare'],
  ['Secret Rare','★','','Shining Rare','Rainbow Rare'],
  ['Ace Spec Rare','★','pink'],
  ['Illustration Rare','★','gold','Art Rare','Character Rare'],
  ['Special Illustration Rare','★★','gold','Special Art Rare','Character Super Rare'],
  ['Mega Attack Rare','★★','pastel'],
  ['Hyper Rare','★★★','gold'],
  ['Mega Hyper Rare','★','outlined','Mega Ultra Rare'],
  ['Promo','★',''],
  ['Fixed','■','fixed']
];
const rarityOrders = {
  pokemon: pokemonRarityRows.flatMap(([name,,, ...children])=>[name,...children]),
  onepiece: ['C', 'UC', 'R', 'SR', 'SEC', 'SP CARD', 'TR', 'L', 'Promo (P)'],
};
const pokemonRarityAliases = {Unknown:'Fixed','Super Rare':'Ultra Rare','Super Rare (SR)':'Ultra Rare','Holo Rare':'Holofoil Rare','ACE SPEC Rare':'Ace Spec Rare','Common (C)':'Common','Uncommon (U)':'Uncommon','Rare (R)':'Rare','Double Rare (RR)':'Double Rare','Ultra Rare (UR)':'Ultra Rare','Unknow':'Fixed'};
const onepieceRarityAliases = {P:'Promo (P)',PR:'Promo (P)',SP:'SP CARD'};
const canonicalRarity = (value, game) => {
  const name = (game === 'pokemon' ? pokemonRarityAliases[value] : onepieceRarityAliases[value]) || value;
  return game === 'pokemon' && typeof name === 'string' ? name.replace(/\s+\([^()]+\)$/, '') : name;
};
function cardRarities(card) {
  if(card.game==='onepiece'&&card.category==='DON!!')return [];
  const labels=(card.rarities?.length?card.rarities:[card.rarity]).filter(Boolean);
  if(!labels.length&&card.game==='pokemon')return ['Fixed'];
  return [...new Set(labels.map(value=>canonicalRarity(value,card.game)))];
}
const traitColors = {Grass:'#8bd58b',Fire:'#ff9878',Water:'#82bfff',Lightning:'#ffe05a',Psychic:'#d9a1ec',Fighting:'#e8a17b',Darkness:'#b7a9d2',Metal:'#b9cbd5',Dragon:'#d8bd74',Fairy:'#f2accf',Colorless:'#e1e3e8',Trainer:'#b9c5de',Stadium:'#9ccdb2',Energy:'#e9d497',Extra:'#c7b9e9',Unknown:'#a6adbf',Red:'#ff8585',Green:'#88d59c',Blue:'#82bfff',Purple:'#c6a2f4',Black:'#b7bdc9',Yellow:'#ffe05a'};
function orderedTraits(values, game) {
  const last = game === 'pokemon' ? ['Trainer','Stadium','Energy','Extra','Unknown'] : ['Unknown'];
  const rank = value => last.includes(value) ? last.indexOf(value) + 1 : 0;
  return [...new Set(values.filter(value => value && value !== 'DON!!'))].sort((a,b) => rank(a)-rank(b) || (traitNames[a] || a).localeCompare(traitNames[b] || b,'it'));
}
function hasCatalogFilters(filters) {
  return !!(activeSearchQuery(filters.query) || ['sets','categories','rarities','traits','stages','mechanics','attributes','counters','blocks','costs','powers'].some(key=>filters[key]?.length) || filters.imageLanguages?.length===1 || filters.art==='all' || (filters.game === 'onepiece' && hasPlayFilters(filters)));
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
  return {costs:'Ogni costo',attributes:'Ogni attributo',counters:'Ogni counter',blocks:'Ogni blocco',sets:'Ogni espansione',categories:'Ogni tipo',rarities:'Ogni rarità',traits:game === 'pokemon' ? 'Ogni tipo' : 'Ogni colore'}[key];
}
const defaultCatalogSort = () => 'recent';
const defaultCatalogFilters = game => ({query:'',facetOrder:[],sets:[],categories:[],rarities:[],traits:[],stages:[],mechanics:[],attributes:[],counters:[],blocks:[],costs:[],powers:[],art:'standard',imageLanguages:['en','ja'],sort:defaultCatalogSort(game)});
const defaultExpansionFilters = game => ({expansionQuery:'',expansionLanguage:game === 'onepiece' ? 'all' : 'en',expansionCategory:game === 'onepiece' ? 'all' : 'expansion'});

function rememberViewFilters(memory, state) {
  if (state.view === 'illustrator') { memory.set(`illustrator:${state.game}:${illustratorKey(state.illustrator)}`, {artistCardQuery:state.artistCardQuery,sort:state.sort}); return; }
  const defaults = state.view === 'catalog' ? defaultCatalogFilters(state.game) : state.view === 'expansions' ? defaultExpansionFilters(state.game) : null;
  if (defaults) memory.set(`${state.view}:${state.game}`, Object.fromEntries(Object.keys(defaults).map(key => [key, Array.isArray(state[key]) ? [...state[key]] : state[key]])));
}
function restoredViewFilters(memory, view, game, selectedSets, illustrator = '') {
  const defaults = view === 'expansions' ? defaultExpansionFilters(game) : defaultCatalogFilters(game);
  const restored = {...defaults, ...memory.get(`${view}:${game}`)};
  if (view === 'catalog' && selectedSets !== undefined) return {...defaults,sets:selectedSets,sort:defaultCatalogSort(game,selectedSets)};
  if (view === 'illustrator' || view === 'favorites') restored.art = 'all';
  if (view === 'illustrator') Object.assign(restored,{artistCardQuery:''},memory.get(`illustrator:${game}:${illustratorKey(illustrator)}`));
  return restored;
}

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
  return normalize([card.name, ...codes, ...numbers].join(' '));
}
function artistCardSearchText(card, names) {
  return normalize([card.name, ...(card.setIds || [card.setId]).map(id => names?.get(`${card.game}:${id}`) || ''),
    ...(card.productVersions || []).map(product => names?.get(`${card.game}:${product.productId || product.setId}`) || '')].join(' '));
}

const effectCache = new WeakMap();
function effectSearchText(card, language) {
  if (!language) return '';
  const baseId=card.id.split('@')[0];
  const ref = globalThis.PK_INDEX?.[baseId], game = globalThis.ATLAS_GAME;
  const pokemon = card.game === 'pokemon';
  const r = pokemon ? ref && globalThis.PK_RULES?.[ref[0]]?.[ref[1]] : game?.byCard?.[baseId] || game?.rules?.[card.code];
  const trainer=pokemon ? globalThis.ATLAS_TRAINERS : null;
  const t=trainer?.records[trainer.index[baseId]];
  if(t){
    if(!effectCache.has(t))effectCache.set(t,' '+normalize(Object.values(t).join(' ')));
    return effectCache.get(t);
  }
  if (!r) return '';
  const cached = effectCache.get(r);
  if (cached) return cached;
  const terms = [];
  if (pokemon) {
    terms.push(r.name,r.nameIt,r.nameFr);
    for (const move of [r.ancientTrait,...r.abilities||[],...r.attacks||[]]) {
      if (move) terms.push(move.type,move.name,move.nameIt,move.nameFr,move.text,move.textIt,move.textFr);
    }
    r.rules?.forEach((rule,i)=>terms.push(rule,r.rulesIt?.[i],r.rulesFr?.[i]));
  } else {
    terms.push(r.text,r.trigger,...(r.it||[]),...(r.fr||[]),r.subtypeFr,r.subtype);
  }
  const text = ' '+normalize(terms.filter(Boolean).join(' ').replace(/[{}\[\]]/g,''));
  effectCache.set(r,text);
  return text;
}
function searchableCardText(card, names, artistOnly = false, language) {
  const data = cachedCardData(card);
  if (!artistOnly || !names) return (data.text ??= cardSearchText(card))+effectSearchText(card,language);
  if (data.expansionNames !== names) {
    data.expansionNames = names;
    data.expansionText = artistCardSearchText(card,names);
  }
  return data.expansionText+effectSearchText(card,language);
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
  const versions = card.imageVersions?.length ? card.imageVersions : [{ language: card.imageLanguage, image: card.image }];
  return versions.map(version => ({ ...version, language: ({ jp: 'ja', jap: 'ja', ita: 'it', eng: 'en' }[String(version.language).toLowerCase()] || String(version.language).toLowerCase()) }));
}
const hasSelection = value => Array.isArray(value) ? value.length>0 : !!value && value!=='all';
const matchesAny = (selected, values) => !hasSelection(selected) || (Array.isArray(selected) ? selected.some(value => values.includes(value)) : values.includes(selected));

const cardFilterCache = new WeakMap(), catalogFilterCache = new WeakMap();
function cachedCardData(card) {
  let data=cardFilterCache.get(card);
  if(!data)cardFilterCache.set(card,data={});
  return data;
}
function cardFilterData(card) {
  const data=cachedCardData(card);
  if (!data.sets) {
    data.sets=(card.setIds || [card.setId]).map(set=>card.game+':'+set);
    if (card.game==='onepiece' && ['EVENT_PACK','RELEASE_EVENT'].includes(card.setId)) data.sets.push('onepiece:'+printScope(card));
    data.rarities=cardRarities(card);
    data.traits=cardTraits(card);
  }
  return data;
}
// Loading additional chunks replaces the cards array, invalidating its facet lists.
const catalogFacets = new WeakMap();
function facetsForGame(cards,game) {
  if(!catalogFacets.has(cards)) catalogFacets.set(cards,new Map());
  const byGame=catalogFacets.get(cards);
  if(byGame.has(game)) return byGame.get(game);
  const categories=new Set(), rarities=new Set(), traits=new Set(), setKeys=new Set();
  for(const card of cards){
    if(card.game!==game) continue;
    categories.add(card.category);
    const data=game==='onepiece'?cardFilterData(card):null;
    for(const rarity of data?.rarities ?? cardRarities(card)) rarities.add(rarity);
    for(const trait of data?.traits ?? cardTraits(card)) traits.add(trait);
    if(data) for(const key of data.sets) setKeys.add(key);
  }
  const facets={
    categories,setKeys,
    rarities:orderedRarities([...rarities],game),
    traits:orderedTraits([...traits],game).filter(value=>game!=='onepiece'||value!=='Unknown')
  };
  byGame.set(game,facets);
  return facets;
}
// Preserve the first appearance of each artwork in the requested sort order.
// DON!! share a code, so only group their finishes within the issuing product.
function withDonLast(cards) {
  const first=cards.findIndex(card=>card.game==='onepiece' && card.category==='DON!!');
  if (first<0) return cards;
  const playable=cards.slice(0,first), groups=new Map();
  for (let i=first;i<cards.length;i++) {
    const card=cards[i];
    if (card.game!=='onepiece' || card.category!=='DON!!') { playable.push(card); continue; }
    const product=card.productVersions?.[0]?.productId || card.productId || card.setId;
    const key=JSON.stringify([card.setId,product,cardArtworkKey(card)]);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(card);
  }
  for (const group of groups.values()) playable.push(...group);
  return playable;
}
function orderedFilterCards(cards, filters) {
  let cache = catalogFilterCache.get(cards);
  if (!cache) { cache = new Map(); catalogFilterCache.set(cards,cache); }
  const key = JSON.stringify([filters.game,filters.sort]);
  if (cache.has(key)) return cache.get(key);
  const result = cards.filter(card=>filters.game === 'all' || card.game === filters.game);
  if (numberSort(filters.sort)) result.sort((a,b)=>orderByCardNumber(a,b,filters.sort));
  if (filters.sort === 'name-desc') result.sort((a, b) => b.name.localeCompare(a.name, 'it') || a.id.localeCompare(b.id));
  if (filters.sort === 'name') result.sort((a, b) => a.name.localeCompare(b.name, 'it') || a.id.localeCompare(b.id));
  if (filters.sort === 'recent') result.sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || ''));
  if (filters.sort === 'oldest') result.sort((a, b) => (a.releaseDate || '').localeCompare(b.releaseDate || ''));
  if(filters.game==='onepiece'){
    const groups=new Map();
    for(const card of result){
      const id=JSON.stringify([card.productId||card.setId,card.code]);
      if(!groups.has(id))groups.set(id,[]);
      groups.get(id).push(card);
    }
    cache.set(key,withDonLast(Array.from(groups.values()).flat()));
  } else {
    cache.set(key,filters.game==='all' ? withDonLast(result) : result);
  }
  return cache.get(key);
}
// Stable passes leave ties in the chosen classic order. First enabled facet wins.
function orderByFacets(cards,order) {
  if(!order?.length)return cards;
  const rows=cards.map(card=>({card,data:cardFilterData(card)}));
  for(let i=order.length-1;i>=0;i--){
    const {key,values,descending}=order[i];
    const ranks=new Map(values.map((v,n)=>[v,descending?values.length-1-n:n]));
    for(const row of rows){
      const {card,data}=row;
      let fields=key==='categories'?[card.category]:data[key];
      if(key==='stages'||key==='mechanics')fields=pokemonFacets(card)[key];
      if(!fields){
        const game=globalThis.ATLAS_GAME,r=game?.byCard?.[card.id]||game?.rules?.[card.code]||{};
        fields=key==='attributes'?String(r.attribute||'').split('/').map(x=>x.trim()):
          [String(key==='blocks'?game?.prints?.[card.id]||r.block:key==='counters'?Number(r.counter)||'none':key==='powers'?r.power:r.cost).replace(/\s/g,'')];
      }
      row.rank=Math.min(values.length,...fields.map(v=>ranks.get(v)??values.length));
    }
    rows.sort((a,b)=>a.rank-b.rank);
  }
  return rows.map(row=>row.card);
}
function hasPlayFilters(filters) {
  return ['stages','mechanics','attributes','counters','blocks','costs','powers'].some(k=>filters[k]?.length) ||
    ['powerMin','powerMax'].some(k=>filters[k]!=null && filters[k]!=='');
}
function pokemonFacets(card) {
  const ref=globalThis.PK_INDEX?.[card.id.split('@')[0]];
  const rules=ref && globalThis.PK_RULES?.[ref[0]]?.[ref[1]];
  const tags=rules?.hp ? rules.subtypes || [] : [];
  const stages=tags.filter(tag=>['Baby','Basic','Stage 1','Stage 2','Restored'].includes(tag));
  const mechanics=tags.filter(tag=>!stages.includes(tag) && tag!=='MEGA' && tag!=='Mega');
  if(tags.includes('MEGA') || tags.includes('Mega')){
    if(!stages.length)stages.push('MEGA');
    mechanics.push('Mega');
    if(tags.includes('ex'))mechanics.push('Mega ex');
  }
  return {stages,mechanics};
}
function matchesPlayFilters(card,f) {
  if(card.game==='pokemon'){
    const facets=pokemonFacets(card);
    return matchesAny(f.stages,facets.stages) && matchesAny(f.mechanics,facets.mechanics);
  }
  const game=globalThis.ATLAS_GAME;
  const r=game?.byCard?.[card.id]||game?.rules[card.code];
  if(!r)return false;
  const block=game.prints?.[card.id]||r.block;
  if(f.blocks?.length&&!f.blocks.includes(String(block||'none')))return false;
  if(f.counters?.length&&!f.counters.includes(String(Number(r.counter)||'none')))return false;
  if(f.attributes?.length&&!String(r.attribute||'').split('/').some(x=>f.attributes.includes(x.trim())))return false;
  if(f.powers?.length&&!f.powers.includes(String(r.power??'').replace(/\s/g,'')))return false;
  if(f.costs?.length&&(r.type==='LEADER'||!f.costs.includes(String(r.cost??''))))return false;
  for(const key of ['power']){
    const min=f[key+'Min']??'',max=f[key+'Max']??'';
    if(min===''&&max==='')continue;
    const raw=String(r[key]??'').replace(/\s/g,'');
    if(!raw||!Number.isFinite(+raw)||(min!==''&&+raw<+min)||(max!==''&&+raw>+max))return false;
  }
  return true;
}
function filterCards(cards, filters, favorites = []) {
  // The combined EN/JP control means all languages, including regional exclusives.
  const selected=filters.imageLanguages;
  const languages=selected?.includes('en')&&selected.includes('ja')?null:selected;
  const filterPlay=filters.game==='pokemon' ? filters.stages?.length || filters.mechanics?.length : filters.game==='onepiece' && hasPlayFilters(filters);
  const matchesSearch = searchMatcher(filters.query);
  const favoriteSet = favorites instanceof Set ? favorites : new Set(favorites);
  const selectedRarities = (filters.rarities ?? filters.rarity)?.map?.(value=>canonicalRarity(value,filters.game)) || canonicalRarity(filters.rarities ?? filters.rarity,filters.game);
  const selectedSets = filters.sets ?? filters.set;
  const artist = filters.illustrator && illustratorKey(illustratorSectionName(filters.illustrator));
  const hasSet=hasSelection(selectedSets), hasRarity=hasSelection(selectedRarities);
  const hasTraits=hasSelection(filters.traits), hasCategory=hasSelection(filters.categories);
  const includeDon = hasSet || filters.onlyFavorites || filters.illustrator || [].concat(filters.categories || []).includes('DON!!');
  // Standard artwork is determined across products, before applying set filters.
  const standardCodes = new Set();
  if(filters.game!=='pokemon' && filters.art==='standard'){
    for(const card of cards){
      if(card.game!=='onepiece'||card.isAlternative)continue;
      if(hasRarity&&!matchesAny(selectedRarities,cardFilterData(card).rarities))continue;
      if(hasSet&&card.category==='DON!!'&&!matchesAny(selectedSets,cardFilterData(card).sets))continue;
      standardCodes.add(cardArtworkKey(card));
    }
  }
  return orderedFilterCards(cards,filters).filter(card => {
    if (card.game === 'onepiece' && card.category === 'DON!!' && !includeDon) return false;
    if (filters.onlyFavorites && !favoriteSet.has(card.id)) return false;
    if (hasCategory && !matchesAny(filters.categories,[card.category])) return false;
    if (artist && !artistSectionsFor(card.illustrator).some(section=>section.key===artist))return false;
    if (hasSet || hasRarity || hasTraits) {
      const data=cardFilterData(card);
      if (!matchesAny(selectedSets,data.sets) || !matchesAny(selectedRarities,data.rarities) || !matchesAny(filters.traits,data.traits)) return false;
    }
    if(languages?.length){
      const data=cachedCardData(card);
      data.imageLanguages ??= languageImages(card).map(v=>v.language).filter(lang=>!card.productVersions?.length || card.productVersions.some(p=>!p.languages || p.languages.includes(lang)));
      if(!data.imageLanguages.some(lang=>languages.includes(lang)))return false;
    }
    if (filters.art==='standard' && card.game==='onepiece') {
      if (card.artVersion ? card.artVersion!==1 : card.isAlternative && standardCodes.has(cardArtworkKey(card))) return false;
    }
    if (filterPlay&&!matchesPlayFilters(card,filters))return false;
    if (!matchesSearch) return true;
    return matchesSearch(searchableCardText(card,filters.expansionNames,filters.searchExpansions,filters.effectLanguage));
  });
}

// Shared by the worker and the main-thread fallback. Market prices are loaded separately.
function catalogResults(cards,filters,favorites) {
  const hits=filterCards(cards,filters,favorites);
  return priceSort(filters.sort) ? hits : orderByFacets(visibleCardResults(hits,filters.art),filters.facetOrder);
}

function cardArtworkKey(card) {
  const artwork = card.game === 'onepiece' && card.category === 'DON!!' ? card.artworkGroup || card.id : card.game === 'pokemon' && card.artworkGroup ? card.artworkGroup : card.code;
  return `${card.game}:${artwork}`;
}
// Expand references only after loading a chunk. A print reuses its source scans.
function catalogPrints(card, products) {
  if (!(card.productVersions?.length > 1)) return [card];
  const primary = card.productVersions.find(p=>p.setId===card.setId && p.languages.includes(card.imageLanguage)) || card.productVersions[0];
  const images = languageImages(card);
  return card.productVersions.map(product => {
    const views = images.filter(view=>product.languages.includes(view.language));
    const image = views.find(view=>view.language===card.imageLanguage) || views[0];
    const origin = products.get(card.game+':'+product.productId);
    return {...card, id:product===primary ? card.id : card.id+'@'+product.productId,
      productId:product.productId, productVersions:[product], setIds:[product.setId], setId:product.setId,
      releaseDate:origin?.releaseDate || card.releaseDate, imageVersions:views,
      image:image.image,imageLanguage:image.language,imageWidth:image.width||card.imageWidth,imageHeight:image.height||card.imageHeight,
      variantLabel:product.setId===card.setId ? card.variantLabel : ''};
  });
}
function printScope(card) {
  return card.productVersions?.[0]?.productId || card.productId || card.setId;
}
// The same verified gameplay index is shared by the worker and card details.
const effectGroups=new Map();
function popupKey(card){
  const key=cardArtworkKey(card);
  if(card.game!=='pokemon')return key;
  if(card.battleKey)return card.battleKey;
  if(!effectGroups.size && globalThis.PK_EFFECT_GROUPS){
    for(const group of PK_EFFECT_GROUPS)for(const member of group)effectGroups.set(member,group);
  }
  const member=globalThis.PK_EFFECT_OVERRIDES?.[card.id.split('@')[0]]||key;
  return effectGroups.get(member)?.[0]||member;
}
function battleGroup(card) {
  if (card.game !== 'pokemon') return;
  const key = popupKey(card);
  if (card.battleKey || card.artworkGroup || effectGroups.has(key) || key !== cardArtworkKey(card)) return key;
}
function groupCardResults(cards) {
  const groups = new Map();
  for (const card of cards) {
    const key = card.game==='pokemon'?popupKey(card):cardArtworkKey(card)+':'+printScope(card);
    const previous = groups.get(key);
    if (!previous || (card.game==='pokemon' && previous.imageLanguage!=='en' && card.imageLanguage==='en') || (card.game === 'onepiece' && previous.isAlternative && !card.isAlternative)) groups.set(key, card);
  }
  const regions = new Set();
  return [...groups.values()].filter(card=>{
    const group=card.productVersions?.[0]?.printGroup;
    if (!group?.startsWith('regional:')) return true;
    if (regions.has(group)) return false;
    regions.add(group);
    return true;
  });
}
function visibleCardResults(cards, art = 'standard') {
  if(cards.some(c=>c.artVersion)){
    const representatives=new Map();
    for(const c of cards){
      const key=c.artVersion?cardArtworkKey(c)+'|'+c.artVersion:c.id;
      const previous=representatives.get(key);
      if(!previous||previous.imageLanguage!=='en'&&c.imageLanguage==='en')representatives.set(key,c);
    }
    const pokemon=new Set(visibleCardResults(cards.filter(c=>!c.artVersion),art));
    return [...representatives.values()].filter(c=>c.artVersion||pokemon.has(c));
  }
  if (art === 'standard') return groupCardResults(cards);
  const translations = new Map(), translationKeys = new Map();
  for (const card of cards) {
    if(card.game!=='onepiece')continue;
    const confirmed = card.productVersions?.[0]?.printGroup || card.productVersions?.[0]?.translationGroup;
    if (confirmed) {
      translationKeys.set(card.id,`confirmed:${card.game}:${confirmed}`);
      continue;
    }
    if (!card.imageVersions || card.imageVersions.length < 2) continue;
    const signature = JSON.stringify([cardArtworkKey(card),printScope(card),card.imageVersions.map(image=>`${image.language}:${image.image}`).sort()]);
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
    // Group across products, keeping separate rules texts reachable in their own popup.
    const key = card.game==='pokemon' ? cardArtworkKey(card)+'|'+popupKey(card)
      : translation || JSON.stringify([card.code,printScope(card),card.image,card.printOrigin]);
    const previous = illustrations.get(key);
    const preferEnglish = previous?.imageLanguage !== 'en' && card.imageLanguage === 'en';
    const moreLanguages = previous?.imageLanguage===card.imageLanguage && (card.imageVersions?.length||1)>(previous?.imageVersions?.length||1);
    if (!previous || (translation || card.game==='pokemon') && (preferEnglish || moreLanguages)) illustrations.set(key,card);
  }
  return [...illustrations.values()];
}

// Espansioni, date e illustratori.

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
    const collections = { 'carte da eventi, campagne e prodotti speciali':'Carte da eventi e campagne e prodotti speciali', 'carte da eventi e campagne e prodotti speciali':'Carte da eventi e campagne e prodotti speciali', 'carte da prodotti speciali': 'Carte da prodotti speciali', 'carte da eventi e campagne': 'Carte da eventi e campagne', 'carte promozionali giapponesi': 'Carte Promo Giapponesi', 'carte promo giapponesi': 'Carte Promo Giapponesi', 'prodotti speciali giapponesi': 'Prodotti speciali Giapponesi' };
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
  if(set.game==='onepiece' && /^PR_OP\d+$/.test(set.id))return set.id.slice(3);
  return set.game === 'onepiece' ? /^(OP\d{2}|ST\d{2}|EB\d{2}|PRB\d{2})_(?:PRE|RELEASE)$/.exec(set.id)?.[1] : undefined;
}
function setPreviewTitle(set) {
  const prerelease = prereleaseSetCode(set);
  if (prerelease) return `(Pre-release) ${prerelease} ${set.name.replace(/^PR:\s*/i,'').replace(/\s*\([^)]*\)\s*$/, '')}`;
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

function factValue(value) {
  const text = String(value ?? '').trim();
  return !text || /^(unknown|undefined|null)$/i.test(text) ? 'N.D.' : text;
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
const onepieceExpansionCategoryNames = {expansion:'Espansioni classiche',extra:'Extra Booster',premium:'Premium Booster',deck:'Mazzi Starter',preRelease:'Pre-Release',best:'Best Selection',pcc:'Premium Card Collection',anniversary:'Anniversary Set',special:'Prodotti speciali',promo:'Promo',championship:'Championship e tornei',pack:'Pack',other:'Altri prodotti'};
function expansionCategoryMap(sets) {
  const counts = new Map();
  for (const set of sets) counts.set(set.category || 'other', (counts.get(set.category || 'other') || 0) + 1);
  return new Map(sets.map(set => [`${set.game}:${set.id}`, set.game === 'onepiece' ? (Object.keys(onepieceExpansionCategoryNames).find(key=>onepieceExpansionCategoryNames[key]===set.group) || 'other') : (counts.get(set.category || 'other') || 0) > 2 ? set.category || 'other' : 'other']));
}
// A directory shortcut selects the real products; inventories remain separate.
function expansionTiles(sets) {
  if (sets.some(set=>set.game==='onepiece' && set.id==='DOUBLE_PACKS')) return sets;
  const packs = sets.filter(set => set.game === 'onepiece' && /^DP\d+$/.test(set.id));
  if (!packs.length) return sets;
  const lead = packs[0];
  return [...sets.filter(set => !packs.includes(set)), { ...lead, id: 'DOUBLE_PACKS', name: 'Double Pack Set', group: 'Altri prodotti', groupOrder: 6, setIds: packs.map(set => set.id) }];
}
// A pack link targets one product, while its parent is the only filter option.
function catalogParentKey(key) {
  return key.replace(/^onepiece:(EVENT_PACK|RELEASE_EVENT)_.+$/, 'onepiece:$1');
}
function catalogSetSelections(game, setId, sets, aliases = {}) {
  if (game === 'onepiece' && /^STARTER_DECKS_\d{4}$/.test(setId)) return sets.filter(set => set.game === game && /^ST\d+(?:_PRE)?$/.test(set.id) && set.releaseDate?.startsWith(setId.slice(-4))).map(set => `${game}:${set.id}`);
  if (game === 'onepiece' && setId === 'DOUBLE_PACKS' && !sets.some(set=>set.game===game && set.id===setId)) return sets.filter(set => set.game === game && /^DP\d+$/.test(set.id)).map(set => `${game}:${set.id}`);
  if (game==='onepiece' && sets.some(s=>s.game===game && s.subgroups && Object.hasOwn(s.subgroups,setId))) return [game+':'+setId];
  if(sets.some(set=>set.game===game&&set.id===setId&&set.directorySet))return [game+':'+setId];
  const key = resolveAlias(`${game}:${setId}`, aliases);
  return sets.some(set => `${set.game}:${set.id}` === key) ? [key] : [];
}
function filterExpansionSets(sets, filters, categories = expansionCategoryMap(sets.filter(set => set.game === filters.game))) {
  const matchesSearch = searchMatcher(filters.query);
  return sets.filter(set => set.game === filters.game && (!matchesSearch || matchesSearch(normalize(`${set.name} ${set.id}`))) &&
    (!filters.language || filters.language === 'all' || (set.languages || [set.language]).includes(filters.language)) &&
    (!filters.category || filters.category === 'all' || categories.get(`${set.game}:${set.id}`) === filters.category));
}
let illustratorAliases = globalThis.TCG_ART_ATLAS_CATALOG?.illustratorAliases || {};
let illustratorAliasIndex = new Map(Object.entries(illustratorAliases).map(([alias, name]) => [normalize(alias), name]));
function setIllustratorAliases(aliases = {}) {
  illustratorAliases = aliases;
  artistSectionsByCredit.clear();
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
// A credit line is shared by many prints. Resolve aliases and joint credits once.
const artistSectionsByCredit = new Map();
function artistSectionsFor(creditLine) {
  if(!artistSectionsByCredit.has(creditLine)){
    const sections=illustratorCredits(creditLine).map(credit=>{
      const name=illustratorSectionName(credit);
      return {credit,name,key:illustratorKey(name)};
    });
    artistSectionsByCredit.set(creditLine,sections);
  }
  return artistSectionsByCredit.get(creditLine);
}
function indexIllustrators(cards) {
  const artists = new Map();
  for (const card of cards) {
    for (const {credit,name,key} of artistSectionsFor(card.illustrator)) {
      if (!artists.has(key)) artists.set(key, { name, searchNames:new Set([name]), games:new Map() });
      const artist=artists.get(key);
      artist.searchNames.add(credit);
      if(!artist.games.has(card.game))artist.games.set(card.game,new Set());
      artist.games.get(card.game).add(cardArtworkKey(card));
    }
  }
  for(const alias of Object.keys(illustratorAliases))artists.get(illustratorKey(alias))?.searchNames.add(alias);
  const collator=new Intl.Collator('it',{sensitivity:'base'});
  return Array.from(artists.values(),({name,searchNames,games})=>({
    name,searchNames:[...searchNames],
    games:Object.fromEntries(Array.from(games,([game,codes])=>[game,codes.size]))
  })).sort((a,b)=>collator.compare(a.name,b.name));
}
function filterIllustrators(artists, query, game = 'all') {
  const text = activeSearchQuery(query);
  const term = illustratorKey(text);
  const matchesSearch = searchMatcher(text.endsWith(' ') ? term+' ' : term);
  return artists.filter(artist => (game === 'all' || artist.games[game] > 0) && (!matchesSearch || matchesSearch(normalize((artist.searchNames || [artist.name]).join(' ')))));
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

// Caricamento dei blocchi e comunicazione con il worker.

function cardGamesForView(view, game) {
  return ['illustrators','illustrator'].includes(view)?['pokemon','onepiece']:['home','competitive','expansions','favorites'].includes(view) ? [] : [game];
}
function createCatalogLoader(metadata, loadFile, transform = card => card) {
  const files = metadata.cardFiles || [], chunks = new Map(), requests = new Map();
  const queue=[];let active=0,loadedCards;
  const pump=()=>{
    while(active<2&&queue.length){
      const {file,resolve,reject}=queue.shift();active++;
      Promise.resolve().then(()=>loadFile(file)).then(cards=>{
        if(!Array.isArray(cards)||cards.length!==file.count||cards.some(card=>card.game!==file.game))throw Error('Blocco catalogo non valido');
        chunks.set(file.key,cards.flatMap(card=>transform(card)));
        loadedCards=undefined;
      }).then(resolve,reject).finally(()=>{active--;pump();});
    }
  };
  const matches=(file,{sets=[],group,groups,keys}={})=>keys ? keys.has(file.key) : group ? !file.groups||file.groups.includes(group)||groups?.some(key=>file.groups.includes(key)) : !sets.length||!file.sets||sets.some(set=>set.startsWith(file.game+':')&&file.sets.includes(catalogParentKey(set).slice(file.game.length+1)));
  const ready = (game,selection) => !metadata.cardFiles || files.every(file=>file.game!==game||chunks.has(file.key)||!matches(file,selection));
  return {ready, async load(games,selection) {
    const needed=files.filter(file=>games.includes(file.game)&&matches(file,selection));
    const waiting=needed.map(file=>{
      if(!requests.has(file.key))requests.set(file.key,new Promise((resolve,reject)=>queue.push({file,resolve,reject})).catch(error=>{requests.delete(file.key);throw error;}));
      return requests.get(file.key);
    });
    pump();await Promise.all(waiting);
    if (!metadata.cardFiles) return metadata.cards;
    loadedCards ??= files.flatMap(file=>chunks.get(file.key)||[]);
    return loadedCards;
  }};
}
function filterCardProjection(card) {
  const result = {};
  if(card.game==='pokemon')result.battleKey=battleGroup(card);
  for (const key of ['id','game','name','code','codes','number','numbers','printedNumber','illustrator','category','rarity','rarities','types','colors','isAlternative','artworkGroup','image','imageLanguage','releaseDate','productId','setId','setIds','printOrigin','artVersion','seriesName','sourceLabel']) if (Object.hasOwn(card,key)) result[key]=card[key];
  if (card.imageVersions) result.imageVersions=card.imageVersions.map(({image,language})=>({image,language}));
  if (card.productVersions) result.productVersions=card.productVersions.map(({productId,setId,translationGroup,printGroup,languages})=>({productId,setId,translationGroup,printGroup,languages}));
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
      return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject,timer:setTimeout(fail,15000)});worker.postMessage({type:'search',id,filters:values,favorites:values.onlyFavorites ? [...favorites] : []});});
    },
    close:fail,
  };
}
