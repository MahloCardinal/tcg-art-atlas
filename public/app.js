function bindSearchInput(input, state, key, redraw, {delay = 0, active = () => true} = {}) {
  input.maxLength = 200;
  let timer;
  input.addEventListener('input', event => {
    const previous = activeSearchQuery(state[key]);
    state[key] = event.target.value.slice(0,200);
    if (activeSearchQuery(state[key]) !== previous) {
      if (timer !== undefined) clearTimeout(timer);
      const update = () => { if (active()) redraw(); };
      if (delay && activeSearchQuery(state[key])) timer = setTimeout(update,delay);
      else update();
    }
  });
}

function routeSelection(hash, currentGame = 'pokemon') {
  const [name, game, rawSet = ''] = String(hash || '').replace(/^#/, '').split('/');
  const view = !name || name === 'home' ? 'home' : ({competitivo:'competitive',illustratore:'illustrator',illustratori:'illustrators',espansioni:'expansions',preferiti:'favorites',collezione:'favorites'})[name] || 'catalog';
  const selectedGame=view === 'illustrator' ? rawSet : game;
  return {view, game:['pokemon','onepiece'].includes(selectedGame) ? selectedGame : currentGame, rawIllustrator:view === 'illustrator' ? game || '' : '', rawSet:view === 'illustrator' ? '' : rawSet};
}
const DEVICE_GAME_KEY = 'tcg-art-atlas.game';
const validGame = game => game === 'pokemon' || game === 'onepiece';
function savedDeviceGame(storage) {
  const saved = storage.getItem(DEVICE_GAME_KEY);
  if (validGame(saved)) return saved;

  // Recover the last selection on devices that saved it only as an account preference.
  let latest;
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(STORAGE_KEY+'.preferences.')) continue;
    try {
      const preference = JSON.parse(storage.getItem(key));
      if (validGame(preference?.game) && Number.isFinite(preference.savedAt) &&
          (!latest || preference.savedAt > latest.savedAt)) latest = preference;
    } catch {}
  }
  return latest?.game;
}
function changeHeaderGame(state, game, {navigate, syncHeader}) {
  if (!validGame(game)) return;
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

function startApp(catalogData, assetBase) {
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shapes = {
  order:'<path d="M4 5h11M4 10h8M4 15h5M18 5v14m-4-4 4 4 4-4"/>',
  unfold:'<path d="M6 9l6-6 6 6M6 15l6 6 6-6"/>',
  collapse:'<path d="M6 3l6 6 6-6M6 21l6-6 6 6"/>',
  cards: '<rect x="3" y="5" width="14" height="16" rx="2"/><path d="M7 2h12a2 2 0 0 1 2 2v13M6 15h8M6 18h5"/><circle cx="10" cy="10" r="2.5"/>',
  layers: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  collection: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M6 3h12M3 10h18m-11 4h4"/>',
  account: '<circle cx="12" cy="8" r="3.3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  scan: '<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4M7 12h10"/>',
  trophy: '<path d="M7 3h10v7a5 5 0 0 1-10 0zM7 5H3v2q0 5 5 5m9-7h4v2q0 5-5 5m-4 3v5m-5 1h10"/>',
  filter: '<path d="M4 8h16M4 16h16"/><circle cx="9" cy="8" r="2" fill="var(--filter-icon-fill,var(--surface))"/><circle cx="15" cy="16" r="2" fill="var(--filter-icon-fill,var(--surface))"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',
  settings: '<path d="M10.033 4.659L10.264 2.152A10 10 0 0 1 13.736 2.152L13.967 4.659A7.6 7.6 0 0 1 17.374 6.626L19.66 5.572A10 10 0 0 1 21.397 8.58L19.341 10.033A7.6 7.6 0 0 1 19.341 13.967L21.397 15.42A10 10 0 0 1 19.66 18.428L17.374 17.374A7.6 7.6 0 0 1 13.967 19.341L13.736 21.848A10 10 0 0 1 10.264 21.848L10.033 19.341A7.6 7.6 0 0 1 6.626 17.374L4.34 18.428A10 10 0 0 1 2.603 15.42L4.659 13.967A7.6 7.6 0 0 1 4.659 10.033L2.603 8.58A10 10 0 0 1 4.34 5.572L6.626 6.626A7.6 7.6 0 0 1 10.033 4.659Z"/><circle cx="12" cy="12" r="3"/>',
  locked: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  dollar: '<path d="M12 2v20M17 7c-2-3-10-3-10 1 0 5 10 3 10 8 0 4-8 4-10 1"/>',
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
$$('[data-icon]').forEach(el => {
  if (el.matches('.view-tabs [data-icon], .mobile-dock > button > [data-icon], .menu-toggle > [data-icon]')) {
    el.classList.add('nav-icon');
    el.setAttribute('aria-hidden','true');
  } else el.innerHTML = icon(el.dataset.icon);
});

let savedGame;
try { savedGame = savedDeviceGame(localStorage); } catch {}
const initialRoute = routeSelection(location.hash, savedGame);
const mobileFilterMedia = window.matchMedia('(max-width: 700px)');
const state = { game: initialRoute.game, view: initialRoute.view, illustrator: '', artistCardQuery: '', artistQuery: '', ...defaultExpansionFilters(initialRoute.game), ...defaultCatalogFilters(initialRoute.game), favoriteSort:'recent', ownedSort:'recent', size: mobileFilterMedia.matches ? 'small' : 'medium' };
function saveDeviceGame(game) {
  if (savedGame === game) return;
  try { localStorage.setItem(DEVICE_GAME_KEY,game); savedGame = game; } catch {}
}
const viewFilterMemory = new Map();
let catalog;
let catalogRequest, catalogIdleTimer;
let catalogLoader, filterEngine;
let cardsById = new Map();
let stopHomeImages = () => {}, homeImagesStarted = false, homeImagesTimer;
let routeReady = false;
let stopGalleryImages = () => {}, stopExpansionImages = () => {}, stopFullscreenImage = () => {};
let collection = emptyLibrary();
let libraryStore, libraryLoading = false;
let pendingAccount;
let activeListId = collection.lists[0].id;
let activeCollectionId = 'collection';
let pendingFavoriteId;
let pendingListAction;
let pendingListKind;
let favoriteIds = new Set();
let setLabels = new Map();
let illustratorIndex = [];
let expansionCategories = new Map();
const collapsedExpansionGroups = new Set();
let results = [];
const reviewDrafts = new Map();
let toastTimer;
let storageAvailable = true;
let visibleCount = 100;
let galleryObserver;
const backTop = $('#back-to-top');
let listChecks={};
const album=createAlbum();
function segment(group){
  const buttons=$$('button',group);
  Object.defineProperty(group,'value',{
    get:()=>group.querySelector('[aria-pressed=true]')?.dataset.choice,
    set:value=>buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.choice===value)))
  });
  group.value=buttons[0].dataset.choice;
  for(const button of buttons)button.addEventListener('click',()=>{
    if(group.value===button.dataset.choice)return;
    group.value=button.dataset.choice;
    group.dispatchEvent(new Event('change'));
  });
}
let backTopPosition = 1;

function positionBackTop(clientX) {
  const area = state.view === 'expansions' ? $('#expansions-grid') : state.view === 'illustrators' ? $('#illustrators-grid') : $('#gallery');
  const gap = parseFloat(getComputedStyle(backTop).getPropertyValue('--back-top-gap')) || 22;
  const box = area.getBoundingClientRect();
  const bounds = area.id !== 'gallery' || $('#gallery-more').hidden ? {...box, left:box.left, right:box.right, top:box.top, bottom:box.bottom + backTop.offsetHeight + gap + 10} : box;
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

const languageName = code => ({ en: 'Inglese', ja: 'Giapponese', it: 'Italiano', de: 'Tedesco', fr: 'Francese', es: 'Spagnolo', pt: 'Portoghese', ko: 'Coreano', pl: 'Polacco', nl: 'Olandese', 'zh-hant': 'Cinese tradizionale' }[code] || code.toUpperCase());
const gameName = value => value === 'pokemon' ? 'Pokémon' : 'One Piece';
const dateLabel = date => printedDateLabel(date);
const shortDateLabel = (date, year = 'numeric') => printedDateLabel(date,true,year);
async function renderCardmarketPrice(panel, references, language) {
  // The guide is product-wide. Only the outgoing offers can be filtered.
  const offersLink=href=>{
    const url=new URL(href);
    const code={en:1,ja:7,it:5,fr:2}[language];
    if(code)url.searchParams.set('language',code);
    url.searchParams.set('minCondition','2');
    return esc(url.href);
  };
  if (!panel) return;
  const token=panel.priceRequest=Symbol();
  try {
    const data=await pricesWithHistory(references[0]?.game || 'onepiece');
    if (!panel.isConnected||panel.priceRequest!==token) return;
    panel.innerHTML = references.map(reference => {
      const quote = cardmarketQuote(data, reference, reference.productId, language);
      const description = {trend:'Trend ufficiale aggregato del prodotto',low:'Prezzo minimo del prodotto (Trend non disponibile)',avg1:'Media di vendita di 1 giorno (Trend e minimo non disponibili)',avg7:'Media di vendita di 7 giorni (Trend e minimo non disponibili)',avg30:'Media di vendita di 30 giorni (Trend e minimo non disponibili)',avg:'Media di vendita generale (Trend e minimo non disponibili)'}[quote.metric] || (quote.matched ? 'Trend, minimo e medie non disponibili' : 'Cerca su CardMarket: stampa non ancora associata');
      const metric={trend:'Trend',low:'Lowest',avg1:'Avg 1',avg7:'Avg 7',avg30:'Avg 30',avg:'Avg'}[quote.metric]||'Trend';
      const plot=panel.closest?.('.market-wrap')?.querySelector('.history-plot');
      if(plot){Object.assign(plot,{guide:data,quote,cmReady:true});trendChart(plot)}
      const shown=quote.price==='N.D.'?'—':quote.price;
      const product=quote.sourceName || reference.product?.name || reference.productId;
      return `<small class="market-date">${quote.date?esc(shortDateLabel(quote.date)):'—'}</small><div class="market-line"><a class="price-reference" href="${offersLink(quote.url)}" target="_blank" rel="noopener noreferrer" aria-label="Cardmarket · ${esc(product)} · ${esc(languageName(language))} · ${esc(shown)}" title="${esc(description)} · ${esc(product)}"><span>${esc(shown)}</span> ↗</a><small>${metric}</small></div>`;
    }).join('');
  } catch {
    if(panel.priceRequest!==token)return;
    const plot=panel.closest?.('.market-wrap')?.querySelector('.history-plot');
    if(plot){plot.cmReady=true;trendChart(plot)}
    if (panel.isConnected) panel.innerHTML = references.map(reference=>{ const quote=cardmarketQuote(null,reference,reference.productId,language); return `<small class="market-date">—</small><div class="market-line"><a class="price-reference" href="${offersLink(quote.url)}" target="_blank" rel="noopener noreferrer" title="Cerca su CardMarket"><span>—</span> ↗</a><small>Trend</small></div>`; }).join('');
  }
}

function toast(message,duration=mobileFilterMedia.matches ? 3000 : 4500) {
  const messages = Array.isArray(message) ? message : [message];
  if (!messages.length) return;
  const notice=$('#toast');
  notice.replaceChildren(...messages.map(text => {
    const row=document.createElement('span');
    row.textContent=text;
    return row;
  }));
  notice.showPopover?.();
  notice.classList.remove('visible');
  void notice.offsetWidth;
  notice.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    notice.classList.remove('visible');
    notice.hidePopover?.();
  }, duration);
}
function persist() {
  try { if (libraryStore) libraryStore.save(collection); else localStorage.setItem(STORAGE_KEY, JSON.stringify(collection)); storageAvailable = true; }
  catch { storageAvailable = false; toast('Salvataggio non disponibile. Esporta un backup prima di chiudere.'); }
}
const groupedSets=new Map();
function catalogSetOptions(sets,setKeys){
  groupedSets.clear();
  if(state.game==='pokemon')return sets.map(set=>['pokemon:'+set.id,setFilterLabel(set,setLabels)]);
  const present=catalogLoader.ready('onepiece')?setKeys:null;
  const options=[];
  for(const {name,sets:items} of groupExpansionSets(sets)){
    const available=items.filter(s=>!present||present.has('onepiece:'+s.id));
    if(!available.length)continue;
    if(['Espansioni classiche','Extra Booster','Premium Booster','Mazzi Starter','Pre-Release'].includes(name)){
      for(const set of available)options.push(['onepiece:'+set.id,setFilterLabel(set,setLabels)]);
    }else{
      const key='group:'+name;
      groupedSets.set(key,available.map(s=>'onepiece:'+s.id));
      options.push([key,name]);
    }
  }
  return options;
}
function includeAlternativeOnlySet(){
  if(state.game!=='onepiece'||state.art!=='standard'||!state.sets.length||!catalogLoader.ready(state.game,{sets:state.sets}))return;
  const keys=new Set(state.sets);
  if(!catalog.cards.some(card=>card.game==='onepiece' && card.artVersion===1 &&
      cardFilterData(card).sets.some(key=>keys.has(key))))state.art='all';
}
const mainMechanics=['ex','EX','Mega','Mega ex','GX','TAG TEAM','V','VMAX','VSTAR','V-UNION','BREAK','Level-Up','LEGEND','Prime','Star','Radiant','Tera'];
const otherMechanics=['Rapid Strike','Single Strike','Fusion Strike','SP','Ultra Beast','Team Plasma','Ancient','Future','Prism Star','Eternamax','Alolan'];
function populateFilters() {
  includeAlternativeOnlySet();
  const sets = groupExpansionSets(catalog.sets.filter(set => !set.directoryParent && set.game === state.game)).flatMap(group => group.sets);
  const {rarities,traits,categories,setKeys}=facetsForGame(catalog.cards,state.game);
  $('#game-filters').hidden=state.game!=='onepiece';
  const abbreviations={Common:'C',Uncommon:'U',Rare:'R','Holofoil Rare':'RH','Double Rare':'RR','Triple Rare':'RRR','Super Rare':'SR','Ultra Rare':'UR','Secret Rare':'SCR','Amazing Rare':'A','Holo Rare V':'V','Promo (P)':'P',Promo:'P','SP CARD':'SP',Unknown:'?',LEGEND:'L','Legendary Rare':'LR','Gold Star':'GS','Shining Rare':'SH','Shiny Rare':'S','Shiny Ultra Rare':'SUR','Shiny Super Rare':'SSR','Hyper Rare':'HR','Rainbow Rare':'RB','Radiant Rare':'K','Ace Spec Rare':'ACE','Prism Rare':'PR','RGB Rare':'RGB','Black White Rare':'BWR','Futuristic Rare':'F','Art Rare':'AR','Special Art Rare':'SAR','Trainer Rare':'TR','Character Rare':'CHR','Character Super Rare':'CSR','Illustration Rare':'IR','Special Illustration Rare':'SIR','Pikachu Rare':'PIK'};
  const checkbox = (key, value, label) => `<label class="check-option"${key === 'traits' && value !== 'all' ? ` data-trait="${esc(value)}" style="--trait-color:${traitColors[value] || traitColors.Unknown}"` : ''}><input type="checkbox" data-filter="${key}" value="${esc(value)}"/><span>${esc(label)}</span></label>`;
  for (const [id, key, options] of [
    ['stages-filter','stages',[['Baby','Baby'],['Basic','Base'],['Stage 1','Stadio 1'],['Stage 2','Stadio 2'],['MEGA','Mega'],['Restored','Ricreato']]],
    ['mechanics-filter','mechanics',[...mainMechanics,...otherMechanics].map(v=>[v,v==='Level-Up'?'LV.X':v])],
    ['attributes-filter','attributes',['Strike','Slash','Ranged','Special','Wisdom'].map(x=>[x,x])],
    ['counters-filter','counters',[['none','Senza counter'],['1000','+1000'],['2000','+2000']]],
    ['powers-filter','powers',Array.from({length:13},(_,i)=>[String((i+1)*1000),(i+1)+'k'])],
    ['costs-filter','costs',Array.from({length:11},(_,n)=>[String(n),String(n)])],
    ['blocks-filter','blocks',['1','2','3','4','5','X'].map(n=>[n,n])],
    ['set-filter', 'sets', catalogSetOptions(sets,setKeys)],
    ['category-filter', 'categories', Object.entries(categoryNames).filter(([value]) => categories.has(value))],
    ['rarity-filter', 'rarities', rarities.map(value => [value, state.game === 'onepiece' && onepieceRarityNames[value] ? `${onepieceRarityNames[value]} (${value})` : value])],
    ['type-filter', 'traits', traits.map(value => [value, traitNames[value] || 'Non indicato'])],
  ]) {
    const root=document.getElementById(id);
    if(key==='sets') $('.filter-options',root).innerHTML=checkbox(key,'all',filterDefaultLabel(key,state.game))+options.map(([v,label])=>checkbox(key,v,label)).join('');
    else if(key==='rarities'&&state.game==='pokemon'){
      const available=new Set(rarities);
      const groups=pokemonRarityRows.map(([name,mark,tone,...children])=>{
        const values=[name,...children].filter(v=>available.delete(v));
        if(!values.length)return '';
        const buttons=values.map(v=>{
          const main=v===name;
          const symbol=main?mark:v==='Shiny Ultra Rare'?'☆☆':'';
          const group=main?' data-rarity-main'+(values.length>1?' data-family="'+esc(values.join('|'))+'"':''):'';
          return '<button type="button" data-facet="rarities" value="'+esc(v)+'" aria-pressed="false"'+group+' title="'+esc(v)+'" aria-label="'+esc(v)+'" data-no-i18n>'+
            (symbol?'<span class="rank-symbol '+tone+'" aria-hidden="true">'+symbol+'</span>':'')+'<span>'+esc(main?v:abbreviations[v]||v)+'</span></button>';
        });
        return buttons.join('');
      });
      // Keep local special classifications searchable without inventing an international equivalent.
      for(const v of available)groups.push('<button type="button" data-no-i18n data-rarity-main data-facet="rarities" aria-pressed="false" value="'+esc(v)+'"><span>'+esc(v)+'</span></button>');
      $('.facet-buttons',root).innerHTML=groups.join('');
    }
    else {
      const buttons=options.map(([v,label])=>{
        const short=key==='rarities'?(abbreviations[v]||(/^[A-Z]+$/.test(v)?v:v.split(' ').map(word=>word[0]).join(''))):label;
        return '<button type="button" data-facet="'+key+'" value="'+esc(v)+'" aria-pressed="false" title="'+esc(label)+'" aria-label="'+esc(label)+'"'+(key==='traits'?' style="--trait-color:'+traitColors[v]+'"':'')+(['rarities','mechanics'].includes(key)?' data-no-i18n':'')+'>'+esc(short)+'</button>';
      });
      const group=$('.facet-buttons',root);
      if(key==='mechanics'){
        const split=mainMechanics.length;
        const open=$('details',group)?.open;
        group.innerHTML=buttons.slice(0,split).join('')+'<details class="other-mechanics"'+(open?' open':'')+'><summary>Altre meccaniche</summary><div class="facet-buttons">'+buttons.slice(split).join('')+'</div></details>';
      }else group.innerHTML=buttons.join('');
    }
  }
  for(const facet of $$('#filters :is(.base-filters,#game-filters) .facet')){
    const key=$('[data-facet]',facet)?.dataset.facet;
    if(!key)continue;
    const label=$('.facet-title',facet);
    if(!$('.facet-sort',facet))label.after(markupNode('<button type="button" class="facet-sort" data-order="'+key+'">'+icon('order')+'</button>'));
  }
  $('#type-filter-label').textContent = state.game === 'pokemon' ? 'Tipo' : 'Colore';
  for(const id of ['stages','mechanics']) $('#'+id+'-filter').hidden=state.game!=='pokemon';
  $('#category-filter').hidden = state.game !== 'onepiece';
  $('#type-filter .facet-buttons').setAttribute('aria-label', state.game === 'pokemon' ? 'Tipi Pokémon' : 'Colori One Piece');
  $('#search').value = state.query;
  if(state.game==='onepiece' && state.sets.length===1 && !$$('#set-filter input').some(i=>i.value===state.sets[0])){
    const key=state.sets[0];
    const label=catalog.products.find(p=>p.game==='onepiece' && 'onepiece:'+p.id===key)?.name || setLabels.get(key) || key.split(':')[1];
    $('#search').value=label;
    $('#search').dataset.subgroup=key;
  }else delete $('#search').dataset.subgroup;
  syncFilters();
}
function listOrderKey(){
  return JSON.stringify(['atlas-order',libraryStore?.scope?.uid||'guest',activeList().id,collectionRoute()]);
}
function rememberListOrder(value){
  try{localStorage.setItem(listOrderKey(),value)}catch{}
}
function syncSortOptions() {
  const game = ['catalog','illustrator'].includes(state.view) ? state.game : 'all';
  const select = $('#sort'), key = currentSortKey();
  if(state.view==='favorites'){
    const scope=listOrderKey();
    if(select.dataset.orderScope!==scope){
      select.dataset.orderScope=scope;
      try{state[key]=localStorage.getItem(scope)||'recent'}catch{}
    }
  }
  if (select.dataset.game !== game) {
    select.innerHTML = [...catalogSortOptions(game),...(game==='all'?[['custom','Personalizzato']]:[])].map(([value,label])=>`<option value="${value}">${label}</option>`).join('');
    select.dataset.game = game;
  }
  if (![...select.options].some(option=>option.value===state[key])) state[key] = 'recent';
  select.value=state[key];
}
function currentSortKey() {
  return collectionRoute() ? 'ownedSort' : state.view === 'favorites' ? 'favoriteSort' : 'sort';
}
function syncFilters() {
  state.facetOrder=(state.facetOrder||[]).filter(rule=>state[rule.key].length>=2);
  for(const button of $$('[data-facet]')){
    const k=button.dataset.facet,value=button.getAttribute('value');
    const active=k==='imageLanguages'?(state.imageLanguages.length===2?value==='all':state.imageLanguages.includes(value)):k==='art'?state.art===value:state[k]?.includes(value);
    button.setAttribute('aria-pressed',String(active));
  }
  for(const button of $$('.facet-sort')){
    const key=button.dataset.order;
    const rule=state.facetOrder.find(r=>r.key===key);
    button.disabled=state[key].length<2;
    button.dataset.direction=rule?rule.descending?'desc':'asc':'off';
    button.setAttribute('aria-pressed',String(!!rule));
    button.setAttribute('aria-label',button.previousElementSibling.textContent+' · '+(rule?(rule.descending?'↓':'↑'):'↕'));
    if(rule)rule.values=$$('[data-facet="'+key+'"]').map(b=>b.value).filter(v=>state[key].includes(v));
  }
  {
    const key='sets',root=document.getElementById('set-filter');
    const keys=new Set(state.sets);
    for(const [key,sets] of groupedSets)if(sets.every(k=>keys.has(k))){
      sets.forEach(k=>keys.delete(k));
      keys.add(key);
    }
    const selected=[...keys];
    $$('input', root).forEach(input => { input.checked = input.value === 'all' ? !selected.length : selected.includes(input.value); });
    const count = selected.length===1 && $('#search')?.dataset.subgroup ? 0 : selected.length;
    const selectedLabel = count === 1 ? $$('input',root).find(input => input.value === selected[0])?.closest('label')?.querySelector('span')?.textContent : null;
    $('.filter-value',root).textContent=selectedLabel || (count ? count+' espansioni selezionate' : filterDefaultLabel(key,state.game));
    root.classList.toggle('has-selection', count > 0);
  }
}
const desktopFilters=window.matchMedia('(min-width:701px)');
function positionCatalogSearch(){
  const controls=$('.catalog-search-controls'),row=$('.catalog-search-row'),reset=$('#reset-filters');
  if(desktopFilters.matches) {
    $('#filters .filter-bar').append(reset);
    $('#filters .filter-bar').prepend(row);
  } else {
    row.append(reset);
    controls.prepend(row);

  }
}
desktopFilters.addEventListener('change',positionCatalogSearch);
positionCatalogSearch();
$('#account-language-row').after($('#game-picker'));

$('#account-mobile-controls').prepend($('.account-menu'));
$('#account-language-row').append($('#site-language'));
$('#site-language').open=true;
let mobileCardsView='expansions', mobileListsView='favorites';
function syncHeaderLayout() {
  const menu=$('#site-menu'), header=$('.app-header-inner');
  const mobile=mobileFilterMedia.matches;
  $('#home-link').href='#home';
  $('.mobile-dock').hidden=!mobile;
  if(mobile){
    $('.mobile-dock').append(menu);
  }
  else {
    header.append(menu);
  }
  syncMobileNavigation();
}
function syncMobileNavigation() {
  const cardView=state.view==='illustrator'?'illustrators':state.view;
  const cards=['catalog','expansions','illustrators'].includes(cardView), lists=state.view==='favorites';
  const owned=lists && location.hash.split('/')[0]==='#collezione';
  const activeView=owned?'collection':cardView;
  const selector=mobileFilterMedia.matches?'.mobile-subnav [data-view],.mobile-dock [data-view]':'.view-tabs [data-view]';
  for(const button of document.querySelectorAll(selector)){
    const active=button.dataset.view===activeView;
    button.classList.toggle('active',active);
    if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  }
  if(cards) mobileCardsView=cardView;
  if(lists) mobileListsView=owned?'collection':'favorites';
  $('#mobile-card-tabs').hidden=!mobileFilterMedia.matches || !cards;
  $('#mobile-list-tabs').hidden=!mobileFilterMedia.matches || !lists;
  for(const [id,active] of [['mobile-cards',cards],['mobile-lists',lists]]) {
    const button=document.getElementById(id);
    if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  }
}
syncHeaderGame();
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
  const {left,top,bottom,width}=anchor.getBoundingClientRect();
  const viewport=window.visualViewport;
  const below=(viewport?viewport.height+viewport.offsetTop:innerHeight)-bottom-12;
  const above=top-Math.max(0,$('.app-header').getBoundingClientRect().bottom)-12;
  panel.setAttribute('popover','manual');
  Object.assign(panel.style,{position:'fixed',left:left+'px',width:width+'px',maxWidth:width+'px',maxHeight:'260px'});
  if(!panel.matches(':popover-open'))panel.showPopover();
  const up=below<Math.min(260,panel.scrollHeight+4)&&above>below;
  const close=$('#mobile-filter-close').getBoundingClientRect();
  if(up && top-5>close.top && top-5-Math.min(260,panel.scrollHeight+4)<close.bottom){
    panel.style.width=Math.max(80,Math.min(width,close.left-left-6))+'px';
  }
  Object.assign(panel.style,{top:up?'auto':bottom+5+'px',bottom:up?innerHeight-top+5+'px':'auto',
    maxHeight:Math.max(40,Math.min(260,up?above:below))+'px'});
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
  positionChoicePanel(choice);
}
function positionChoicePanel(choice) {
  if(mobileFilterMedia.matches && choice.root.closest('#filters') && typeof choice.options.showPopover === 'function'){
    openSheetFilterPopover(choice.options,choice.trigger);
    return;
  }
  const box = choice.trigger.getBoundingClientRect();
  const below = innerHeight - box.bottom - 12;
  const above = box.top - Math.max(0, $('.app-header').getBoundingClientRect().bottom) - 12;
  const upward = below < Math.min(260,choice.options.scrollHeight+4) && above > below;
  Object.assign(choice.options.style,{top:upward ? 'auto' : 'calc(100% + 5px)',bottom:upward ? 'calc(100% + 5px)' : 'auto',maxHeight:`${Math.max(40,Math.min(260,upward ? above : below))}px`});
  if (choice.root.closest('dialog') && typeof choice.options.showPopover === 'function') {
    // Let long menus extend outside the dialog without changing its size.
    const opening = !choice.options.hasAttribute('popover');
    choice.options.setAttribute('popover','manual');
    Object.assign(choice.options.style,{
      left:box.left+'px', width:box.width+'px',
      top:upward ? 'auto' : (box.bottom+5)+'px',
      bottom:upward ? (innerHeight-box.top+5)+'px' : 'auto'
    });
    if (opening) choice.options.showPopover();
  }
}
for (const id of ['expansion-category','favorite-list','purchase-list']) {
  installChoice(document.getElementById(id),id);
}
function installChoice(select,id){
  const label = select.getAttribute('aria-label') || select.labels[0]?.querySelector('span')?.textContent || 'Opzioni';
  const root = document.createElement('div');
  root.className = 'choice-select choice-always'; root.dataset.select = id;
  root.innerHTML = `<button type="button" class="choice-trigger" aria-haspopup="listbox" aria-expanded="false" aria-controls="choice-${id}-options"></button><div id="choice-${id}-options" class="choice-options filter-options" role="listbox" aria-label="${esc(label)}" hidden></div>`;
  select.classList.add('choice-native-always'); select.after(root);
  const choice = {root,trigger:$('.choice-trigger',root),options:$('.choice-options',root),label};
  choiceSelects.set(select,choice);
  const dialog=select.closest('dialog');
  if (dialog) {
    choice.trigger.id=id+'-trigger';
    select.labels[0]?.setAttribute('for',choice.trigger.id);
    dialog.addEventListener('close',()=>closeChoicePanels());
  }
  choice.trigger.addEventListener('click', event => {
    event.preventDefault(); event.stopPropagation();
    if (root.classList.contains('is-open')) closeChoicePanels(); else openChoicePanel(choice);
  });
  root.addEventListener('keydown', event => {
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
    closeChoicePanels(); $('[data-select="'+id+'"] .choice-trigger')?.focus({preventScroll:true});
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
  if (open && document.activeElement?.closest('.display-controls .choice-select')) {
    $('#mobile-filter-toggle').focus({preventScroll:true});
  }
  mobileFiltersOpen = open;
  closeFilterPanels();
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
function dismissMobileFilters(){
  setMobileFiltersOpen(false);
  $('#mobile-filter-toggle').focus({preventScroll:true});
}
const filterSheet=$('#filters');
let filterPull;
filterSheet.addEventListener('touchstart',event=>{
  filterPull=mobileFiltersOpen && filterSheet.scrollTop<=0 && event.touches.length===1 &&
    !event.target.closest('.filter-options') ? event.touches[0] : null;
},{passive:true});
filterSheet.addEventListener('touchmove',event=>{
  if(!filterPull)return;
  const touch=event.touches[0];
  if(event.touches.length!==1 || filterSheet.scrollTop>0 || touch.clientY<filterPull.clientY-6)filterPull=null;
},{passive:true});
filterSheet.addEventListener('touchcancel',()=>{filterPull=null});
filterSheet.addEventListener('touchend',event=>{
  const start=filterPull;
  filterPull=null;
  if(!start || !mobileFiltersOpen || filterSheet.scrollTop>0)return;
  const end=event.changedTouches[0],dy=end.clientY-start.clientY;
  if(dy>52 && dy>Math.abs(end.clientX-start.clientX)*1.3)dismissMobileFilters();
},{passive:true});
$('#mobile-filter-close').addEventListener('click', event => {
  event.preventDefault(); event.stopPropagation(); dismissMobileFilters();
});
$('#mobile-filter-backdrop').addEventListener('click', () => setMobileFiltersOpen(false));
mobileFilterMedia.addEventListener('change', () => {
  setMobileFiltersOpen(false);
  if(state.view==='expansions')syncCollapseButton();
  syncCardSize();
});
function recoverGallery(){
  if(!routeReady || document.hidden || !$('#card-dialog').hidden || !['catalog','illustrator','favorites'].includes(state.view))return;
  const gallery=$('#gallery');
  if(!gallery.childElementCount && results.length && $('#empty-state').hidden && !gallery.hasAttribute('aria-busy')){
    appendCardBatch(false);
  }else if((!gallery.childElementCount && $('#empty-state').hidden) || gallery.inert || gallery.hasAttribute('aria-busy')){
    filterEngine?.close();filterEngine=null;
    renderCardResults();
  }else{
    galleryObserver?.disconnect();
    if(!$('#gallery-more').hidden)galleryObserver?.observe($('#gallery-more'));
  }
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)requestAnimationFrame(recoverGallery)});
window.addEventListener('pageshow', event => {
  if(event.persisted)requestAnimationFrame(recoverGallery);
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
  const upward = below < Math.min(260,panel.scrollHeight+4) && above > below;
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
  const search = document.activeElement;
  if (mobileFilterMedia.matches && search?.matches('input[type=search]') &&
      event.target.closest('button:not(:disabled), summary, a[href]')) search.blur();
}, true);
document.addEventListener('click', event => {
  if (!event.target.closest('.multi-filter, .choice-select')) closeFilterPanels();
  if (!event.target.closest('#list-options')) $('#list-options').open=false;
  if (!event.target.closest('.site-menu')) $('#site-menu').open = false;
});
$('#site-menu').addEventListener('toggle', () => {
  const open = $('#site-menu').open;
  $('#site-menu summary').setAttribute('aria-label', open ? 'Chiudi impostazioni account' : 'Impostazioni account');
  if (open) setMobileFiltersOpen(false);
  else syncMobileFilters();
});
bindOutsideMenuDismiss($('#site-menu'), document, event => desktopFilters.matches || !$('#logout-confirm').hidden || !!event.target.closest('.mobile-dock'));
// Durante lo scorrimento inerziale il browser può consumare il click nativo.
const dock=$('.mobile-dock');
let editingTouch;
document.addEventListener('touchstart',event=>{
  const field=document.activeElement;
  editingTouch=mobileFilterMedia.matches && event.touches.length===1 && field?.matches('input:not([type=checkbox]),textarea,[contenteditable=true]')
    ? {field,y:event.touches[0].clientY}:null;
},{passive:true});
document.addEventListener('touchmove',event=>{
  if(editingTouch && event.touches.length===1 && Math.abs(event.touches[0].clientY-editingTouch.y)>9){
    editingTouch.field.blur();
    editingTouch=null;
  }
},{passive:true});
// Keep the viewport, fixed header and dock still. Native scrolling owns the interior.
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const refreshHint=$('#pull-refresh');
let edgePull;
function releaseEdge(refresh=false){
  if(!edgePull)return;
  const {panel,offset,ready}=edgePull;
  edgePull=null;
  if(refresh && ready && scrollY<=0){
    // Leave the gap open until the browser replaces this document.
    location.reload();
    return;
  }
  refreshHint.hidden=true;
  if(!offset)return;
  panel.style.removeProperty('translate');
  if(!reducedMotion.matches)panel.animate([
    {translate:'0 '+offset+'px'},
    {translate:'0 '+(-offset*.08)+'px',offset:.65},
    {translate:'0 0'}
  ],{duration:340,easing:'cubic-bezier(.22,.7,.3,1)'});
}
document.addEventListener('touchstart',event=>{
  releaseEdge();
  if(!mobileFilterMedia.matches || event.touches.length!==1 || event.defaultPrevented ||
     window.visualViewport?.scale>1 || document.querySelector('dialog[open],#site-menu[open],.mobile-drawer-open') ||
     event.target.closest('input,textarea,select,[contenteditable],[data-move],.app-header,.mobile-dock,.choice-options,.list-options-panel'))return;
  const panel=event.target.closest('.catalog,#card-dialog,#home-page,#competitive-page') ||
    (event.target.closest('.mobile-subnav,.layout') && $('.catalog'));
  if(!panel)return;
  for(let el=event.target;el && el!==panel && el!==document.body;el=el.parentElement){
    if(el.scrollHeight>el.clientHeight+1 && /^(auto|scroll)$/.test(getComputedStyle(el).overflowY))return;
  }
  const {clientX:x,clientY:y}=event.touches[0];
  edgePull={panel,x,y,top:scrollY<=0,offset:0};
},{passive:true});
document.addEventListener('touchmove',event=>{
  const pull=edgePull;
  if(!pull)return;
  if(event.touches.length!==1 || pull.panel.hidden)return releaseEdge();
  const {clientX:x,clientY:y}=event.touches[0];
  const dx=x-pull.x,dy=y-pull.y;
  if(Math.abs(dx)>10 && Math.abs(dx)>Math.abs(dy))return releaseEdge();
  const atTop=scrollY<=0,atBottom=scrollY+innerHeight>=document.documentElement.scrollHeight-1;
  if(!atTop && !atBottom){
    pull.y=y;
    pull.top=false;
    if(pull.offset)releaseEdge();
    return;
  }
  const distance=(dy>0 && atTop) || (dy<0 && atBottom) ? dy : 0;
  pull.ready=pull.top && distance>=110;
  const offset=Math.sign(distance)*72*(1-Math.exp(-Math.abs(distance)/125));
  if(offset>0 && pull.origin==null)pull.origin=pull.panel.getBoundingClientRect().top;
  if(!reducedMotion.matches && (offset || pull.offset))pull.panel.style.translate='0 '+offset+'px';
  pull.offset=offset;
  refreshHint.hidden=!pull.top || distance<24;
  if(!refreshHint.hidden){
    refreshHint.style.top=(pull.origin+offset/2)+'px';
    refreshHint.classList.toggle('ready',pull.ready);
    refreshHint.style.setProperty('--pull',Math.min(distance/110,1));
  }
},{passive:true});
document.addEventListener('touchend',()=>releaseEdge(true),{passive:true});
document.addEventListener('touchcancel',()=>releaseEdge());

// Navigate only between adjacent tabs of the visible mobile section.
let sectionSwipe;
let sectionTransition;
document.addEventListener('touchstart',event=>{
  cancelSectionSwipe();
  if(!mobileFilterMedia.matches || event.touches.length!==1 ||
     !event.target.closest('.layout,.mobile-subnav') ||
     event.target.closest('input,textarea,select,dialog,.list-options-panel,.choice-options,.card-actions,[data-move],[contenteditable],.filter-options') ||
     document.querySelector('dialog[open],#site-menu[open],.mobile-drawer-open,#card-dialog:not([hidden])'))return;
  const tabs=document.querySelector('.mobile-subnav:not([hidden])');
  const current=tabs?.querySelector('[aria-current="page"]');
  const {clientX:x,clientY:y,identifier}=event.touches[0];
  if(!current || x<24 || x>innerWidth-24 ||
     (event.target.closest('#gallery') && state.view==='favorites' && $('#album-view').value==='book'))return;
  for(let el=event.target;el && el!==document.body;el=el.parentElement){
    if(el.scrollWidth>el.clientWidth+1 && /^(auto|scroll)$/.test(getComputedStyle(el).overflowX))return;
  }
  sectionSwipe={current,x,y,identifier};
},{passive:true});
document.addEventListener('touchmove',event=>{
  const start=sectionSwipe;
  if(!start)return;
  if(event.touches.length!==1)return cancelSectionSwipe();
  const dx=event.touches[0].clientX-start.x,dy=event.touches[0].clientY-start.y;
  if(Math.abs(dy)>18 && Math.abs(dy)>Math.abs(dx))return cancelSectionSwipe();
  if(!start.panel && (Math.abs(dx)<10 || Math.abs(dx)<1.4*Math.abs(dy)))return;
  const next=dx<0?start.current.nextElementSibling:start.current.previousElementSibling;
  if(!reducedMotion.matches){
    start.panel ||= $('.catalog');
    start.panel.style.translate=Math.max(-74,Math.min(74,dx*(next ? .38 : .12)))+'px 0';
  }
},{passive:true});
function cancelSectionSwipe(){
  const panel=sectionSwipe?.panel;
  if(panel){
    const translate=panel.style.translate;
    panel.style.removeProperty('translate');
    if(!reducedMotion.matches)panel.animate([{translate},{translate:'0 0'}],{duration:190,easing:'ease-out'});
  }
  sectionSwipe=null;
}
document.addEventListener('touchcancel',cancelSectionSwipe);
document.addEventListener('touchend',event=>{
  const start=sectionSwipe;
  if(!start || event.defaultPrevented || event.touches.length || start.current.parentElement.hidden ||
     !start.current.hasAttribute('aria-current'))return cancelSectionSwipe();
  const end=event.changedTouches[0];
  const dx=end.clientX-start.x,dy=end.clientY-start.y;
  if(end.identifier!==start.identifier || Math.abs(dx)<Math.max(42,1.65*Math.abs(dy)))return cancelSectionSwipe();
  const next=dx<0?start.current.nextElementSibling:start.current.previousElementSibling;
  if(!next)return cancelSectionSwipe();
  sectionSwipe=null;
  if(event.cancelable)event.preventDefault();
  if(!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches){
    start.panel?.style.removeProperty('translate');
    next.click();
    if(start.panel && !reducedMotion.matches)start.panel.animate([
      {translate:(dx<0?'48px':'-48px')+' 0',opacity:.65},{translate:'0 0',opacity:1}
    ],{duration:240,easing:'ease-out'});
    return;
  }
  sectionTransition?.skipTransition();
  const root=document.documentElement;
  root.dataset.slide=dx<0?'next':'previous';
  const transition=sectionTransition=document.startViewTransition(()=>{
    start.panel?.style.removeProperty('translate');
    next.click();
  });
  transition.finished.finally(()=>{
    if(sectionTransition!==transition)return;
    delete root.dataset.slide;
    sectionTransition=null;
  });
},{passive:false});
let dockTap;
dock.addEventListener('touchstart',event=>{
  dockTap=null;
  const button=event.target.closest('.mobile-dock > button, .mobile-dock > #site-menu > summary');
  if(!button || event.touches.length!==1 || !event.cancelable)return;
  event.preventDefault();
  const {clientX:x,clientY:y}=event.touches[0];
  dockTap={button,x,y};
  window.scrollTo({top:window.scrollY,behavior:'instant'});
},{passive:false});
dock.addEventListener('touchcancel',()=>{dockTap=null});
dock.addEventListener('touchend',event=>{
  const tap=dockTap;
  dockTap=null;
  if(!tap)return;
  const {clientX:x,clientY:y}=event.changedTouches[0];
  if(Math.hypot(x-tap.x,y-tap.y)<12 && tap.button.contains(document.elementFromPoint(x,y)))tap.button.click();
});
let filterPositionFrame;
function scheduleFilterPosition() {
  if (filterPositionFrame !== undefined) return;
  if (!$('.multi-filter[open], .choice-select.is-open')) return;
  filterPositionFrame = requestAnimationFrame(() => {
    filterPositionFrame = undefined;
    $$('.multi-filter[open]').forEach(positionFilterPanel);
    for (const choice of choiceSelects.values()) {
      if (choice.root.classList.contains('is-open')) positionChoicePanel(choice);
    }
  });
}
window.addEventListener('resize', () => { syncMobileFilters(); scheduleFilterPosition(); });
window.addEventListener('scroll', event => {
  if (!(event.target instanceof Element) || !event.target.closest('.filter-options')) scheduleFilterPosition();
}, true);
$('#toolbar-top').addEventListener('click',returnToTop);
window.addEventListener('resize',syncBackToTop);
const orderPairs=[
  ['Data di uscita','oldest','recent'],['Numero','index','index-desc'],
  ['Nome','name','name-desc'],['Prezzo','price','price-desc'],['Personalizzato','custom']
];
function previewGridIcon(size){
  const [count,side,pitch]={small:[4,3,5],medium:[3,4,7],large:[2,8,10]}[size];
  let tiles='';
  for(let y=0;y<count;y++)for(let x=0;x<count;x++){
    tiles+='<rect x="'+x*pitch+'" y="'+y*pitch+'" width="'+side+'" height="'+side+'"/>';
  }
  return '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="currentColor">'+tiles+'</svg>';
}
function syncDisplayControls(){
  const sort=$('#sort'),size=$('#card-size'),root=$('.catalog-tools .display-controls');
  const pairs=orderPairs.filter(([,a])=>sort.querySelector('option[value="'+a+'"]'));
  const current=pairs.find(pair=>pair.includes(sort.value));
  if(!current)return;
  const desc=current[2]===sort.value;
  const choices=[...size.options];
  const signature=JSON.stringify([pairs,choices.map(o=>o.value),sort.value,size.value,document.documentElement.lang]);
  if(root.dataset.signature!==signature){
    const bar=$('#scroll-tools');
    for(const parent of [root,bar])choiceSelects.delete($('[data-criterion]',parent));
    root.dataset.signature=signature;
    root.innerHTML='<div class="order-control"><span>Ordina per</span><div class="order-pill"><select data-criterion aria-label="Ordina per">'+
      pairs.map(([label,asc,reverse])=>'<option value="'+(desc&&reverse||asc)+'" '+(current[1]===asc?'selected':'')+'>'+label+'</option>').join('')+
      '</select><button type="button" aria-label="'+(desc?'Decrescente':'Crescente')+'" data-flip="'+(desc?current[1]:current[2]||'')+'" data-direction="'+(desc?'desc':'asc')+'" '+(!current[2]?'disabled':'')+'>'+icon('order')+'</button></div></div>'+
      '<div class="size-control"><span>Dimensione</span><div class="switch-group">'+choices.map(o=>'<button type="button" title="'+esc(o.textContent)+'" aria-label="'+esc(o.textContent)+'" data-grid="'+o.value+'" aria-pressed="'+(o.selected)+'">'+previewGridIcon(o.value)+'</button>').join('')+'</div></div>';

    $('.display-controls',bar)?.remove();
    bar.append(root.cloneNode(true));
    bar.dataset.signature=signature;
    installChoice($('[data-criterion]',root),'criterion');
    installChoice($('[data-criterion]',bar),'scroll-criterion');
    syncChoiceSelects();
  }
}
function changeDisplay(id,value){
  const field=document.getElementById(id);
  if(!value||field.value===value)return;
  field.value=value;
  field.dispatchEvent(new Event('change',{bubbles:true}));
  syncDisplayControls();
}
document.addEventListener('change',e=>{
  if(e.target.matches('[data-criterion]'))changeDisplay('sort',e.target.value);
});
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-grid],[data-flip]');
  if(button)changeDisplay(button.dataset.grid?'card-size':'sort',button.dataset.grid||button.dataset.flip);
});
let clippedPage;
function syncBackToTop() {
  const bar=$('#scroll-tools');
  const directory=state.view==='expansions'||state.view==='illustrators';
  const page=directory?$('#'+state.view+'-page'):$('#cards-page');
  const visible=desktopFilters.matches && !page.hidden && $('#card-dialog').hidden &&
    !['home','competitive'].includes(state.view) && (directory?scrollY>180:$('#toolbar-anchor').getBoundingClientRect().top<16);
  if(clippedPage && (!visible||page!==clippedPage)){
    clippedPage.style.clipPath='';
    clippedPage=null;
  }
  bar.hidden=!visible;
  if(visible){
    bar.classList.toggle('no-display',directory||!!$('.book-mode'));
    const rect=page.getBoundingClientRect();
    bar.style.left=rect.left+'px';bar.style.width=rect.width+'px';
    page.style.clipPath='inset('+Math.max(0,bar.getBoundingClientRect().bottom-rect.top)+'px -24px -24px)';
    clippedPage=page;
  }
  if(desktopFilters.matches){backTop.hidden=true;return}
  const empty = state.view === 'expansions' ? $('#expansions-empty') : state.view === 'illustrators' ? $('#illustrators-empty') : null;
  backTop.hidden = ['competitive','home'].includes(state.view) || window.scrollY < 240 || (empty ? !empty.hidden : !results.length || $('.catalog-toolbar').getBoundingClientRect().bottom > 0);
  if (!backTop.hidden) positionBackTop();
}
window.addEventListener('scroll', syncBackToTop, { passive: true });
function expansionArtwork(set) {
  if (!set.image) return `<span class="expansion-wordmark">${esc(set.name)}</span>`;
  if (set.imageFit) return `<svg class="expansion-product" viewBox="${set.imageFit.viewBox.join(' ')}" role="img" aria-label="${esc(set.name)}" focusable="false"><image data-src="${esc(set.image)}" width="${set.imageFit.width}" height="${set.imageFit.height}"/></svg>`;
  return `<img src="${esc(set.image)}" loading="lazy" alt="${esc(set.name)}" width="720" height="400" decoding="async"/>`;
}
function renderIllustrators() {
  const section = prepareSection();
  if (!illustratorIndex.length) illustratorIndex=indexIllustrators(catalog.cards);
  const artists = filterIllustrators(illustratorIndex, state.artistQuery, state.game);
  if ($('#illustrator-search').value !== state.artistQuery) $('#illustrator-search').value = state.artistQuery;
  $('#illustrators-count').textContent = `${artists.length} ${artists.length === 1 ? 'illustratore' : 'illustratori'}`;
  $('#illustrators-grid').innerHTML = artists.map(artist => `<button class="illustrator-tile" data-illustrator="${esc(artist.name)}" title="${esc(artist.name)}"><span class="illustrator-name">${esc(artist.name)}</span><span class="illustrator-pill">${Object.entries(artist.games).map(([game,n])=>`<strong>${n}</strong> ${gameName(game)}`).join(' · ')}</span></button>`).join('');
  $('#illustrators-empty').hidden = !!artists.length;
  section.restore();
}
function expansionDatesMarkup(set) {
  return releaseDateRows(set).map(row => `<span class="regional-date">${set.id==='ANNIV_4'?'<span>Prevista</span> ':''}${row.region ? `<span class="region-code">${esc(row.region)}:</span>` : ''}${row.date ? `<time datetime="${esc(row.date)}" title="${esc(dateLabel(row.date)+(set.releaseDateDayDefault?' — giorno 1 convenzionale':''))}">${shortDateLabel(row.date, '2-digit')}</time>` : '<span>N.D.</span>'}</span>`).join('');
}
for(const button of $$('[data-density]'))button.addEventListener('click',()=>{
  $('#expansions-grid').classList.toggle('compact-sets',button.dataset.density==='compact');
  for(const item of $$('[data-density]'))item.setAttribute('aria-pressed',String(item===button));
});
function renderExpansions() {
  const section = prepareSection();
  stopExpansionImages();
  const pokemon = state.game === 'pokemon';
  const sets = filterExpansionSets(catalog.sets.filter(set=>!set.directoryParent), { game: state.game, query: state.expansionQuery, language: pokemon ? state.expansionLanguage : 'all', category: pokemon ? state.expansionCategory : 'all' }, expansionCategories)
    .sort((a, b) => (a.groupOrder ?? 999) - (b.groupOrder ?? 999) || compareExpansionDates(a, b));
  $('#expansions-page').dataset.game = state.game;
  $('#expansions-title').textContent = `Espansioni ${gameName(state.game)}`;
  $('#expansion-filters').hidden = false;
  $('#expansion-languages').hidden = !pokemon;
  const categoryNames = pokemon ? expansionCategoryNames : onepieceExpansionCategoryNames;
  const categories = new Set(catalog.sets.filter(set => !set.directoryParent && set.game === state.game).map(set => expansionCategories.get(`${set.game}:${set.id}`)));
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
  const allSets = catalog.sets.filter(set => !set.directoryParent && set.game === state.game);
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
  syncCollapseButton();
  stopExpansionImages = loadVisibleImages($('#expansions-grid'));
  section.restore();
  syncBackToTop();
}
function viewHash(view, game, setId) {
  const route = view === 'competitive' ? 'competitivo' : view === 'home' ? 'home' : view === 'illustrator' ? `illustratore/${encodeURIComponent(state.illustrator)}/${game}` : `${view === 'expansions' ? 'espansioni' : view === 'illustrators' ? 'illustratori' : view === 'collection' ? 'collezione' : view === 'favorites' ? 'preferiti' : 'catalogo'}/${game}${setId ? '/' + encodeURIComponent(setId) : ''}`;
  return '#'+route;
}
function navigate(view, game = state.game, setId) {
  navigateHash(viewHash(view,game,setId));
}
function navigateHash(hash) {
  if (location.hash !== hash) window.history.pushState(null,'',hash);
  if ($('#scan-dialog').open) $('#scan-dialog').close();
  readRoute();
}
function showRouteLoading(){
  if(!catalog && document.documentElement.dataset.appLoading)return;
  render(true);
  if(!catalog){
    for(const id of ['filters','expansions-page','illustrators-page','cards-page'])$('#'+id).hidden=true;
    $('#route-loading').hidden=false;
  }
  backTop.hidden=true;
}
const storageNotice = $('#storage-notice');
let noticeClosed = false;
try { noticeClosed = localStorage.getItem('atlas.noticeClosed') === '1'; } catch {}
storageNotice.querySelector('button').addEventListener('click', () => {
  noticeClosed = true;
  storageNotice.hidden = true;
  try { localStorage.setItem('atlas.noticeClosed','1'); } catch {}
  rememberAccountPreferences();
});

window.history.scrollRestoration = 'manual';
const sectionPositions = new Map();
let displayedSection;
function saveSectionPosition() {
  if (!displayedSection) return;
  sectionPositions.set(displayedSection.key, {...displayedSection, top:window.scrollY, count:visibleCount});
  displayedSection = null;
}
function prepareSection() {
  saveSectionPosition();
  const {view,game,illustrator,artistCardQuery,artistQuery,sort} = state;
  let key = view + ':' + game;
  let filters;
  if (view === 'favorites') {
    key = location.hash.split('/')[0] + ':' + activeList().id;
    filters = [state[currentSortKey()],ownedFilters];
  } else if (view === 'illustrator') {
    key += ':' + illustrator;
    filters = [artistCardQuery,sort];
  } else if (view === 'illustrators') {
    filters = artistQuery;
  } else {
    const defaults = view === 'catalog' ? defaultCatalogFilters(game) : defaultExpansionFilters(game);
    filters = Object.keys(defaults).map(name => state[name]);
  }
  const signature = JSON.stringify(filters);
  const saved = sectionPositions.get(key);
  const refilter=desktopFilters.matches && saved && saved.signature!==signature;
  if (!refilter && saved?.signature !== signature) sectionPositions.delete(key);
  const position = sectionPositions.get(key);
  return {
    count: position?.count || 100,
    restore() {
      displayedSection = {key,signature};
      const top=position?.top || 0;
      const tooShort=refilter && top+window.innerHeight>document.documentElement.scrollHeight;
      window.scrollTo({top:tooShort?0:top,behavior:'instant'});
    }
  };
}
let cardExit;
function readRoute(afterExit=false) {
  const hash=location.hash;
  if(cardExit){
    cardExit.cancel();
    cardExit=null;
  }
  if(hash.startsWith('#carta/')){
    if(!catalog){requestCatalog();return}
    const [,game,id,product,language]=hash.split('/');
    const fallback=()=>{if(location.hash===hash){history.replaceState(null,'','#catalogo/'+state.game);readRoute()}};
    if(!['pokemon','onepiece'].includes(game)||!id)return fallback();
    let key,printing;
    try{key=decodeURIComponent(id);printing=decodeURIComponent(product||'')}catch{return fallback()}
    requestListCards([key]).then(()=>{
      if(location.hash!==hash)return;
      if(cardsById.get(key)?.game!==game)return fallback();
      return openCard(key,'restore',printing,language);
    }).then(opened=>{if(opened===false)fallback()}).catch(error=>{
      if(location.hash===hash)showCatalogError(error);
    });
    return;
  }
  openCard.request=(openCard.request||0)+1;
  const detail=$('#card-dialog');
  if(!detail.hidden){
    if(!afterExit && detail.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      const animation=cardExit=detail.animate([
        {opacity:0,transform:'translateY(22px) scale(.98)'}
      ],{duration:320,easing:'cubic-bezier(.36,0,.68,.38)',fill:'forwards'});
      animation.onfinish=()=>{if(cardExit===animation)readRoute(true)};
      return;
    }
    const origin=cardOrigin;
    detail.hidden=true;
    detail.dispatchEvent(new Event('close'));
    cardOrigin=null;
    if(origin){
      if(hash===origin.hash){
        recoverGallery();
        window.scrollTo({top:origin.top,behavior:'instant'});
        origin.trigger?.focus({preventScroll:true});
        return;
      }
    }
  }
  saveSectionPosition();
  $('#route-loading').hidden=true;
  renderCardResults.version = (renderCardResults.version || 0) + 1;
  if (routeReady) rememberViewFilters(viewFilterMemory, state);
  setMobileFiltersOpen(false);
  closeFilterPanels();
  $('#list-options').open=false;
  $('#site-menu').open = false;
  if ($('#image-dialog').open) $('#image-dialog').close();

  closePreviewActions();
  if (location.hash !== readRoute.hash) {
    readRoute.hash=location.hash;
    stopGalleryImages();
    galleryObserver?.disconnect();
    $('#gallery').replaceChildren();
    $('#empty-state').hidden=true;
    $('#gallery-more').hidden=true;
  }
  if(mobileFilterMedia.matches){
    sectionPositions.clear();
    window.scrollTo({top:0,behavior:'instant'});
  }
  const route = routeSelection(location.hash, state.game);
  state.view = route.view;
  if(state.view==='favorites'&&typeof album!=='undefined')album.readPage(hash);
  state.game = route.game;
  saveDeviceGame(state.game);
  syncHeaderGame();
  if (state.view === 'home') { delete document.documentElement.dataset.appLoading; render(); window.scrollTo({top:0}); return; }
  if (!catalog) { showRouteLoading(); requestCatalog(); return; }
  try { state.illustrator = state.view === 'illustrator' ? illustratorSectionName(decodeURIComponent(route.rawIllustrator)) : ''; } catch { state.illustrator = ''; }
  if (state.view!=='illustrator') collapsedArtists.clear();
  let setId;
  try { setId = decodeURIComponent(route.rawSet); } catch { setId = ''; }
  const selectedSets = catalogSetSelections(state.game, setId, catalog.sets, catalog.setAliases);
  if (state.view==='catalog' && setId && selectedSets.length===1) {
    const canonicalSet=selectedSets[0].slice(state.game.length+1);
    if (canonicalSet!==setId) window.history.replaceState(null,'',`#catalogo/${state.game}/${encodeURIComponent(canonicalSet)}`);
  }
  Object.assign(state, restoredViewFilters(viewFilterMemory,state.view,state.game,setId ? selectedSets : undefined,state.illustrator));
  if (state.view === 'illustrator' && window.matchMedia('(max-width:700px)').matches) state.size = 'small';
  const needed = cardGamesForView(state.view,state.game);
  const selection=state.view==='catalog'?{sets:state.sets}:undefined;
  if (needed.some(game=>!catalogLoader.ready(game,selection))) {
    showRouteLoading();
    const hash=location.hash;
    requestCards(needed,selection).then(()=>{if(location.hash===hash)readRoute();}).catch(error=>{if(location.hash===hash)showCatalogError(error);});
    return;
  }
  if (state.view === 'catalog') populateFilters();
  render();
  if (!['catalog','favorites','illustrator'].includes(state.view)) delete document.documentElement.dataset.appLoading;
}
function indexListPrints(cards) {
  const index=new Map();
  for(const card of cards){
    index.set(card.id,card);
    for(const view of card.imageVersions||[]){
      if(view.language===card.imageLanguage || view.language==='fr')continue;
      const id=card.id+'@lang-'+view.language;
      index.set(id,{...card,id,basePrintId:card.id,image:view.image,imageLanguage:view.language});
    }
  }
  return index;
}
function favoriteMarkup(card, detail = false, product=card.setId,language=card.imageLanguage) {
  if(language&&language!==card.imageLanguage){
    const key=card.id+'@lang-'+language;
    card=cardsById.get(key)||card;
  }
  const on = isFavoriteCard(card.id);
  const remove = state.view === 'favorites' && !ownedView() && on;
  const label = remove ? `Rimuovi da ${listDisplayName(activeList())}` : on ? 'Gestisci liste' : 'Aggiungi ai preferiti';
  const heart = `<button class="${detail ? 'detail-favorite icon-button' : 'favorite-button'} ${on ? 'is-favorite' : ''}" data-favorite="${esc(card.id)}" ${libraryLoading ? 'disabled' : ''} aria-label="${esc(label)}: ${esc(card.name)} — ${esc(card.code)} — ${esc(card.variantLabel)}" aria-pressed="${on}">${icon('heart')}</button>`;
  const {owned,label:purchaseLabel}=purchaseAction(card.id);
  const actions=`<span class="card-actions"><button type="button" data-actions="${esc(card.id)}" aria-label="Azioni carta" aria-expanded="false">+</button>${heart}<button type="button" data-owned="${esc(card.id)}" data-product="${esc(product)}" data-language="${esc(language)}" aria-label="${esc(purchaseLabel)}" title="${esc(purchaseLabel)}" aria-pressed="${owned}" ${libraryLoading?'disabled':''}>${icon(currencyIcon())}</button></span>`;
  return detail ? `<span class="detail-action-slot">${actions}</span>` : actions;
}
function displayedPrint(card,saved) {
  const displaySet=cardDisplaySet(card,state.sets,catalog.sets).id;
  const savedPrint=saved?.product && cardsById.get(card.id+'@'+saved.product);
  const print=savedPrint || card;
  const product=print.productVersions?.find(v=>v.productId===saved?.product)?.productId || print.productVersions?.find(v=>v.setId===displaySet || v.productId===displaySet)?.productId || displaySet;
  const images=cardProductImages(print,product);
  const selected=state.view==='catalog' && state.imageLanguages?.length===1 ? state.imageLanguages[0] : null;
  const image=images.find(image=>image.language===(saved?.language || selected || card.imageLanguage)) || images[0];
  return {product,language:image.language,image};
}
// Keep official print codes intact. For reprints, identify the actual product separately.
const printLabels = new Map();
function previewCode(card, product) {
  if (card.category === 'DON!!') return donProvenanceLabel(card,product,catalog.products);
  const label = printLabels.get(card.game+':'+product) || product;
  if (card.game === 'pokemon') return label+' · '+cardPrintCode(card);
  return card.code.startsWith(label+'-') ? card.code : card.code+' · '+label;
}
function tile(card) {
  const list = ownedView() ? activeList() : null;
  const {image,product}=displayedPrint(card,list?.prints?.[card.id]);
  const subtitle = previewCode(card,product);
  const href=['#carta',card.game,encodeURIComponent(card.id),encodeURIComponent(product||''),image.language].join('/');
  const purchase = list ? `<div class="purchase-price"><label for="price-${esc(card.id)}">Prezzo di acquisto</label><div class="purchase-price-controls"><div class="purchase-price-field"><input id="price-${esc(card.id)}" type="text" inputmode="decimal" lang="it" maxlength="9" data-purchase-price="${esc(card.id)}" aria-label="Prezzo di acquisto: ${esc(card.name)}"/><span class="purchase-currency" aria-hidden="true">€</span></div><button type="button" class="icon-button" data-confirm-price aria-label="Conferma prezzo" title="Conferma prezzo" disabled>${icon('check')}</button></div></div>` : '';
  return `<article class="card-tile" style="--tile-tint:${traitColors[cardTraits(card)[0]] || traitColors.Unknown}" data-card-game="${card.game}"><div class="card-art"><a class="art-open" href="${esc(href)}" draggable="false" data-open-card="${esc(card.id)}" aria-label="Apri ${esc(card.name)} — ${esc(card.code)} — ${esc(card.variantLabel)}"><img src="${image.image}" loading="lazy" alt="${esc(card.name)} — ${esc(card.variantLabel)}" width="${card.imageWidth}" height="${card.imageHeight}" decoding="async"/></a>${favoriteMarkup(card,false,product,image.language)}</div><div class="card-caption"><a class="card-name" href="${esc(href)}" draggable="false" data-open-card="${esc(card.id)}" title="${esc(card.name)}">${esc(card.name)}</a><p class="card-subtitle" title="${esc(subtitle)}">${esc(subtitle)}</p>${purchase}</div></article>`;
}
function syncHeaderGame(game = state.game) {
  document.documentElement.dataset.navGame = game;
  for(const link of $$('.view-tabs a[data-view]'))link.href=viewHash(link.dataset.view,game);
  $$('#game-picker [data-game]').forEach(button => {
    const active = button.dataset.game === game;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  $('#game-picker').dataset.ready = '';
  const badge=$('.mast-game');
  if(badge)badge.textContent=gameName(game);
}
function render(loading = false) {
  syncBackToTop();
  const home = state.view === 'home';
  document.documentElement.dataset.view = state.view;
  $('#home-page').hidden = !home;
  storageNotice.hidden = !home || noticeClosed;
  $('.layout').hidden = home || state.view==='competitive';
  $('#competitive-page').hidden=state.view!=='competitive';
  $('.skip-link').href = home ? '#home-page' : '#gallery';
  $('.skip-link').textContent = home ? 'Vai al contenuto' : 'Vai alle carte';
  syncMobileNavigation();
  album.syncControls();
  if (loading && !catalog) return;
  if (state.view==='competitive'){stopGalleryImages();stopExpansionImages();galleryObserver?.disconnect();backTop.hidden=true;return;}
  if (home) { stopGalleryImages(); stopExpansionImages(); galleryObserver?.disconnect(); backTop.hidden = true; syncMobileFilters(); warmHomeImages(); return; }
  clearTimeout(homeImagesTimer); stopHomeImages(); homeImagesStarted = false;
  if (!catalog || (!loading && cardGamesForView(state.view,state.game).some(game=>!catalogLoader.ready(game,state.view==='catalog'?{sets:state.sets}:undefined)))) return;
  delete document.documentElement.dataset.appLoading;
  if(loading && state.view==='catalog')populateFilters();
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
  syncMobileFilters();
  $('#illustrator-heading').hidden = !artist;
  $('#favorites-heading').hidden = state.view !== 'favorites';
  if (state.view === 'favorites') renderFavoriteLists();
  if (directory) {
    const grid=$('#illustrators-grid');
    if(loading){
      $('#illustrator-search').value=state.artistQuery;
      $('#illustrators-count').textContent='';
      $('#illustrators-empty').hidden=true;
      grid.replaceChildren();
      showResultPlaceholders(grid);
    }else{
      grid.removeAttribute('aria-busy');
      renderIllustrators();
      syncBackToTop();
    }
    return;
  }
  if (expansions) { renderExpansions(); syncBackToTop(); return; }
  syncSortOptions();
  syncCardSize();
  if(loading){
    if(artist){
      $('#illustrator-title').textContent=state.illustrator;
      $('#artist-card-search').value=state.artistCardQuery;
    }
    showResultPlaceholders($('#gallery'));
    return;
  }
  renderCardResults();
}
const searchScripts=new Map();
function loadSearchScript(file) {
  if(!searchScripts.has(file))searchScripts.set(file,new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=new URL(file+'.js',assetBase).href;
    script.onload=resolve;
    script.onerror=()=>{searchScripts.delete(file);reject(new Error(file));};
    document.head.append(script);
  }));
  return searchScripts.get(file);
}
async function prepareSearch(cards) {
  const games=new Set(cards.map(c=>c?.game));
  if(games.has('onepiece')&&!globalThis.ATLAS_GAME)await loadSearchScript('onepiece-game');
  if(!games.has('pokemon'))return;
  if(!globalThis.PK_INDEX)await loadSearchScript('pokemon-game');
  if(!globalThis.ATLAS_TRAINERS)await loadSearchScript('pokemon-trainers');
  const parts=new Set(cards.map(c=>globalThis.PK_INDEX[c?.id.split('@')[0]]?.[0]).filter(n=>n!=null&&!globalThis.PK_RULES?.[n]));
  await Promise.all([...parts].map(n=>loadSearchScript('pokemon-game-'+n)));
}
function renderCardResults() {
  const request = renderCardResults.version = (renderCardResults.version || 0) + 1;
  if(typeof catalogLoader!=='undefined'&&state.view==='catalog'&&!catalogLoader.ready(state.game,{sets:state.sets})){
    showResultPlaceholders($('#gallery'));
    requestCards([state.game],{sets:state.sets}).then(()=>{if(request===renderCardResults.version){populateFilters();renderCardResults();}}).catch(showCatalogError);return;
  }
  const section = typeof prepareSection === 'function' ? prepareSection() : null;
  const view = state.view;
  const artist = state.view === 'illustrator', favorites = state.view === 'favorites';
  galleryObserver?.disconnect();
  visibleCount = section?.count || 100;
  stopGalleryImages();
  const expansionNames = catalog.expansionNames;
  const filters = favorites ? {game:'all',art:'all',sort:collectionRoute()?state.ownedSort:state.favoriteSort,onlyFavorites:true} : artist ? {game:'all',art:'all',sort:state.sort,illustrator:state.illustrator,query:state.artistCardQuery,searchExpansions:true,expansionNames} : {...state,expansionNames};
  const effectLanguage=activeSearchQuery(favorites ? (ownedFilters.query) : filters.query) ? document.documentElement.lang.split('-')[0] : '';
  if(effectLanguage)filters.effectLanguage=effectLanguage;
  const commit = cards => {
  if (!cards || request !== renderCardResults.version || state.view !== view) return;
  results = artist ? [...cards.filter(c=>c.game==='pokemon'),...cards.filter(c=>c.game==='onepiece')] : cards;
  clearResultPlaceholders($('#gallery'));
  $('#gallery').inert = false;
  delete document.documentElement.dataset.appLoading;
  if (artist) {
    $('#illustrator-title').textContent = state.illustrator || 'Illustratore';
    if ($('#artist-card-search').value !== state.artistCardQuery) $('#artist-card-search').value = state.artistCardQuery;
  }
  appendCardBatch(false);
  $('#empty-state').hidden = !!results.length || !!(favorites && typeof album!=='undefined' && album.side);
  if (!results.length) {
    const empty=$('#empty-state');
    if(favorites && !activeList().favorites.length){
      const owned=ownedView();
      empty.innerHTML=`<p>${owned?'La collezione è vuota':'La lista è ancora vuota'}</p>
        <p class="secondary-text">Aggiungile a questa lista dal bottone <span class="action-example" role="img" aria-label="+">${icon('plus')}</span> nelle anteprime e nelle sezioni delle carte tramite il simbolo <span ${owned?'data-currency-icon':''}>${icon(owned?currencyIcon():'heart')}</span></p>
        <button class="secondary-button" data-view="catalog">Esplora il catalogo</button>`;
    }else if(favorites){
      empty.textContent=ownedView()?'Nessuna carta corrisponde ai filtri.':'Nessuna carta disponibile in questa lista';
    }else{
      empty.innerHTML=`<p>Nessuna carta trovata.</p><button class="secondary-button filter-reset" data-action="reset" ${hasCatalogFilters(state) ? '' : 'disabled'}>${icon('reset')}<span>Azzera filtri</span></button>`;
    }
  }
  section?.restore();
  if(view==='catalog') $('#reset-filters').disabled = !hasCatalogFilters(state);
  syncBackToTop();
  };
  const drawResults = cards => {
    if (!priceSort(filters.sort) || !cards.length) return commit(cards);
    if (request !== renderCardResults.version || state.view !== view) return;
    showResultPlaceholders($('#gallery'));
    const savedPrints = ownedView() ? activeList().prints : null;
    const guides = [...new Set(cards.map(card=>card.game))].map(async game=>[game,await loadCardmarketPrices(game).catch(()=>null)]);
    const gameplay=filters.facetOrder?.length && hasPlayFilters(filters) ? prepareSearch(cards).catch(console.warn) : null;
    Promise.all([Promise.all(guides),gameplay]).then(([entries])=>{
      if (request !== renderCardResults.version || state.view !== view) return;
      const byGame = new Map(entries);
      const sorted=sortByMarketPrice(cards,filters.sort,card=>{
        const {product,language} = displayedPrint(card,savedPrints?.[card.id]);
        const price = priceEntry(byGame.get(card.game),card.id,product,language,card);
        const metric = marketPriceMetric(price);
        return metric ? price[metric] : null;
      });
      const grouped=favorites?sorted:visibleCardResults(sorted,filters.art);
      commit(orderByFacets(view==='catalog' && filters.game==='onepiece'?withDonLast(grouped):grouped,filters.facetOrder));
    });
  };
  if (favorites) {
    const owned=collectionRoute();
    if (libraryLoading) { $('#gallery').replaceChildren(); showResultPlaceholders($('#gallery')); $('#empty-state').hidden=true; return; }
    const list=activeList();
    const draw=async()=>{
      if(owned)for(const id of [...list.favorites]){
        const lang=list.prints?.[id]?.language;
        const key=id+'@lang-'+lang;
        if(!lang||!cardsById.has(key)||list.favorites.includes(key))continue;
        list.favorites[list.favorites.indexOf(id)]=key;
        for(const page of Object.values(list.binder?.slots||{}))for(const pos of Object.keys(page))if(page[pos]===id)page[pos]=key;
        for(const map of [list.prints,list.purchases,list.notes])if(map&&Object.hasOwn(map,id)){map[key]=map[id];delete map[id]}
        syncLibraryIndexes();
      }
      {
        if(typeof album!=='undefined' && album.side){
          const visible=applyListChecks(list.favorites);
          const cards=Object.values(album.slots()).filter(id=>visible.has(id)).map(id=>cardsById.get(id)).filter(Boolean);
          commit(cards);return;
        }
        if(effectLanguage){
          await prepareSearch(list.favorites.map(id=>cardsById.get(id))).catch(console.warn);
          if(request!==renderCardResults.version)return;
        }
        const candidates=filterOwnedCards(list.favorites,cardsById,{...ownedFilters,expansionNames,effectLanguage});
        const visible=applyListChecks(candidates.map(card=>card.id));
        const cards=candidates.filter(card=>visible.has(card.id));
        drawResults(filters.sort==='custom'?cards:orderedFilterCards(cards,{game:'all',sort:filters.sort}));
      }
    };
    const missing=list.favorites.filter(id=>!cardsById.has(id)&&!unavailableListCards.has(id));
    if (!missing.length) draw();
    else {
      $('#gallery').replaceChildren();
      showResultPlaceholders($('#gallery'));
      $('#empty-state').hidden=true;
      requestListCards(missing).then(() => {
        if (request!==renderCardResults.version || state.view!==view) return;
        draw();
        $('#export-list').disabled=false;
        renderOwnedSummary();
      }).catch(error=>{if(request===renderCardResults.version)showCatalogError(error);});
    }
    return;
  }
  const fallback = async () => {
    if(effectLanguage||hasPlayFilters(filters)){
      const cards=filters.game==='all'?catalog.cards:catalog.cards.filter(c=>c.game===filters.game);
      await prepareSearch(cards).catch(console.warn);
    }
    if(request===renderCardResults.version && state.view===view)drawResults(catalogResults(catalog.cards,filters));
  };
  if (typeof filterEngine !== 'undefined' && filterEngine) {
    showResultPlaceholders($('#gallery'));$('#gallery').inert=true;
    const engine=filterEngine;
    engine.search(filters).then(ids=>{
      if(request!==renderCardResults.version||state.view!==view)return;
      if(!ids)return fallback();
      const cards=ids.map(id=>cardsById.get(id));
      if(cards.includes(undefined))return fallback();
      drawResults(cards);
    },()=>{
      if(filterEngine===engine){engine.close();filterEngine=null}
      if(request===renderCardResults.version&&state.view===view)return fallback();
    });
  } else fallback();
}
const collapsedArtists=new Set();
$('#gallery').addEventListener('click',event=>{
  const btn=event.target.closest('[data-artist-game]');
  if(!btn)return;
  const key=btn.dataset.artistGame;
  if(collapsedArtists.has(key))collapsedArtists.delete(key);else collapsedArtists.add(key);
  appendCardBatch(false);
  $('#gallery [data-artist-game="'+key+'"]')?.focus({preventScroll:true});
});
function showResultPlaceholders(grid){
  grid.setAttribute('aria-busy','true');
  // Keep the existing results in place during a filter change.
  if(grid.firstChild)return;
  const count=grid.closest('.book')?1:12;
  grid.innerHTML='<div class="loading-tile" aria-hidden="true"></div>'.repeat(count);
}
function clearResultPlaceholders(grid){
  grid.removeAttribute('aria-busy');
  if(grid.firstElementChild?.classList.contains('loading-tile'))grid.replaceChildren();
}
function appendCardBatch(extend = true) {
  if (extend) visibleCount = Math.min(results.length,visibleCount + 100);
  const list = state.view === 'favorites' && ownedView() ? activeList() : null;
  const book=typeof album!=='undefined' && state.view==='favorites' && album.side;
  const grouped=state.view==='illustrator' && results.length && results[0].game!==results.at(-1).game;
  const sections=grouped?['pokemon','onepiece'].map(game=>{
    const closed=collapsedArtists.has(game);
    return {game,closed,cards:closed?[]:results.filter(c=>c.game===game)};
  }):null;
  const batch=book ? [] : sections?sections.flatMap(s=>s.cards.slice(0,visibleCount)):results.slice(0,visibleCount);
  const items = batch.map(card=>{
    const {image,product}=displayedPrint(card,list?.prints?.[card.id]);
    return {key:`${card.id}:${product}:${image.image}:${list?'collection':''}`,card};
  });
  stopGalleryImages();
  if(book)album.renderPages();
  else {
    const gallery=$('#gallery');
    if(gallery.firstElementChild?.classList.contains('album-sheet'))gallery.replaceChildren();
    if(grouped){
      let last=0;
      for(const {game,closed,cards} of sections){
        items.splice(last,0,{key:'group-'+game+closed,game,closed});
        last+=1+Math.min(cards.length,visibleCount);
      }
    }
    reconcileChildren(gallery,items,item=>markupNode(item.game?
      '<h3 class="expansion-group-title artist-group"><button class="expansion-group-toggle" data-artist-game="'+item.game+'" aria-expanded="'+!item.closed+'">'+icon('up')+'<span class="expansion-group-name">'+gameName(item.game)+'</span></button></h3>':
      tile(item.card)));
  }
  syncFavoriteButtons($('#gallery'));
  if(list)for(const input of $('#gallery').querySelectorAll('[data-purchase-price]'))showPurchase(input,list.purchases[input.dataset.purchasePrice]??1);
  for(const image of [...$('#gallery').querySelectorAll('img')].slice(0,12)){image.loading='eager';image.fetchPriority='high';}
  syncCardSize();
  stopGalleryImages = loadVisibleImages($('#gallery'));
  if(typeof album!=='undefined')album.decorate();
  const more = !book && (sections?sections.some(s=>s.cards.length>visibleCount):visibleCount<results.length);
  $('#gallery-more').hidden = !more;
  $('#gallery-more').disabled = false;
  galleryObserver?.disconnect();
  if (more && globalThis.IntersectionObserver) {
    const observer = new IntersectionObserver(entries=>{
      if (galleryObserver !== observer || !entries.some(entry=>entry.isIntersecting) || $('#cards-page').hidden || !$('#card-dialog').hidden) return;
      observer.disconnect();
      appendCardBatch();
    },{rootMargin:'500px'});
    galleryObserver = observer;
    observer.observe($('#gallery-more'));
  }
  syncBackToTop();
}
$('#gallery-more').addEventListener('click',()=>appendCardBatch());

function resetFilters() {
  if (!hasCatalogFilters(state)) return;
  Object.assign(state, defaultCatalogFilters(state.game));
  delete $('#search').dataset.subgroup;
  syncFilters(); $('#sort').value = state.sort;syncDisplayControls(); $('#search').value = state.query; renderCardResults();
}
function collectionRoute(){return state.view==='favorites' && location.hash.split('/')[0]==='#collezione';}
const ownedView=collectionRoute;
const ownedFilters={query:''};
function createAlbum(){
  const grid=$('#gallery'),frame=$('#album-frame'),pager=$('#album-pager');
  const view=$('#album-view'),size=$('#album-size'),color=$('#album-color'),density=$('#album-density');
  for(const control of [view,size,density])segment(control);
  const marker=document.createElement('div');
  marker.id='insertion-line';marker.hidden=true;document.body.append(marker);
  const picker=$('#pocket-picker'),search=$('#pocket-search'),choices=$('#pocket-options');
  let current=0,key='',selected=null,drag=null,suppress=false,editing,pendingPage;
  const book=()=>state.view==='favorites' && view.value==='book';
  function settings(){
    const list=activeList();
    const binder=list.binder ||= {size:3,compact:false,color:'#49394c',slots:{2:{},3:{}}};
    binder.pages ||= {2:1,3:1};
    return binder;
  }
  function slots(){const config=settings();return config.slots[config.size]}
  function readPage(hash){
    const match=/^#(?:preferiti|collezione)\/(?:pokemon|onepiece)\/quaderno\/([^/]+)\/([23])\/([1-9]\d{0,5})$/.exec(hash);
    pendingPage=match;
    view.value=match?'book':'grid';
    key='';listChecks={};
  }
  function restorePage(){
    if(!pendingPage||libraryLoading)return;
    const [,id,format,page]=pendingPage;
    pendingPage=null;
    const list=visibleLists().find(l=>encodeURIComponent(l.id)===id);
    if(!list){view.value='grid';return}
    selectList(list.id);settings().size=Number(format);
    reset();current=Number(page)-1;
  }
  function address(){
    if(!/^#(preferiti|collezione)(\/|$)/.test(location.hash))return;
    const root=location.hash.split('/')[0]+'/'+state.game;
    const next=book()?root+'/quaderno/'+encodeURIComponent(activeList().id)+'/'+settings().size+'/'+(current+1):root;
    if(location.hash!==next)history.replaceState(history.state,'',next);
  }
  function reset(){
    const next=listOrderKey()+'|'+view.value+'|'+(book()?settings().size:0);
    if(next!==key){key=next;current=0;selected=null;picker.close()}
  }
  function renderPages(){
    reset();
    const config=settings(),count=config.size**2,positions=slots();
    const total=config.pages[config.size];
    current=Math.max(0,Math.min(total-1,current));
    const spread=Math.ceil(current/2);
    current=Math.max(0,spread*2-1);
    const pages=(spread?[current,current+1]:[0]).filter(n=>n<total);
    address();
    const fragment=document.createDocumentFragment();
    if(!spread){
      const cover=document.createElement('div');
      cover.className='album-sheet inside-cover';
      cover.setAttribute('aria-hidden','true');
      fragment.append(cover);
    }
    for(const n of pages){
      const page=document.createElement('section');page.className='album-sheet';page.dataset.page=n;
      for(let i=0;i<count;i++){
        const pos=n*count+i,card=cardsById.get(positions[pos]);
        const pocket=document.createElement('div');pocket.className='pocket';pocket.dataset.pos=pos;
        if(positions[pos] && (!card || !listChecks.visible.has(positions[pos]))){
          pocket.classList.add('filtered');
          pocket.setAttribute('role','img');
          pocket.setAttribute('aria-label','Posto occupato da una carta filtrata');
          pocket.innerHTML=icon('locked');
        }else if(card){
          const entry=markupNode(tile(card));
          const remove=document.createElement('button');
          remove.type='button';remove.className='unpin';remove.textContent='×';
          remove.title='Rimuovi dal quaderno';remove.setAttribute('aria-label',remove.title);
          $('.card-art',entry).append(remove);
          pocket.append(entry);
        }else{
          const add=document.createElement('button');
          add.type='button';add.className='album-pocket';add.textContent='+';
          add.setAttribute('aria-label','Scegli una carta');pocket.append(add);
        }
        page.append(pocket);
      }
      fragment.append(page);
    }
    grid.replaceChildren(fragment);
    pager.style.setProperty('--across',config.size);
    frame.style.setProperty('--across',config.size);
    frame.style.setProperty('--paper',config.color);
    frame.classList.add('spread');
    frame.classList.toggle('priced',ownedView());
    syncDensity(config);
    color.value=config.color;size.value=String(config.size);
    const output=$('output',pager);
    output.textContent=pages.map(n=>n+1).join('-')+' / '+total;
    $('[data-turn="-1"]',pager).disabled=!spread;
    $('[data-turn="1"]',pager).disabled=pages.at(-1)>=total-1;
    const full=emptyBinderPages(config)>=10||(total+1)*count>1000000;
    $$('.page-actions',pager).forEach((group,side)=>{
      const page=spread*2+side-1;
      group.hidden=page<0;
      group.dataset.page=page;
      $('[data-page-action=delete]',group).disabled=page<0||page>=total||(total===1&&!Object.keys(positions).length);
      $('[data-page-action=add]',group).disabled=page<0||full;
    });
  }
  function syncControls(){
    const lists=state.view==='favorites',open=book();

    view.hidden=!lists;$('#list-query').hidden=!lists||open;$('#album-tools').hidden=!open;
    frame.classList.toggle('book',open);pager.hidden=!open;
    $('.catalog-search-controls').classList.toggle('list-mode',lists);
    $('.catalog-search-controls').classList.toggle('book-mode',open);
  }
  function decorate(){
    syncControls();
    if(state.view!=='favorites')return;
    reset();
    for(const entry of $$('.card-tile',grid)){
      const id=$('[data-open-card]',entry).dataset.openCard;
      let handle=$('.move-card',entry);
      if(!handle){
        handle=document.createElement('button');handle.type='button';handle.className='move-card';
        handle.textContent='⠿';handle.title='Sposta carta';handle.setAttribute('aria-label','Sposta carta');
        $('.card-art',entry).append(handle);
      }
      handle.dataset.move=id;
      handle.setAttribute('aria-pressed',String(selected===id));
    }
  }
  function saveBook(){
    const list=activeList();
    if(emptyBinderPages(settings())>10)list.binder=cleanBinder(list.binder,list.favorites).binder;
    selected=null;persist();renderCardResults();
  }
  function move(from,target,after=false){
    if(libraryLoading||!target)return;
    if(book()){
      const map=slots(),src=Object.keys(map).find(pos=>map[pos]===from),dest=target.closest('.pocket')?.dataset.pos;
      if(src==null||dest==null||src===dest)return;
      if(!listChecks.visible.has(from) || (map[dest] && !listChecks.visible.has(map[dest])))return;
      if(map[dest])map[src]=map[dest];else delete map[src];
      map[dest]=from;saveBook();return;
    }
    const to=$('[data-open-card]',target)?.dataset.openCard;
    const list=activeList(),order=results.map(c=>c.id);
    const a=order.indexOf(from),b=order.indexOf(to);
    if(a<0||b<0||a===b)return;
    const at=b+(after?1:0)-(a<b?1:0);
    if(at===a)return;
    order.splice(at,0,order.splice(a,1)[0]);
    const visible=new Set(order);
    let i=0;
    list.favorites=list.favorites.map(id=>visible.has(id)?order[i++]:id);
    state[currentSortKey()]='custom';rememberListOrder('custom');
    selected=null;syncSortOptions();persist();
    const y=scrollY;
    renderCardResults();
    if(!ownedFilters.query && at>=visibleCount){visibleCount=Math.ceil((at+1)/100)*100;appendCardBatch(false)}
    window.scrollTo({top:y,behavior:'instant'});
  }
  view.addEventListener('change',()=>{selected=null;current=0;address();renderCardResults()});
  size.addEventListener('change',()=>{settings().size=Number(size.value);current=0;saveBook()});
  color.addEventListener('input',()=>frame.style.setProperty('--paper',color.value));
  color.addEventListener('change',()=>{settings().color=color.value;persist()});
  function syncDensity(config){
    const compact=mobileFilterMedia.matches||config.compact;
    frame.classList.toggle('compact',compact);
    density.value=compact?'compact':'full';
  }
  mobileFilterMedia.addEventListener('change',()=>{if(book())syncDensity(settings())});
  density.addEventListener('change',()=>{settings().compact=density.value==='compact';saveBook()});
  // The outgoing and incoming sides rotate around the same spine.
  function flip(turn,old,rect,under){
    const incoming=turn>0?grid.firstElementChild:grid.lastElementChild;
    const box=grid.getBoundingClientRect();
    const duration=460;
    const timing={duration,easing:'cubic-bezier(.36,.02,.28,1)'};
    const side=turn>0?'left':'right';
    incoming.style.transformOrigin=turn>0?'right center':'left center';
    const target=incoming.getBoundingClientRect();
    // Keep the previous facing page in place until the leaf covers it.
    if(under&&under!==old){
      under.inert=true;
      under.setAttribute('aria-hidden','true');
      under.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
      under.classList.add('turning');
      Object.assign(under.style,{left:(target.left-box.left)+'px',top:(target.top-box.top)+'px',width:target.width+'px',height:target.height+'px',zIndex:'0'});
      incoming.style.zIndex='1';
      grid.append(under);
    }
    const offset=turn>0?rect.left-target.right:rect.right-target.left;
    old.inert=true;
    old.setAttribute('aria-hidden','true');
    old.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
    old.classList.add('turning');
    Object.assign(old.style,{left:(rect.left-box.left)+'px',top:(rect.top-box.top)+'px',width:rect.width+'px',height:rect.height+'px',transformOrigin:side+' center'});
    grid.append(old);
    const outgoing=old.animate([
      {transform:'perspective(1400px) rotateY(0deg)'},
      {transform:'perspective(1400px) translateX('+(-offset/2)+'px) rotateY('+(-90*turn)+'deg)',filter:'brightness(.62)',offset:.5},
      {transform:'perspective(1400px) translateX('+(-offset)+'px) rotateY('+(-180*turn)+'deg)'}
    ],timing);
    outgoing.onfinish=outgoing.oncancel=()=>{
      old.remove();
      if(under!==old)under?.remove();
    };
    incoming.animate([
      {transform:'perspective(1400px) translateX('+offset+'px) rotateY('+(180*turn)+'deg)'},
      {transform:'perspective(1400px) translateX('+(offset/2)+'px) rotateY('+(90*turn)+'deg)',filter:'brightness(.68)',offset:.5},
      {transform:'perspective(1400px) rotateY(0deg)'}
    ],timing);
  }
  const deletePageDialog=$('#delete-page-dialog');
  function pageCards(config,page){
    const count=config.size**2,positions=config.slots[config.size];
    return Array.from({length:count},(_,i)=>positions[page*count+i]);
  }
  function changePage(page,add){
    const config=settings();
    const cards=pageCards(config,page);
    if(!add && cards.some(Boolean)){
      const scope=listOrderKey(),size=config.size;
      deletePageDialog.returnValue='';
      deletePageDialog.addEventListener('close',()=>{
        if(deletePageDialog.returnValue!=='delete'||libraryLoading||!book()||scope!==listOrderKey())return;
        const latest=settings();
        if(latest.size!==size||pageCards(latest,page).some((id,i)=>id!==cards[i]))return;
        if(editBinderPage(latest,page,false))saveBook();
      },{once:true});
      deletePageDialog.showModal();
    }else if(editBinderPage(config,page,add))saveBook();
  }
  // Some touch browsers omit click when the target has just appeared after a turn.
  let pagerTap;
  pager.addEventListener('touchstart',event=>{
    const button=event.target.closest('button');
    const touch=event.touches[0];
    pagerTap=event.touches.length===1 && button && !button.disabled
      ? {button,x:touch.clientX,y:touch.clientY,id:touch.identifier,page:button.parentElement.dataset.page}:null;
  },{passive:true});
  pager.addEventListener('touchcancel',()=>{pagerTap=null});
  pager.addEventListener('touchend',event=>{
    const tap=pagerTap,touch=event.changedTouches[0];
    pagerTap=null;
    if(!tap || !event.cancelable || event.touches.length || touch.identifier!==tap.id ||
       Math.hypot(touch.clientX-tap.x,touch.clientY-tap.y)>10 ||
       tap.button.parentElement.dataset.page!==tap.page || !tap.button.contains(document.elementFromPoint(touch.clientX,touch.clientY)))return;
    event.preventDefault();
    tap.button.click();
  },{passive:false});
  pager.addEventListener('click',event=>{
    event.stopPropagation();
    const button=event.target.closest('button');
    if(!button||button.disabled||!book()||libraryLoading)return;
    if(button.dataset.pageAction){
      const page=Number(button.closest('.page-actions').dataset.page);
      changePage(page,button.dataset.pageAction==='add');
      return;
    }
    const turn=Number(button.dataset.turn);
    grid.querySelectorAll('.turning').forEach(node=>node.remove());
    const under=turn>0?grid.firstElementChild:grid.lastElementChild;
    const old=turn>0?grid.lastElementChild:grid.firstElementChild;
    const rect=old.getBoundingClientRect();
    if(turn)current=Math.max(0,2*(Math.ceil(current/2)+turn)-1);
    else return;
    appendCardBatch(false);
    if(turn&&!matchMedia('(prefers-reduced-motion: reduce)').matches)flip(turn,old,rect,under);
  });
  function populate(){
    const used=new Set(Object.values(slots())),list=activeList();
    const cards=filterOwnedCards(list.favorites,cardsById,{query:search.value}).filter(card=>listChecks.visible.has(card.id)&&!used.has(card.id));
    $('#pocket-empty').hidden=!!cards.length;
    choices.innerHTML=cards.map(card=>{
      const {image,product}=displayedPrint(card,list.prints?.[card.id]);
      return '<button type="button" data-place="'+esc(card.id)+'"><img loading="lazy" src="'+esc(image.image)+'" alt=""><strong>'+esc(card.name)+'</strong><small>'+esc(previewCode(card,product))+'</small></button>';
    }).join('');
    choices.scrollTop=0;
  }
  search.addEventListener('input',populate);
  $('[data-picker-close]').addEventListener('click',()=>picker.close());
  choices.addEventListener('click',event=>{
    const id=event.target.closest('[data-place]')?.dataset.place;
    if(!id||libraryLoading||!book()||!listChecks.visible.has(id)||editing.key!==key||!activeList().favorites.includes(id)||Object.values(slots()).includes(id)||slots()[editing.pos])return;
    slots()[editing.pos]=id;picker.close();saveBook();
  });
  // Horizontal gestures start on the paper or a card, never on a drag handle.
  let swipe;
  grid.addEventListener('pointerdown',event=>{
    swipe=null;
    if(event.pointerType!=='touch'||!event.isPrimary||!book()||drag||
      event.target.closest('[data-move],.card-actions,.unpin,.purchase-price,input,select'))return;
    swipe={id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  grid.addEventListener('pointercancel',()=>{swipe=null});
  grid.addEventListener('pointerup',event=>{
    const start=swipe;swipe=null;
    if(!start||start.id!==event.pointerId||drag||!book())return;
    const dx=event.clientX-start.x,dy=event.clientY-start.y;
    if(Math.abs(dx)<42||Math.abs(dx)<Math.abs(dy)*1.6)return;
    const stopTap=e=>{
      if(e.pointerId===start.id && grid.contains(e.target)){e.preventDefault();e.stopImmediatePropagation()}
    };
    // A new contact is a real tap, even if the device reuses its pointer ID.
    const clear=()=>{
      document.removeEventListener('click',stopTap,true);
      document.removeEventListener('pointerdown',clear,true);
    };
    document.addEventListener('click',stopTap,true);
    document.addEventListener('pointerdown',clear,true);
    setTimeout(clear,350);
    const arrow=pager.querySelector(dx<0?'[data-turn="1"]':'[data-turn="-1"]');
    if(!arrow.disabled)arrow.click();
  });
  grid.addEventListener('pointerdown',event=>{
    const handle=event.target.closest('[data-move]');
    if(!handle||event.button!==0||!event.isPrimary)return;
    handle.setPointerCapture(event.pointerId);
    drag={handle,id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  grid.addEventListener('pointermove',event=>{
    if(!drag||drag.id!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.tile && Math.hypot(dx,dy)<6)return;
    drag.tile=drag.handle.closest('.card-tile');
    drag.tile.classList.add('lifting');
    drag.tile.style.transform='translate('+dx+'px,'+dy+'px)';
    marker.hidden=true;
    drag.target?.classList.remove('landing','insert-before','insert-after');
    drag.target=document.elementFromPoint(event.clientX,event.clientY)?.closest(book()?'#gallery .pocket':'#gallery .card-tile');
    if(!drag.target&&!book()&&document.elementFromPoint(event.clientX,event.clientY)===grid){
      drag.target=[...grid.querySelectorAll('.card-tile:not(.lifting)')].find(tile=>{
        const box=tile.getBoundingClientRect();
        return event.clientY>=box.top&&event.clientY<=box.bottom&&event.clientX>=box.left-12&&event.clientX<=box.right+12;
      });
    }
    if(drag.target){
      const rect=drag.target.getBoundingClientRect();
      drag.after=event.clientX>rect.left+rect.width/2;
      if(!book()){
        const gap=parseFloat(getComputedStyle(grid).columnGap)||10;
        marker.hidden=false;
        Object.assign(marker.style,{top:rect.top+'px',height:rect.height+'px',left:(drag.after?rect.right+gap/2:rect.left-gap/2)+'px'});
      }
      drag.target.classList.add(book()?'landing':drag.after?'insert-after':'insert-before');
    }
    if(event.clientY<65||event.clientY>innerHeight-80)window.scrollBy(0,event.clientY<65?-22:22);
  });
  function drop(event){
    if(!drag||event.pointerId!==drag.id)return;
    const {tile,handle,target,after}=drag;drag=null;
    marker.hidden=true;
    target?.classList.remove('landing','insert-before','insert-after');
    if(!tile)return;
    tile.classList.remove('lifting');tile.style.transform='';
    if(event.type==='pointerup'){
      suppress=true;setTimeout(()=>suppress=false,350);
      move(handle.dataset.move,target,after);
    }
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])grid.addEventListener(name,drop);
  document.addEventListener('pointerdown',event=>{
    const active=grid.querySelector('.touch-tools');
    if(active&&!active.contains(event.target))active.classList.remove('touch-tools');
  },true);
  grid.addEventListener('click',event=>{
    if(suppress){event.stopPropagation();suppress=false;return}
    const pocket=event.target.closest('.pocket');
    const touchTile=event.target.closest('.book.compact .card-tile:not(.touch-tools)');
    if(touchTile&&event.pointerType==='touch'&&!event.target.closest('button.move-card,.unpin,.card-actions')){
      event.stopPropagation();event.preventDefault();touchTile.classList.add('touch-tools');return;
    }
    if(pocket&&event.target.closest('.unpin,.album-pocket')){
      event.stopPropagation();
      if(event.target.closest('.unpin')){delete slots()[pocket.dataset.pos];saveBook()}
      else if(selected)move(selected,pocket);
      else{editing={key,pos:pocket.dataset.pos};search.value='';populate();picker.showModal()}
      return;
    }
    const handle=event.target.closest('[data-move]');
    if(!handle)return;
    event.stopPropagation();
    if(selected && selected!==handle.dataset.move){
      const after=results.findIndex(c=>c.id===selected)<results.findIndex(c=>c.id===handle.dataset.move);
      move(selected,handle.closest('.card-tile'),after);
    }else {selected=selected?null:handle.dataset.move;decorate()}
  },true);
  return {get side(){return book()?settings().size:0},slots,renderPages,syncControls,decorate,readPage,restorePage};
}
let ownedSize='medium';
function syncCardSize() {
  const select = $('#card-size');
  select.value = collectionRoute() ? ownedSize : state.size;
  $('#gallery').dataset.size = select.value;
  syncDisplayControls();
  syncChoiceSelects();
}
let listCardLocations;
const unavailableListCards=new Set();
async function requestListCards(ids) {
  const index=catalogData.collectionIndex;
  if (index) {
    listCardLocations ??= loadCatalogFile(index).then(rows=>new Map(rows.flatMap((ids,position)=>ids.map(id=>[id,catalogData.cardFiles[position].key]))))
      .catch(error=>{listCardLocations=undefined;throw error;});
    const locations=await listCardLocations;
    const keys=new Set(ids.map(id=>locations.get(id.split('@')[0])).filter(Boolean));
    if (keys.size) await requestCards(['pokemon','onepiece'],{keys},false);
  } else await requestCards(['pokemon','onepiece'],undefined,false);
  for (const id of ids) if (!cardsById.has(id)) unavailableListCards.add(id);
}
function ordinaryLists(){return collection.lists.filter(l=>l.kind!=='collection');}
function personalLists(){return collection.lists.filter(l=>l.kind==='collection');}
function visibleLists(){return collectionRoute() ? personalLists() : ordinaryLists();}
function defaultListKey(){return collectionRoute() ? 'defaultCollectionId' : 'defaultListId';}
function activeList() {
  const lists=visibleLists(), id=collectionRoute() ? activeCollectionId : activeListId;
  return lists.find(list => list.id === id) || lists[0];
}
function selectList(id) {
  if (collectionRoute()) activeCollectionId=id;
  else activeListId=id;
}
let ownedIds = new Set();
function syncLibraryIndexes() {
  const ids = state.view === 'favorites' && !ownedView() ? activeList().favorites : ordinaryLists().flatMap(list=>list.favorites);
  favoriteIds = new Set(ids);
  ownedIds = new Set(ownedView() ? activeList().favorites : personalLists().flatMap(list=>list.favorites));
}
const isFavoriteCard = id => favoriteIds.has(id);
function purchaseAction(id){
  const target=ownedView()?activeList():collection.defaultCollectionId && personalLists().find(l=>l.id===collection.defaultCollectionId);
  const owned=target?target.favorites.includes(id):ownedIds.has(id);
  const label=owned ? (target?'Rimuovi dalla collezione':'Gestisci collezioni') : 'Aggiungi alla collezione';
  return {owned,target,label:target?label+' — '+listDisplayName(target):label};
}
function memberLists(id) {
  return collection.lists.filter(list => list.favorites.includes(id)).map(list => list.id);
}
// Purchases stay in EUR in the library and exports. Keep the rate used by each edit.
function purchaseRate(){
  const fx=globalThis.ATLAS_USD?.fx||{};
  return displayCurrency()==='USD' ? fx[Object.keys(fx).sort().at(-1)]||0 : 1;
}
function setPurchaseUnit(input){
  const usd=displayCurrency()==='USD', rate=purchaseRate();
  if(input.dataset.rate && Number(input.dataset.rate)!==rate && input.value){
    const draft=Number(input.value.replace(',','.'));
    if(Number.isFinite(draft)&&rate>0)input.value=input.dataset.validPrice=(draft*rate/Number(input.dataset.rate)).toFixed(2).replace('.',',');
  }
  input.dataset.rate=String(rate);
  input.disabled=!rate;
  if(input.id==='owned-amount'){
    $('#owned-price-field').firstChild.textContent=usd?'Prezzo di acquisto ($)':'Prezzo di acquisto (€)';
  }else input.parentElement.querySelector('.purchase-currency').textContent=usd?'$':'€';
  return rate;
}
function showPurchase(input,amount,reset=false){
  const rate=setPurchaseUnit(input);
  updatePurchaseEditor(input,Math.round(amount*rate*100)/100,reset);
  if(!rate)input.placeholder='—';
}
function purchaseEuros(input,optional=false){
  const value=parsePurchaseInput(input.value,{optional});
  if(!value)return 0;
  return purchasePrice(value/Number(input.dataset.rate));
}
function currencyIcon(){return displayCurrency()==='USD'?'dollar':'euro'}
function syncCurrency(){
  for(const node of $$('[data-owned],[data-currency-icon]'))node.innerHTML=icon(currencyIcon());
  for(const button of $$('#account-currency button'))button.setAttribute('aria-pressed',String(button.dataset.unit===displayCurrency()));
}
syncCurrency();
$('#account-currency').addEventListener('click',event=>{
  const unit=event.target.closest('[data-unit]')?.dataset.unit;
  if(!unit||unit===displayCurrency())return;
  if(libraryStore?.scope?.uid){
    if(libraryLoading||!libraryStore.scope.ready)return;
    collection.currency=accountCurrency=unit;
    persist();
  }else localStorage.setItem('atlas.currency',unit);
  syncCurrency();

  for(const plot of $$('.history-plot'))if(plot.cmReady)trendChart(plot);
  if(state.view==='favorites'){
    if(ownedView())for(const input of $$('#gallery [data-purchase-price]'))showPurchase(input,activeList().purchases[input.dataset.purchasePrice]??1);
    renderOwnedSummary();
  }
});
const listCheckButtons=[['absent',$('#absent-filter')],['unpriced',$('#missing-filter')]];
function syncListChecks(){
  const key=listOrderKey();
  if(listChecks.key!==key)listChecks={key,absent:false,unpriced:false,visible:new Set()};
}
function applyListChecks(ids){
  syncListChecks();
  listChecks.candidates=ids;
  const options=listCardSelection(ids,ownedIds,listChecks.noPrice,listChecks);
  listChecks.visible=options.visible;
  for(const [name,button] of listCheckButtons){
    button.setAttribute('aria-checked',String(listChecks[name]));
    button.disabled=libraryLoading || (!listChecks[name] && !options[name]);
  }
  return options.visible;
}
for(const [name,button] of listCheckButtons){
  button.addEventListener('click',()=>{
    listChecks[name]=!listChecks[name];
    renderCardResults();
  });
}
$('#list-collapse').addEventListener('click',event=>{
  const button=event.currentTarget;
  button.setAttribute('aria-expanded',String(button.getAttribute('aria-expanded')!=='true'));
});
function fitListAmounts(){
  const amounts=[$('#owned-spent'),$('#owned-value')];
  for(const field of amounts)field.style.fontSize='';
  for(const field of amounts){
    if(!field.clientWidth || field.scrollWidth<=field.clientWidth)continue;
    const size=parseFloat(getComputedStyle(field).fontSize);
    field.style.fontSize=Math.floor(size*(field.clientWidth-1)/field.scrollWidth*10)/10+'px';
  }
}
if(window.ResizeObserver){
  const observer=new ResizeObserver(fitListAmounts);
  observer.observe($('#owned-summary'));
}
async function renderOwnedSummary(){
  const list=activeList(), panel=$('#owned-summary'), generation=panel.generation=(panel.generation||0)+1;
  const ids=list.favorites;
  const scope=listOrderKey();
  const spent=ownedView()?listSpending(list):null;
  $('#owned-spent').textContent='…';
  $('#owned-value').textContent='…';
  for(const span of document.querySelectorAll('#owned-missing span'))span.textContent='';
  const {value,missing,missingIds,rate}=await collectionValue(list,cardsById);
  if(panel.generation!==generation || state.view!=='favorites' || listOrderKey()!==scope) return;
  syncListChecks();
  const previous=listChecks.noPrice;
  listChecks.noPrice=missingIds;
  if(listChecks.unpriced && (!previous || previous.size!==missing || [...previous].some(id=>!missingIds.has(id))))renderCardResults();
  else if(listChecks.candidates)applyListChecks(listChecks.candidates);
  const ownedCurrency=displayCurrency();
  const money=amount=>listAmount(amount,ownedCurrency,rate,globalThis.TCG_I18N?.locale||'it-IT');
  if(ownedView())for(const input of $$('#gallery [data-purchase-price]')){
    showPurchase(input,list.purchases[input.dataset.purchasePrice]??1);
  }
  if(spent!==null)$('#owned-spent').textContent=money(spent);
  $('#owned-value').textContent=missing && missing===ids.length?'N.D.':money(value);
  const note=missing===1?'Prezzo non disponibile per 1 carta':missing?'Prezzo non disponibile per '+missing+' carte':'';
  $('#owned-missing span').textContent=note;
  $('#owned-missing .short-note').textContent=missing?missing+' senza prezzo':'';
  $('#owned-missing').title=note;
  fitListAmounts();
}
function renderFavoriteLists() {
  album.restorePage();
  $('#owned-summary').hidden=libraryLoading;
  syncListChecks();
  $('#absent-filter').hidden=collectionRoute();
  $('.auto-list span').textContent=collectionRoute()?'Inserisci automaticamente gli acquisti in questa lista':'Inserisci automaticamente i preferiti in questa lista';
  const lists=visibleLists(), owned=collectionRoute(), list=activeList(), loading=libraryLoading;
  $('#owned-spent').parentElement.hidden=!owned;
  $('#list-page-title').textContent=owned ? 'Organizza le tue Collezioni' : 'Organizza i tuoi Preferiti';
  selectList(list.id);
  const options = lists.map(item => `<option value="${esc(item.id)}">${esc(listDisplayName(item))} (${item.favorites.length})</option>`).join('');
  $('#favorite-list').innerHTML = options;
  $('#favorite-list').value = list.id;
  $('#auto-save-list').checked = collection[defaultListKey()]===list.id;
  for (const control of $$('#favorites-heading :is(.list-toolbar,.favorites-settings) :is(button,input,select)')) control.disabled=loading;
  for(const [name,button] of listCheckButtons){
    button.disabled=true;
    button.setAttribute('aria-checked',String(listChecks[name]));
  }
  $('#export-list').disabled=loading || list.favorites.some(id=>!cardsById.has(id)&&!unavailableListCards.has(id));
  $('#delete-list').disabled = loading || lists.length === 1;
  $('#clear-list').disabled = loading || !list.favorites.length && !Object.keys(list.notes).length;
  if (!loading && list.favorites.every(id=>cardsById.has(id)||unavailableListCards.has(id))) renderOwnedSummary();
}
function refreshFavorites(message, changedIds) {
  persist();
  if (!changedIds || state.view === 'favorites') render();
  else syncLibraryIndexes();
  const changed = changedIds && new Set(changedIds);
  const buttons = changed ? $$('[data-favorite]') : !$('#card-dialog').hidden ? [$('.detail-favorite')] : [];
  syncFavoriteButtons(null, buttons, changed);
  syncOwnedButtons(document,changed);
  if (storageAvailable && message) toast(message,changedIds ? 3000 : undefined);
}
function syncFavoriteButtons(root, buttons = $$('[data-favorite]', root), changed) {
  for (const button of buttons) {
    if (changed && !changed.has(button.dataset.favorite)) continue;
    const card = cardsById.get(button.dataset.favorite);
    if (!card) continue;
    const on = isFavoriteCard(card.id);
    const label = state.view === 'favorites' && !ownedView() && on ? `Rimuovi da ${listDisplayName(activeList())}` : on ? 'Gestisci liste' : 'Aggiungi ai preferiti';
    button.classList.toggle('is-favorite', on);
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', `${label}: ${card.name} — ${card.code} — ${card.variantLabel}`);
  }
  if(root)syncOwnedButtons(root,changed);
}
function syncOwnedButtons(root,changed) {
  for (const button of $$('[data-owned]',root)) {
    if (changed && !changed.has(button.dataset.owned)) continue;
    const {owned,label}=purchaseAction(button.dataset.owned);
    button.disabled=libraryLoading;
    button.setAttribute('aria-pressed',String(owned));
    button.setAttribute('aria-label',label);
    button.setAttribute('title',label);
  }
}
function syncFavoriteSave(){
  const previous=memberLists(pendingFavoriteId);
  $('#favorite-form button[type=submit]').disabled=!$$('#favorite-list-choices input').some(input=>input.checked!==previous.includes(input.value));
}
function renderFavoriteChoices(selected = memberLists(pendingFavoriteId)) {
  $('#favorite-list-choices').addEventListener('change', syncFavoriteSave);
  $('#favorite-list-choices').innerHTML = ordinaryLists().map(list => `<label class="check-option"><input type="checkbox" name="favorite-list-choice" value="${esc(list.id)}" ${selected.includes(list.id) ? 'checked' : ''}/><span>${esc(listDisplayName(list))}</span></label>`).join('');
  syncFavoriteSave();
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
  collection=next.length ? saveFavoriteSelection(collection,id,next,purchase?.amount,purchase?.listId) : assignFavoriteLists(collection,id,[]);
  if (purchase) collection.lists.find(list=>list.id===purchase.listId).prints[id]={product:purchase.product,language:purchase.language};
  refreshFavorites(messages,[id]);
}
function openListName(action) {
  if (libraryLoading) return;
  pendingListAction = action;
  pendingListKind = collectionRoute() && !$('#favorite-dialog').open ? 'collection' : 'favorites';
  $('#list-name-form button[type="submit"]').textContent = action === 'rename' ? 'Aggiorna nome' : 'Crea lista';
  $('#list-name-title').textContent = action === 'rename' ? 'Rinomina lista' : 'Nuova lista';
  $('#list-name').value = action === 'rename' ? listDisplayName(activeList()) : '';
  $('#list-name-error').textContent = '';
  $('#list-name-dialog').showModal();
  $('#list-name').focus();
}
function syncPurchaseDialog() {
  const dialog=$('#purchase-dialog'), list=personalLists().find(item=>item.id===$('#purchase-list').value);
  const removing=!!list?.favorites.includes(dialog.dataset.card);
  dialog.dataset.removing=String(removing);
  $('#owned-price-field').hidden=removing;
  $('#owned-save').textContent=removing ? 'Rimuovi' : 'Salva';
  $('#purchase-title').textContent=removing ? 'Rimuovi dalla collezione' : 'Aggiungi alla collezione';
  let valid=removing;
  if (!removing) {
    try { parsePurchaseInput($('#owned-amount').value,{optional:true}); valid=true; } catch {}
  }
  $('#owned-save').disabled=!list || !valid;
}
function openPurchaseDialog(button) {
  const id=button.dataset.owned, previous=memberLists(id);
  const {target,owned}=purchaseAction(id);
  if(target && owned){
    saveCardMemberships(id,previous,previous.filter(key=>key!==target.id));
    return;
  }
  const dialog=$('#purchase-dialog'), select=$('#purchase-list');
  Object.assign(dialog.dataset,{card:id,product:button.dataset.product,language:button.dataset.language,owner:libraryStore.scope.uid || ''});
  const lists=personalLists(),selected=target || lists.find(list=>previous.includes(list.id)) || lists[0];
  select.replaceChildren(...lists.map(list=>new Option((previous.includes(list.id)?'✓  ':'')+listDisplayName(list),list.id)));
  select.value=selected.id;
  $('#purchase-list-field').hidden=!!target;
  $('#purchase-destination').hidden=!target;
  $('#purchase-destination').textContent=target?listDisplayName(target):'';
  syncChoiceSelects();
  $('#owned-amount').value='';
  $('#owned-amount').dataset.validPrice='';
  if(!setPurchaseUnit($('#owned-amount')))loadMarketUSD(['onepiece']).then(()=>setPurchaseUnit($('#owned-amount')));
  syncPurchaseDialog();
  dialog.showModal();
  (target?$('#owned-amount'):choiceSelects.get(select).trigger).focus({preventScroll:true});
}
let cardOrigin=null;
function leaveCard(){
  if(cardExit)return;
  if(cardOrigin)history.back();
  else {
    history.replaceState(null,'','#catalogo/'+$('#card-dialog').dataset.cardGame);
    readRoute();
  }
}
function selectCardSection(section){
  const page=$('#card-dialog');
  page.dataset.section=section;
  if(section==='prices')page.showVariantPrices?.();
  for(const tab of page.querySelectorAll('[data-section]'))tab.setAttribute('aria-pressed',String(tab.dataset.section===section));
}
const cardDialog = createCardDialog({
  getCatalog: () => ({catalog, cardsById, catalogLoader, results:state.view==='illustrator' && collapsedArtists.size &&
    results[0]?.game!==results.at(-1)?.game ? results.filter(card=>!collapsedArtists.has(card.game)):results}),
  savedPrint: id => ownedView() ? activeList().prints?.[id] : null,
  state, requestCards, reviewDrafts, $, esc, icon, languageName, dateLabel, shortDateLabel,
  favoriteMarkup, renderCardmarketPrice, toast,
  onOpen(card,product,language,mode,preservePosition){
    cardExit?.cancel();cardExit=null;
    const page=$('#card-dialog');
    const entering=!location.hash.startsWith('#carta/');
    if(entering)cardOrigin={hash:location.hash,top:window.scrollY,trigger:document.activeElement};
    const hash=['#carta',card.game,encodeURIComponent(card.id),encodeURIComponent(product||''),language].join('/');
    if(hash!==location.hash)history[entering?'pushState':'replaceState'](null,'',hash);
    $('#route-loading').hidden=true;
    delete document.documentElement.dataset.appLoading;
    selectCardSection(page.dataset.section);
    if(!preservePosition)window.scrollTo({top:0,behavior:'instant'});
  },
  onClose() {
    if (visibleCount < results.length) {
      galleryObserver?.disconnect();
      galleryObserver?.observe($('#gallery-more'));
    }
  }
});
const {openCard, selectPopupLanguage, stepCard} = cardDialog;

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
window.addEventListener('scroll',closePreviewActions,{capture:true,passive:true});
document.addEventListener('click', event => {
  const clickedActions = event.target.closest('.card-actions');
  const actionButton = event.target.closest('[data-owned],[data-favorite]');
  for(const actions of $$('.card-actions.expanded')) {
    if(actions===clickedActions && actionButton) $('[data-actions]',actions).focus({preventScroll:true});
    if(actions!==clickedActions || actionButton) setCardActionsOpen(actions,false);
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
    const game = artist.closest('#card-dialog') ? cardsById.get(cardDialog.currentCardId)?.game || state.game : state.game;
    navigateHash(`#illustratore/${encodeURIComponent(artist.dataset.illustrator)}/${game}`);
    return;
  }
  const homeGame = event.target.closest('a[data-home-game]');
  if (homeGame && !(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) {
    viewFilterMemory.delete('catalog:'+homeGame.dataset.homeGame);
  }
  const cardLink=event.target.closest('a[data-open-card]');
  if(cardLink){
    if(event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
    event.preventDefault();
    return openCard(cardLink.dataset.openCard);
  }
  const expansion = event.target.closest('a[data-open-set],a.expansion-tile');
  if (expansion) {
    const selection = window.getSelection();
    if (event.detail && selection && !selection.isCollapsed && selection.containsNode(expansion, true)) {
      event.preventDefault();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigateHash(expansion.hash);
    return;
  }
  const button = event.target.closest('button, .view-tabs a[data-view]');
  if (!button) return;
  if(button.matches('a')){
    if(event.defaultPrevented||event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
  }
  if (button.hasAttribute('data-card-back')) return leaveCard();
  if (button.dataset.section && button.closest('#card-dialog')) {
    selectCardSection(button.dataset.section);
    return;
  }
  if (button.dataset.close) return document.getElementById(button.dataset.close).close();
  if (button.closest('#list-options')) $('#list-options').open=false;
  if (button.id==='mobile-cards') return navigate(mobileCardsView);
  if (button.id==='mobile-lists') return navigate(mobileListsView);
  if (button.dataset.view==='catalog' && button.closest('#empty-state')) viewFilterMemory.delete('catalog:'+state.game);
  if (button.dataset.view) return navigate(button.dataset.view);
  if (button.dataset.game) {
    changeHeaderGame(state,button.dataset.game,{navigate,syncHeader:syncHeaderGame});
    saveDeviceGame(state.game);
    rememberAccountPreferences();
    return;
  }
  if (!catalog) return;
  if (libraryLoading && button.matches('[data-favorite],[data-new-list],#rename-list,#clear-list,#delete-list,#confirm-clear-list,#confirm-delete-list')) return;
  if(button.dataset.order){
    const key=button.dataset.order,rule=state.facetOrder.find(r=>r.key===key);
    if(state[key].length<2)return;
    if(!rule)state.facetOrder.push({key,descending:false});
    else if(!rule.descending)rule.descending=true;
    else state.facetOrder=state.facetOrder.filter(r=>r!==rule);
    syncFilters();renderCardResults();return;
  }
  if(button.dataset.facet){
    const key=button.dataset.facet,value=button.value;
    if(key==='art'){
      if(state.art===value)return;
      state.art=value;
      syncFilters();renderCardResults();return;
    }
    if(key==='imageLanguages'){
      state.imageLanguages=value==='all'?['en','ja']:[value];
      syncFilters();renderCardResults();return;
    }
    const values=button.dataset.family?.split('|')||[value];
    state[key]=state[key].includes(value)?state[key].filter(x=>!values.includes(x)):[...new Set([...state[key],...values])];
    syncFilters();renderCardResults();return;
  }
  if(button.dataset.actions){setCardActionsOpen(clickedActions,!clickedActions.classList.contains('expanded'));return;}
  if (button.dataset.owned && !libraryLoading) return openPurchaseDialog(button);
  if (button.dataset.favorite) return toggleFavorite(button.dataset.favorite);
  if (button.dataset.imageLanguage) return selectPopupLanguage(button.dataset.imageLanguage);
  if (button.dataset.variant) return openCard(button.dataset.variant, 'variant', button.dataset.variantSet);
  if (button.dataset.step) return stepCard(Number(button.dataset.step));
  if (button.id === 'reset-filters' || button.dataset.action === 'reset') return resetFilters();
  if (button.hasAttribute('data-new-list')) return openListName('create');
  if (button.id === 'rename-list') return openListName('rename');
  if (button.id === 'clear-list' && (activeList().favorites.length || Object.keys(activeList().notes).length)) {
    pendingListAction = activeList().id;
    $('#clear-list-message').textContent = `Vuoi davvero svuotare la lista '${listDisplayName(activeList())}'?`;
    $('#clear-list-dialog').showModal();
    return;
  }
  if (button.id === 'confirm-clear-list') {
    collection = clearFavoriteList(collection,pendingListAction);
    $('#clear-list-dialog').close();
    refreshFavorites('Lista svuotata');
  }
  if (button.id === 'delete-list' && visibleLists().length > 1) {
    pendingListAction = activeList().id;
    $('#delete-list-message').textContent = `Eliminare “${listDisplayName(activeList())}”? Le carte salvate nelle altre liste rimangono disponibili.`;
    $('#delete-list-dialog').showModal();
    return;
  }
  if (button.id === 'confirm-delete-list') {
    if (visibleLists().length > 1 && visibleLists().some(list=>list.id===pendingListAction)) {
      collection.lists = collection.lists.filter(list => list.id !== pendingListAction);
      if (collection[defaultListKey()] === pendingListAction) collection[defaultListKey()] = null;
      selectList(activeList().id);
      refreshFavorites('Lista eliminata');
    }
    $('#delete-list-dialog').close();
  }
  if (button.id === 'export-list') {
    const blob = new Blob([JSON.stringify(portableList(activeList(),cardsById), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = listExportFilename(listDisplayName(activeList())); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast('Contenuto della lista esportato');
  }
});
bindSearchInput($('#artist-card-search'), state, 'artistCardQuery', renderCardResults, {delay:160,active:()=>state.view==='illustrator'});
bindSearchInput($('#illustrator-search'), state, 'artistQuery', renderIllustrators, {delay:160,active:()=>state.view==='illustrators'});
function setExpansionCollapsed(button, collapsed) {
  const key = button.dataset.expansionGroup;
  if (collapsed) collapsedExpansionGroups.add(key); else collapsedExpansionGroups.delete(key);
  button.setAttribute('aria-expanded', String(!collapsed));
  const name = $('.expansion-group-name', button.closest('.expansion-group-title')).textContent;
  button.setAttribute('aria-label', `${collapsed ? 'Espandi' : 'Comprimi'} ${name}`);
  document.getElementById(button.getAttribute('aria-controls')).hidden = collapsed;
}
function syncCollapseButton(){
  const controls=$$('.expansion-group:not([hidden]) [data-expansion-group]');
  const button=$('#collapse-sets');
  button.disabled=!controls.length;
  const collapse=controls.some(item=>item.getAttribute('aria-expanded')==='true');
  button.dataset.collapse=String(collapse);
  const mark=button.firstElementChild;
  const action=collapse?'collapse':'unfold';
  if(mark.dataset.icon!==action) {
    mark.dataset.icon=action;
    mark.innerHTML=icon(action);
  }
  button.lastElementChild.textContent=mobileFilterMedia.matches
    ?(collapse?'Comprimi':'Espandi'):(collapse?'Comprimi tutto':'Espandi tutto');
}
$('#collapse-sets').addEventListener('click',event=>{
  const collapse=event.currentTarget.dataset.collapse==='true';
  for(const item of $$('.expansion-group:not([hidden]) [data-expansion-group]'))setExpansionCollapsed(item,collapse);
  syncCollapseButton();
});
$('#expansions-grid').addEventListener('click', event => {
  const button = event.target.closest('[data-expansion-group]');
  if (button) {setExpansionCollapsed(button, button.getAttribute('aria-expanded') === 'true');syncCollapseButton();}
});
bindSearchInput($('#expansion-search'), state, 'expansionQuery', renderExpansions, {delay:160,active:()=>state.view==='expansions'});
$('#expansion-languages').addEventListener('click', event => {
  const button = event.target.closest('[data-expansion-language]');
  if (!button) return;
  state.expansionLanguage = button.dataset.expansionLanguage; renderExpansions();
});
$('#expansion-category').addEventListener('change', event => {
  state.expansionCategory = event.target.value;
  if (state.game === 'onepiece') {
    const activeGroup = onepieceExpansionCategoryNames[state.expansionCategory];
    for (const button of $$('[data-expansion-group]', $('#expansions-grid'))) {
      setExpansionCollapsed(button, !!activeGroup && button.dataset.expansionGroup !== 'onepiece:'+activeGroup);
    }
  }
  renderExpansions();
});
$('#search').addEventListener('input',()=>{
  if(!$('#search').dataset.subgroup)return;
  delete $('#search').dataset.subgroup;
  state.sets=[];syncFilters();
  if(!$('#search').value)renderCardResults();
});
bindSearchInput($('#search'), state, 'query', renderCardResults, {delay:160,active:()=>state.view==='catalog'});
bindSearchInput($('#owned-search'), ownedFilters, 'query', renderCardResults, {active:()=>state.view==='favorites'});
$('.app-header').addEventListener('click',event=>{
  if(mobileFilterMedia.matches){ event.preventDefault();navigate('home'); }
  else if(event.target.closest('#home-link')){event.preventDefault();navigate('home');}
});
$('.skip-link').addEventListener('click', event => { event.preventDefault(); const target = state.view === 'home' ? $('#home-page') : $('#gallery'); target.focus({preventScroll:true}); target.scrollIntoView({block:'start'}); });
for (const [id, filterKey] of [['sort', 'sort'], ['card-size', 'size']]) {
  document.getElementById(id).addEventListener('change', event => {
    if (id === 'card-size') {
      if (collectionRoute()) ownedSize = event.target.value;
      else state.size = event.target.value;
      syncCardSize();
      return;
    }
    const key = id === 'sort' ? currentSortKey() : filterKey;
    if (state[key] === event.target.value) return;
    state[key] = event.target.value;
    if(id==='sort' && state.view==='favorites')rememberListOrder(state[key]);
    renderCardResults();
  });
}

document.addEventListener('change', event => {
  const input = event.target;
  if (input.dataset.filter) {
    const key = input.dataset.filter;
    if (!['sets', 'categories', 'rarities', 'traits','attributes','counters','blocks','costs'].includes(key)) return;
    const targets=groupedSets.get(input.value)||[input.value];
    const search=$('#search');
    if(search.dataset.subgroup){state.sets=[];search.value='';delete search.dataset.subgroup;}
    state.sets=input.value==='all'?[]:input.checked?[...new Set([...state.sets,...targets])]:state.sets.filter(v=>!targets.includes(v));
    includeAlternativeOnlySet();
    syncFilters(); renderCardResults();
  }
});
document.addEventListener('input', event => {
  if (localDevelopment || event.target.id !== 'card-observation') return;
  const key = event.target.form.dataset.versionKey;
  reviewDrafts.set(key, {text:event.target.value, id:crypto.randomUUID()});
});
document.addEventListener('submit', async event => {
  const form=event.target;
  if (!form.matches('.card-observation-form')) return;
  event.preventDefault();
  if (localDevelopment) return;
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
  selectList(event.target.value); render();
});
$('#auto-save-list').addEventListener('change', event => {
  if (libraryLoading) return;
  collection[defaultListKey()] = event.target.checked ? activeList().id : null;
  syncOwnedButtons(document);
  persist();
});
$('#purchase-list').addEventListener('change',syncPurchaseDialog);
$('#owned-purchase-form').addEventListener('submit',event=>{
  event.preventDefault();
  const dialog=$('#purchase-dialog'),{card:id,product,language,owner}=dialog.dataset;
  if(libraryLoading||owner!==(libraryStore?.scope?.uid || ''))return;
  const listId=$('#purchase-list').value, previous=memberLists(id);
  if(!personalLists().some(list=>list.id===listId))return;
  const removing=previous.includes(listId);
  if(dialog.dataset.removing!==String(removing)){syncPurchaseDialog();return;}
  let purchase;
  if (!removing) {
    try { purchase={product,language,listId,amount:purchaseEuros($('#owned-amount'),true)}; } catch(error) { toast(error.message); return; }
  }
  dialog.close();
  saveCardMemberships(id,previous,removing ? previous.filter(key=>key!==listId) : [...previous,listId],purchase);
});
$('#favorite-form').addEventListener('submit', event => {
  event.preventDefault();
  if (libraryLoading) return;
  const selected = $$('#favorite-list-choices input:checked').map(input => input.value);
  const previous=memberLists(pendingFavoriteId);
  if(event.target.querySelector('button[type=submit]')?.disabled)return;
  $('#favorite-dialog').close();
  saveCardMemberships(pendingFavoriteId,previous,[...selected,...personalLists().filter(list=>previous.includes(list.id)).map(list=>list.id)]);
});
document.addEventListener('focusin',event=>{
  const input=event.target.closest('#owned-amount,[data-purchase-price]');
  if(input)input.dataset.validPrice=input.value;
});
document.addEventListener('input',event=>{
  const input=event.target.closest('#owned-amount,[data-purchase-price]');
  if(!input || event.isComposing)return;
  const normalized=input.value.replace(/\./g,',');
  if(/^\d{0,6}(?:,\d{0,2})?$/.test(normalized)) {
    if (input.value!==normalized) {
      const {selectionStart,selectionEnd}=input;
      input.value=normalized;
      input.setSelectionRange(selectionStart,selectionEnd);
    }
    input.dataset.validPrice=normalized;
  } else input.value=input.dataset.validPrice || '';
  if(input.hasAttribute('data-purchase-price'))syncPurchaseEditor(input);
  else syncPurchaseDialog();
});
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
    list.purchases[id]=purchaseEuros(input);
    showPurchase(input,list.purchases[id],true);
    persist();
    renderOwnedSummary();
  } catch(error) {
    toast(error.message);
  }
});

$('#list-name-form').addEventListener('submit', event => {
  event.preventDefault();
  if (libraryLoading) return;
  const name = $('#list-name').value.trim();
  if (!validListName(name)) { $('#list-name-error').textContent = 'Usa da 1 a 15 lettere o numeri. Sono ammessi anche spazi e - _ . ,'; return; }
  const current = pendingListAction === 'rename' ? activeList() : null;
  const lists=pendingListKind==='collection' ? personalLists() : ordinaryLists();
  if (lists.some(list => list.id !== current?.id && normalize(listDisplayName(list)) === normalize(name))) {
    $('#list-name-error').textContent = 'Esiste già una lista con questo nome.'; return;
  }
  if (current) {
    if (name !== listDisplayName(current)) {
      current.name = name;
      current.customName = true;
    }
  }
  else {
    const id = crypto.randomUUID();
    collection.lists.unshift(pendingListKind==='collection' ? collectionList(id,name) : {id,name,kind:'favorites',favorites:[],notes:{}});
    if (!$('#favorite-dialog').open) selectList(id);
    else activeListId=id;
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
    if (Array.isArray(incoming?.cards) && incoming.cards.length <= 50000 && incoming.cards.every(entry=>entry && typeof entry==='object')) {
      // Old exports without variant IDs require the full catalog to detect ambiguous codes.
      if (incoming.cards.some(entry=>entry?.variant===undefined)) await requestCards(['pokemon','onepiece'],undefined,false);
      else {
        const missing=incoming.cards.map(entry=>entry.variant).filter(id=>!cardsById.has(id));
        if (missing.length) await requestListCards(missing);
      }
    }
    if (libraryLoading || libraryStore?.scope !== accountScope) throw new Error('Account cambiato: seleziona di nuovo il file.');
    collection = importListContent(collection, targetId, incoming,cardsById);
    refreshFavorites(`Contenuto importato in ${listDisplayName(collection.lists.find(list => list.id === targetId))}`);
  } catch (error) { toast(error instanceof SyntaxError ? 'JSON non valido.' : error.message); }
  event.target.value = '';
});
$('#image-dialog').addEventListener('click', event => {
  if (event.target.closest('#storage-notice') || (mobileFilterMedia.matches && event.target === $('#fullscreen-image'))) return;
  event.preventDefault();
  event.stopPropagation();
  event.currentTarget.close();
});
$$('dialog').forEach(dialog => {
  dialog.addEventListener('click', event => { if (event.target === dialog && !dialog.hasAttribute('aria-busy')) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
});
document.addEventListener('keydown', event => {
  if(event.key==='Escape'){
    const open=$('.choice-select.is-open');
    if(open){
      event.preventDefault();
      closeChoicePanels();
      $('.choice-trigger',open).focus({preventScroll:true});
      return;
    }
  }
  if ($('dialog[open]')) return;
  if (document.activeElement.closest('.language-switch') && ['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) {
    event.preventDefault();
    const buttons = $$('[data-image-language]', document.activeElement.closest('.language-switch'));
    const index = buttons.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length-1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
    selectPopupLanguage(buttons[next].dataset.imageLanguage);
    return;
  }
  const editing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (event.key==='Escape' && !$('#card-dialog').hidden && !$('#site-menu').open && !$('.origin-picker[open]')) {event.preventDefault();leaveCard();return}
  if (event.key === '/' && $('#card-dialog').hidden && state.view === 'catalog' && !editing && !$$('dialog[open]').length) { event.preventDefault(); $('#search').focus(); }
  if (!$('#card-dialog').hidden && !editing && !document.activeElement.closest('.variant-list') && ['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); stepCard(event.key === 'ArrowRight' ? 1 : -1); }
  if (event.key === 'Escape') {
    const openFilter = $('.multi-filter[open]');
    if (openFilter) { closeFilterPanels(); $('summary', openFilter).focus(); }
    else if (mobileFiltersOpen) dismissMobileFilters();
    else if ($('#list-options').open) { $('#list-options').open=false; $('#list-options summary').focus({preventScroll:true}); }
    else if ($('#site-menu').open) { $('#site-menu').open = false; $('#site-menu summary').focus({preventScroll:true}); }
  }
});
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY || !catalog || libraryStore?.scope?.uid) return;
  try {
    collection = event.newValue ? validateLibrary(JSON.parse(event.newValue)) : emptyLibrary();
    if (libraryStore?.scope) libraryStore.scope.value = validateLibrary(collection);
    render();
    if ($('#favorite-dialog').open) renderFavoriteChoices();
    if (!$('#card-dialog').hidden) openCard(cardDialog.currentCardId, 'refresh');
  }
  catch { toast('Impossibile leggere la selezione aggiornata.'); }
});
window.addEventListener('tcg-account-changed', event => {
  pendingAccount = event.detail;
  if (!libraryStore || libraryStore.scope?.uid === event.detail.uid) return;
  for (const id of ['delete-page-dialog','purchase-dialog','favorite-dialog','list-name-dialog','clear-list-dialog','delete-list-dialog']) if ($('#'+id).open) $('#'+id).close();
  libraryStore.switchAccount(event.detail.uid,() => event.detail.connect(event.detail.uid));
});
let restoredPreferenceUid, restoringAccountPreferences=false;
const accountPreferenceKey=uid=>STORAGE_KEY+'.preferences.'+uid;
function rememberAccountPreferences() {
  const scope=libraryStore?.scope;
  const uid=scope?.uid || pendingAccount?.uid;
  if (!uid || restoringAccountPreferences) return;
  const preferences={noticeClosed,game:state.game,language:globalThis.TCG_I18N?.language || 'en',savedAt:Date.now()};
  try { localStorage.setItem(accountPreferenceKey(uid),JSON.stringify(preferences)); } catch {}
  if (!scope?.uid || !scope.ready || scope.deleting) return;
  if (collection.preferences?.noticeClosed===noticeClosed && collection.preferences?.game===preferences.game && collection.preferences?.language===preferences.language) return;
  collection={...collection,preferences};
  persist();
}
function restoreAccountPreferences(uid,loading) {
  if (!uid) { restoredPreferenceUid=undefined; return; }
  if (loading || restoredPreferenceUid===uid) return;
  restoredPreferenceUid=uid;
  let local;
  try { local=JSON.parse(localStorage.getItem(accountPreferenceKey(uid))); } catch {}
  const remote=collection.preferences;
  const preferences=local && (local.savedAt>(remote?.savedAt || 0) || !remote) ? local : remote;
  if(remote?.noticeClosed || local?.noticeClosed){noticeClosed=true;storageNotice.hidden=true;}
  if (!preferences) {if(noticeClosed)rememberAccountPreferences();return;}
  restoringAccountPreferences=true;
  try {
    globalThis.TCG_I18N?.setLanguage(preferences.language);
    changeHeaderGame(state,preferences.game,{navigate,syncHeader:syncHeaderGame});
    saveDeviceGame(state.game);
  } finally { restoringAccountPreferences=false; }
  if (preferences===local && libraryStore?.scope?.ready && JSON.stringify(local)!==JSON.stringify(remote)) {
    collection={...collection,preferences:{...preferences,noticeClosed}};
    persist();
  }
  if(noticeClosed&&!remote?.noticeClosed)rememberAccountPreferences();
}
document.addEventListener('tcg:language-change', () => {
  rememberAccountPreferences();
  if(routeReady && activeSearchQuery(({catalog:state.query,illustrator:state.artistCardQuery,favorites:ownedFilters.query})[state.view]))renderCardResults();
  if (routeReady && state.view === 'favorites') {
    renderFavoriteLists();
    syncChoiceSelects();
    syncFavoriteButtons($('#gallery'));
  }
});
globalThis.TCG_BEFORE_SIGN_OUT = rememberAccountPreferences;
window.addEventListener('online', () => libraryStore?.retry());
globalThis.TCG_SCAN_CATALOG = {
  async load(game){
    if(!await requestCatalog()) throw new Error('Catalogo non disponibile');
    await requestCards([game],undefined,false);
    return catalog.cards.filter(card=>card.game===game);
  },
  number:cardExportCode,
  open:(card,language)=>openCard(card.id,'scan',card.productVersions?.[0]?.productId || card.setId,language || card.imageLanguage),
};
globalThis.TCG_PURGE_LIBRARY = async (uid,...args) => {
  if(!libraryStore) throw new Error('Attendi la sincronizzazione delle liste e riprova.');
  const deleted=await libraryStore.deleteAccount(uid,...args);
  try { localStorage.removeItem(accountPreferenceKey(uid)); localStorage.removeItem(libraryStore.key(uid)+'.legacy-imports'); } catch {}
  return deleted;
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
function appendCatalogScript(script){
  // Android may suspend a pending script without firing load or error.
  const timeout=setTimeout(()=>script.onerror?.(),25000);
  for(const name of ['onload','onerror']){
    const finish=script[name];
    script[name]=()=>{
      clearTimeout(timeout);
      script.onload=script.onerror=null;
      finish();
    };
  }
  document.head.append(script);
}
function loadCatalogFile(file) {
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.async=true;script.src=new URL(file.file,assetBase).href;
    script.onload=()=>{const cards=globalThis.TCG_CATALOG_CHUNKS?.[file.key];if(globalThis.TCG_CATALOG_CHUNKS)delete globalThis.TCG_CATALOG_CHUNKS[file.key];script.remove();resolve(cards);};
    script.onerror=()=>{script.remove();reject(new Error('Blocco catalogo non disponibile'));};
    appendCatalogScript(script);
  });
}
let productsById;
function displayPrints(card) {
  return catalogPrints(card,productsById).map(print=>{
    const product=productsById.get(print.game+':'+printScope(print));
    const display=displayCard(print);
    if(card.game==='onepiece')display.artVersion=globalThis.ATLAS_VERSIONS?.[card.id] || (card.isAlternative?2:1);
    if(product?.directorySet){
      display.setId=product.id;
      display.setIds=[product.id,product.setId];
      display.releaseDate=product.releaseDate||display.releaseDate;
    }
    if(/^ANNIV_[1-4]$/.test(print.setId) && !display.releaseDate){
      const region=/Chinese/i.test(print.seriesName)?'cn':/English/i.test(print.seriesName)?'en':'jp';
      const date=product?.editionDates?.[region];
      if(date){
        display.releaseDate=date;
        display.releaseDateDayDefault=true;
        display.releaseDateSharedJapanese=print.setId==='ANNIV_4';
        display.estimatedRelease=print.setId==='ANNIV_4';
      }
    }
    if (product?.collection) display.printOrigin=collectionProvenance(print,product);
    return display;
  });
}
function displayCard(card) {
  return {...card,setName:setLabels.get(card.game+':'+card.setId),image:imageAssetURL(card.image,assetBase,card.imageRevision),imageVersions:card.imageVersions?.map(version=>({...version,image:imageAssetURL(version.image,assetBase,card.imageRevision)}))};
}
function requestCards(games,selection,prepareWorker=true) {
  return catalogLoader.load(games,selection).then(cards=>{
    const changed = cards.length !== catalog.cards.length;
    if (changed) {
      catalog.cards=cards;cardsById=indexListPrints(cards);illustratorIndex=[];
    }
    if (!prepareWorker && !filterEngine) return;
    if (!changed && filterEngine?.cardCount===cards.length) return;
    filterEngine ||= createCardFilterWorker(new URL('filter-worker.js',assetBase));
    try { if (filterEngine) { filterEngine.setCards(cards,catalogData.illustratorAliases,catalog.expansionNames); filterEngine.cardCount=cards.length; } }
    catch { filterEngine?.close();filterEngine=null; }
  });
}
function showCatalogError(error) {
  clearResultPlaceholders($('#gallery'));
  clearResultPlaceholders($('#illustrators-grid'));
  $('#route-loading').hidden=true;
  if (state.view !== 'home') {
    for (const id of ['expansions-page','illustrators-page','filters']) $('#'+id).hidden=true;
    $('.layout').hidden=false;$('#home-page').hidden=true;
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
    appendCatalogScript(script);
  });
  catalogRequest = loaded.then(data => { catalogData = data; initialize(); return catalog; }).catch(error => {
    catalogRequest = null;
    showCatalogError(error);
  });
  return catalogRequest;
}
function initialize() {
  try {
    productsById=new Map(catalogData.products.map(product=>[product.game+':'+product.id,product]));
    const displaySets = catalogData.sets.map(set => ({ ...set, name: formatSetName(set.name, set.game) }));
    // Special expansions keep the source product IDs used by the market and lists.
    for(const parent of displaySets.slice()){
      if(parent.game!=='pokemon'||! /^(SPECIAL|ANNIVERSARY)_COLLECTIONS_/.test(parent.id))continue;
      const items=catalogData.products.filter(p=>p.game==='pokemon'&&p.setId===parent.id);
      if(!items.length)continue;
      parent.directoryParent=true;
      for(const product of items){
        product.directorySet=true;
        const lead=parent.folder?.toLowerCase()===product.id.replace(/^(cc|jp)_/,'').replaceAll('-','_');
        displaySets.push({...product,category:'expansion',group:parent.group,groupOrder:parent.groupOrder,
          image:product.image||(lead?parent.image:null),symbol:product.symbol||(lead?parent.symbol:null)});
        for(const file of catalogData.cardFiles||[])if(file.game==='pokemon'&&file.sets?.includes(parent.id)&&!file.sets.includes(product.id))file.sets.push(product.id);
      }
    }
    setLabels = setDisplayLabels(displaySets);
    setIllustratorAliases(catalogData.illustratorAliases);
    expansionCategories = new Map(['pokemon','onepiece'].flatMap(game => [...expansionCategoryMap(displaySets.filter(set => set.game === game))]));
    catalog = {...catalogData,cards:catalogData.cards.flatMap(displayPrints),sets:displaySets.map(set=>({...set,image:set.image?new URL(set.image.replace(/^\//,''),assetBase).href:'',symbol:set.symbol?new URL(set.symbol,assetBase).href:''}))};
    for (const {game,id,shortCode} of catalog.products) {
      const label = shortCode || id.replace(/^PCC_BS/,'PCC-BS').replace(/^TREASURE_/,'AT').replace(/^EVENT_PACK_/,'EP').replace(/^RELEASE_EVENT_/,'RE-').replace(/^PROMO_JP$/,'EVT').replaceAll('_','-');
      printLabels.set(game+':'+id,label);
    }
    catalogLoader=createCatalogLoader(catalogData,loadCatalogFile,displayPrints);
    catalog.expansionNames=new Map(setLabels);
    for (const product of catalog.products) {
      const key=product.game+':'+product.id;
      const label=setLabels.get(key);
      catalog.expansionNames.set(key,label && label!==product.name ? label+' '+product.name : product.name);
    }
    cardsById=indexListPrints(catalog.cards);
    try { const saved = loadCollection(localStorage); collection = saved.collection; if (saved.needsMigration) persist(); }
    catch { toast('Preferiti non leggibili. Puoi ripristinare un backup.'); }
    globalThis.TCG_LIBRARIES.validate = validateLibrary;
    libraryStore = new globalThis.TCG_LIBRARIES.AccountLibraries({storage:localStorage,guestKey:STORAGE_KEY,empty:emptyLibrary,validate:globalThis.TCG_LIBRARIES.validate,
      onChange(value,{uid,loading}) {
        const changed = JSON.stringify(collection) !== JSON.stringify(value) || libraryLoading !== loading;
        collection = validateLibrary(value); libraryLoading = loading;
        accountCurrency=uid?(collection.currency||'EUR'):undefined;
        syncCurrency();
        restoreAccountPreferences(uid,loading);
        if (routeReady && changed) { render(); if (!$('#card-dialog').hidden) openCard(cardDialog.currentCardId,'refresh'); }
      },
      onStatus(message) { $('#library-status').textContent = message; $('#library-status').hidden = !message; },
    });
    libraryStore.switchAccount(null);
    if (pendingAccount?.uid) libraryStore.switchAccount(pendingAccount.uid,() => pendingAccount.connect(pendingAccount.uid));
    readRoute();
    routeReady = true;
  } catch (error) {
    showCatalogError(error);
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
