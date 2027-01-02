import {loadCatalog} from './catalog.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createContext,Script,runInContext} from 'node:vm';
import {parseHTML} from 'linkedom';

import {appSource as source} from './app-source.mjs';

test('La PWA lascia Cardmarket al browser e richiede Chrome solo per TCGplayer',async()=>{
  const {document,Event}=parseHTML('<dialog id="card-dialog"><a class="price-reference"><span>€</span></a></dialog>');
  const anchor=document.querySelector('a'),calls=[],navigator={userAgent:'Android'};
  let standalone=true;
  const context=createContext({document,URL,navigator,location:{assign:url=>calls.push(url)},
    matchMedia:q=>({matches:standalone && q==='(display-mode: standalone)'})});
  runInContext(await readFile(new URL('../public/card-extras.js',import.meta.url),'utf8'),context);
  function click(href,ctrlKey=false){
    anchor.href=href;
    const event=Object.assign(new Event('click',{bubbles:true,cancelable:true}),{button:0,ctrlKey});
    anchor.firstElementChild.dispatchEvent(event);
    assert.equal(anchor.href,href);
    return event.defaultPrevented;
  }
  const product='https://www.tcgplayer.com/product/123';
  assert.ok(!click('https://www.cardmarket.com/en/Pokemon/Products/Search?searchString=Mr.%20Mime&language=1'));
  assert.ok(!click('https://www.cardmarket.com/it/OnePiece/Products/Singles/Test'));
  assert.equal(calls.length,0);
  {
    const href=product;
    assert.ok(click(href));
    assert.equal(calls.pop(),href.replace('https:','intent:')+'#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(href)+';end');
  }
  assert.ok(!click(product,true));
  assert.ok(!click('https://www.cardmarket.com.example.org/test'));
  standalone=false;
  assert.ok(!click(product));
  standalone=true;navigator.userAgent='iPhone';
  assert.ok(!click(product));
  assert.equal(calls.length,0);
});

test('Removing all favorites preserves personal collections',()=>{
  const {document,context}=fixture();
  document.body.innerHTML='<form id="favorite-form"><div id="favorite-list-choices"></div></form><div id="favorite-dialog"></div>';
  document.querySelector('#favorite-dialog').close=()=>{};
  let saved;
  Object.assign(context,{$:s=>document.querySelector(s),$$:s=>[...document.querySelectorAll(s)],libraryLoading:false,pendingFavoriteId:'card',memberLists:()=>['list','owned'],personalLists:()=>[{id:'owned'}],saveCardMemberships:(id,before,after)=>saved=Array.from(after)});
  const start=source.indexOf("$('#favorite-form').addEventListener('submit'");
  new Script(source.slice(start,source.indexOf("document.addEventListener('focusin',event=>{",start))).runInContext(context);
  document.querySelector('#favorite-form').dispatchEvent(new document.defaultView.Event('submit',{cancelable:true}));
  assert.deepEqual(saved,['owned']);
});

test('Firebase Auth usa l’origine Hosting e il redirect nella web app installata',async()=>{
  const context=createContext({});
  new Script(await readFile(new URL('../public/auth.js',import.meta.url),'utf8')).runInContext(context);
  const environment=runInContext('googleAuthEnvironment',context);
  const web={protocol:'https:',hostname:'tcg-art-atlas.web.app'};
  assert.equal(environment(web,{matches:true},{}).domain,web.hostname);
  assert.equal(environment(web,{matches:true},{}).redirect,true);
  assert.equal(environment(web,{matches:false},{standalone:true}).redirect,true);
  assert.equal(environment(web,{matches:false},{}).redirect,false);
  assert.equal(environment({protocol:'https:',hostname:'elsewhere.invalid'},{matches:true},{}).redirect,false);
});

test('Scan usa codici e nomi per distinguere le stampe, conservando le alternative',async()=>{
  const context=createContext({});
  new Script(await readFile(new URL('../public/scan.js',import.meta.url),'utf8')).runInContext(context);
  const {scanCodes,scanMatches}=runInContext('({scanCodes,scanMatches})',context);
  assert.deepEqual(Array.from(scanCodes('Roronoa Zoro OP18 – 017','onepiece')),['OP18-17']);
  assert.deepEqual(Array.from(scanCodes('S/R BR p-100m @','onepiece')),['P-100']);
  assert.deepEqual(Array.from(scanCodes('p-:ooma @\np-r00m @','onepiece')),['P-100']);
  const cards=[{name:'Charmander',number:'004/102'},{name:'Pikachu',number:'004/102'},{name:'Pikachu',number:'060/198'}];
  assert.deepEqual(Array.from(scanMatches(cards,'Pikachu 004 / 102','pokemon',c=>c.number),c=>c.name),['Pikachu','Charmander','Pikachu']);
  assert.equal(scanMatches(cards,'060/198','pokemon',c=>c.number)[0],cards[2]);
});
function fixture(){
  const context=createContext({Intl,URL});new Script(source).runInContext(context);
  const {document}=parseHTML('<html><body></body></html>');context.document=document;
  return{context,document,api:runInContext('({markupNode,patchPopupContent,reconcileChildren,cardProductImages,cardDisplaySet,loadVisibleImages})',context)};
}

test('La ricerca ignora gli spazi ripetuti e lo spazio finale completa una parola',()=>{
  const {context,document}=fixture(),bind=runInContext('bindSearchInput',context),active=runInContext('activeSearchQuery',context),input=document.createElement('input'),state={query:''};let redraws=0;
  bind(input,state,'query',()=>redraws++);
  for(const [text,expected]of [[' a ',0],[' a b ',1],['ab',2],['AB ',3],['  AB   ',3],['a',4],['  ',4],['pk',5]]){
    input.value=text;input.dispatchEvent(new document.defaultView.Event('input'));assert.equal(redraws,expected,text);assert.equal(state.query,text);
  }
  assert.equal(active(' a '),'');assert.equal(active('  a b '),'a b ');
  const filter=runInContext('filterCards',context);
  const cards=['Mew','Ancient Mew','Mew-EX','Mewtwo','Smew'].map(name=>({id:name,name,game:'pokemon'}));
  const names=query=>Array.from(filter(cards,{game:'pokemon',query}),card=>card.name).sort();
  assert.deepEqual(names('Mew'),['Ancient Mew','Mew','Mew-EX','Mewtwo','Smew']);
  assert.deepEqual(names('Mew '),['Ancient Mew','Mew','Mew-EX']);
  assert.deepEqual(names('ancient mew '),['Ancient Mew']);
});

test('I crediti condivisi hanno sezioni individuali e Pikachu Project riunisce gli anni',()=>{
  const {context}=fixture(),index=runInContext('indexIllustrators',context),filter=runInContext('filterCards',context),credits=runInContext('illustratorCredits',context);
  const make=(id,name,game='pokemon')=>({id,game,name:id,code:id,illustrator:name,rarity:'Rare',artworkGroup:id,image:id,releaseDate:'2020-01-01'});
  const cards=[make('shared','Akira Egawa & Atsuko Nishida'),make('year1','2009 Pikachu Project'),make('year2','2010 Pikachu Project'),make('separate','Akira Egawa','onepiece')],artists=index(cards);
  assert.deepEqual(Array.from(artists,a=>a.name).sort(),['Akira Egawa','Atsuko Nishida','Pikachu Project']);
  for(const name of ['Akira Egawa','Atsuko Nishida'])assert.ok(filter(cards,{game:'all',illustrator:name}).some(c=>c.id==='shared'));
  assert.equal(filter(cards,{game:'all',illustrator:'Pikachu Project'}).length,2);
  assert.equal(filter(cards,{game:'all',illustrator:'2009 Pikachu Project'}).length,2);
  assert.equal(credits(cards[1].illustrator)[0],'2009 Pikachu Project','Il credito della singola carta conserva l’anno');
  assert.equal(filter(cards,{game:'all',onlyFavorites:true},['shared','separate']).length,2,'Le liste includono entrambi i giochi');
});

test('In un catalogo misto il numero usa la data per Pokémon e i prezzi mancanti vanno in fondo',()=>{
  const {context}=fixture();
  const {options,ordered,byPrice}=runInContext('({options:catalogSortOptions,ordered:orderedFilterCards,byPrice:sortByMarketPrice})',context);
  const recent={game:'pokemon',id:'pk-recent',releaseDate:'2024-01-01'},old={game:'pokemon',id:'pk-old',releaseDate:'2019-01-01'};
  const one={game:'onepiece',id:'op-1',code:'OP01-001'},two={game:'onepiece',id:'op-2',code:'OP01-002'};
  const cards=[two,recent,one,old],ids=cards=>Array.from(cards,card=>card.id);
  assert.ok(!options('pokemon').some(([value])=>value==='index'));
  assert.ok(options('pokemon').some(([value])=>value==='price'));
  assert.deepEqual(ids(ordered(cards,{game:'all',sort:'index'})),[old.id,recent.id,one.id,two.id]);
  assert.deepEqual(ids(ordered(cards,{game:'all',sort:'index-desc'})),[recent.id,old.id,two.id,one.id]);
  const price=card=>({[one.id]:2,[recent.id]:17,[old.id]:4})[card.id];
  assert.deepEqual(ids(byPrice(cards,'price',price)),[one.id,old.id,recent.id,two.id]);
  assert.deepEqual(ids(byPrice(cards,'price-desc',price)),[recent.id,old.id,one.id,two.id]);
});

test('La pagina preferiti mostra entrambi i giochi e distingue una lista vuota',()=>{
  const {context,document}=fixture();
  document.body.innerHTML='<div id="gallery"></div><div id="empty-state"></div><button id="reset-filters"></button>';
  const cards=['pokemon','onepiece'].map((game,index)=>({id:String(index),game,name:game,code:String(index),image:game+'.webp',artworkGroup:game})),favorites=['0','1'];
  Object.assign(context,{catalog:{cards},ownedFilters:{query:""},state:{view:'favorites',game:'pokemon'},galleryObserver:undefined,visibleCount:0,results:[],
    $:selector=>document.querySelector(selector),stopGalleryImages:()=>{},cardsById:new Map(cards.map(card=>[card.id,card])),libraryLoading:false,unavailableListCards:new Set(),activeList:()=>({favorites}),applyListChecks:ids=>new Set(ids),collectionRoute:()=>false,ownedView:()=>false,renderFilterChips:()=>{},syncBackToTop:()=>{}});
  new Script(source.slice(source.indexOf('function renderCardResults('),source.indexOf('function appendCardBatch('))+`function appendCardBatch(){document.querySelector('#gallery').replaceChildren(...results.map(card=>{const node=document.createElement('article');node.dataset.game=card.game;return node;}));}`).runInContext(context);
  for(const game of ['pokemon','onepiece']){
    context.state.game=game;runInContext('renderCardResults()',context);
    assert.deepEqual([...document.querySelectorAll('article')].map(node=>node.dataset.game).sort(),['onepiece','pokemon']);
    assert.equal(document.querySelector('#empty-state').hidden,true);
  }
  Object.assign(context,{icon:name=>'<svg data-name="'+name+'"></svg>',currencyIcon:()=>'dollar'});
  favorites.length=0;runInContext('renderCardResults()',context);
  assert.deepEqual([...document.querySelectorAll('#empty-state p')].map(node=>node.textContent.trim().replace(/\s+/g,' ')),['La lista è ancora vuota',"Aggiungile a questa lista dal bottone nelle anteprime e nelle sezioni delle carte tramite il simbolo"]);
  assert.ok(document.querySelector('#empty-state .action-example [data-name=plus]'));
  assert.ok(document.querySelector('#empty-state [data-name=heart]'));
  context.ownedView=()=>true;
  runInContext('renderCardResults()',context);
  assert.ok(document.querySelector('#empty-state [data-currency-icon] [data-name=dollar]'));
  assert.ok(document.querySelector('#empty-state [data-view=catalog]'));
});

test('La home è la destinazione iniziale e i collegamenti diretti conservano gioco e sezione',()=>{
  const {context}=fixture(),route=runInContext('routeSelection',context);
  assert.equal(route('').view,'home');assert.equal(route('#home','onepiece').view,'home');assert.equal(route('#home','onepiece').game,'onepiece');
  assert.equal(route('#catalogo/onepiece').view,'catalog');assert.equal(route('#catalogo/onepiece').game,'onepiece');
  assert.equal(route('#espansioni/pokemon').view,'expansions');assert.equal(route('#illustratore/REND').rawIllustrator,'REND');
  assert.equal(route('#illustratore/REND/onepiece','pokemon').game,'onepiece');
  assert.equal(route('#illustratore/REND','onepiece').game,'onepiece');
});

test('Cambiare gioco mantiene la sezione e aggiorna catalogo, espansioni e illustratori',()=>{
  const {context}=fixture(),change=runInContext('changeHeaderGame',context);
  for(const view of ['home','catalog','expansions','favorites','illustrators','illustrator']){
    const state={view,game:'pokemon',illustrator:'Akira Egawa',query:'Pikachu'},calls=[];
    change(state,'onepiece',{navigate:(...args)=>calls.push(args),syncHeader:game=>calls.push(['header',game])});
    if(['catalog','expansions','illustrators','illustrator'].includes(view)){
      assert.deepEqual(calls,[['header','onepiece'],[view,'onepiece']]);assert.equal(state.game,'pokemon','La navigazione salva i filtri prima di cambiare gioco');
    }else{
      assert.deepEqual(calls,[['header','onepiece']]);assert.equal(state.game,'onepiece');
    }
    assert.equal(state.view,view);assert.equal(state.illustrator,'Akira Egawa');assert.equal(state.query,'Pikachu');
  }
  const state={view:'catalog',game:'pokemon'};
  change(state,'pokemon',{navigate:()=>assert.fail('Nessuna navigazione selezionando il gioco già attivo'),syncHeader(){}});
});

test('All’avvio la rotta esplicita prevale sul gioco del dispositivo e le vecchie preferenze vengono recuperate',()=>{
  const {context}=fixture();
  const {savedDeviceGame,routeSelection,STORAGE_KEY,DEVICE_GAME_KEY}=runInContext('({savedDeviceGame,routeSelection,STORAGE_KEY,DEVICE_GAME_KEY})',context);
  const key=STORAGE_KEY+'.preferences.';
  const entries=new Map([[key+'a','{"game":"pokemon","savedAt":10}'],[key+'b','{"game":"onepiece","savedAt":20}'],[key+'c','corrotto']]);
  const storage={getItem:name=>entries.get(name),key:index=>[...entries.keys()][index],get length(){return entries.size;}};
  assert.equal(routeSelection('#home',savedDeviceGame(storage)).game,'onepiece');
  assert.equal(routeSelection('#catalogo/pokemon/BASE_SET',savedDeviceGame(storage)).game,'pokemon');
  entries.set(DEVICE_GAME_KEY,'pokemon');
  assert.equal(routeSelection('#home',savedDeviceGame(storage)).game,'pokemon');
});

test('Aprire il menu mobile non nasconde Altri filtri e non modifica il suo contenitore',()=>{
  const {context,document}=fixture();
  document.body.innerHTML='<header class="app-header"></header><details id="site-menu"></details><section id="filters"></section><section id="expansion-filters"></section><div class="catalog-toolbar"><input id="search"><button id="mobile-filter-toggle"></button></div><div id="mobile-filter-backdrop"></div>';
  document.querySelector('.app-header').getBoundingClientRect=()=>({bottom:72});
  const toggle=document.querySelector('#mobile-filter-toggle'),toolbar=toggle.parentNode;
  Object.assign(context,{$:selector=>document.querySelector(selector),state:{view:'catalog'},mobileFilterMedia:{matches:true},mobileFiltersOpen:false,closeFilterPanels:()=>{}});
  new Script(source.slice(source.indexOf('function currentFilterPanel('),source.indexOf('function toggleMobileFilters('))).runInContext(context);
  runInContext('syncMobileFilters()',context);assert.equal(toggle.hidden,false);
  document.querySelector('#site-menu').open=true;runInContext('setMobileFiltersOpen(false)',context);
  assert.equal(toggle.hidden,false);assert.equal(toggle.parentNode,toolbar);assert.equal(toolbar.children.length,2);
  assert.equal(document.querySelector('#filters').inert,true);assert.equal(document.querySelector('#mobile-filter-backdrop').hidden,true);
  let panelsClosed=false;
  context.closeFilterPanels=()=>{panelsClosed=true;};
  document.querySelector('#site-menu').open=false;runInContext('setMobileFiltersOpen(true)',context);
  assert.equal(panelsClosed,true);
  assert.equal(toggle.getAttribute('aria-expanded'),'true');assert.equal(document.querySelector('#filters').inert,false);
});

test('Il gesto verso il basso chiude i filtri solo iniziando in cima e fuori dalle opzioni',()=>{
  const {context,document}=fixture();
  document.body.innerHTML='<section id="filters"><div class="filter-options"></div></section>';
  const sheet=document.querySelector('#filters');
  let dismissed=0;
  Object.assign(context,{$:selector=>document.querySelector(selector),mobileFiltersOpen:true,dismissMobileFilters:()=>dismissed++});
  new Script(source.slice(source.indexOf('const filterSheet='),source.indexOf("$('#mobile-filter-close').addEventListener"))).runInContext(context);
  function swipe(top,dx,dy,target=sheet){
    sheet.scrollTop=top;
    const touch=(type,x,y)=>target.dispatchEvent(Object.assign(new document.defaultView.Event(type,{bubbles:true}),{
      touches:[{clientX:x,clientY:y}],changedTouches:[{clientX:x,clientY:y}]
    }));
    touch('touchstart',0,0);
    sheet.scrollTop=0;
    touch('touchmove',dx,dy);touch('touchend',dx,dy);
  }
  swipe(120,0,180);swipe(0,0,15);swipe(0,120,70);swipe(0,0,-80);
  swipe(0,0,100,sheet.firstElementChild);
  assert.equal(dismissed,0);
  swipe(0,8,90);
  assert.equal(dismissed,1);
});

test('Il caricamento dei collegamenti diretti è coperto prima dei CSS esterni e la home resta immediata',async()=>{
  const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8'),{document}=parseHTML(html);
  const bootstrap=document.querySelector('head script').textContent;
  for(const hash of ['#catalogo/pokemon','#espansioni/onepiece','#preferiti/pokemon']){
    const context=createContext({document,location:{hash}});new Script(bootstrap).runInContext(context);
    assert.equal(document.documentElement.dataset.appLoading,'true',hash);
  }
  delete document.documentElement.dataset.appLoading;
  new Script(bootstrap).runInContext(createContext({document,location:{hash:''}}));
  assert.equal(document.documentElement.dataset.appLoading,undefined);
  const critical=document.querySelector('head style');assert.ok(critical);
  assert.ok(html.indexOf('<style>')<html.indexOf('rel="stylesheet"'));
  assert.match(critical.textContent,/body>:not\(\.app-loading\):not\(noscript\).*visibility: hidden/);
  assert.ok(document.querySelector('.app-loading[role=status]'));
});

test('Il precaricamento della home è limitato, cancellabile e rispetta il risparmio dati',()=>{
  const {context}=fixture(),preload=runInContext('preloadHomeImages',context),created=[];
  const createImage=()=>{const image={removeAttribute(name){if(name==='src')this.cancelled=true;}};created.push(image);return image;};
  const stop=preload(['a.webp','b.webp','a.webp','c.webp','d.webp'],{createImage,connection:{effectiveType:'4g'}});
  assert.equal(created.length,2);assert.equal(created[0].fetchPriority,'low');created[0].onload();assert.equal(created.length,3);assert.equal(created[2].src,'c.webp');
  stop();assert.equal(created.length,3);assert.equal(created[1].cancelled,true);assert.equal(created[2].cancelled,true);assert.equal(created[1].onload,null);
  for(const connection of[{saveData:true},{effectiveType:'2g'},{effectiveType:'slow-2g'}])preload(['e.webp'],{connection,createImage:()=>{throw Error('Scaricamento non richiesto');}});
});

test('Una scansione aggiornata cambia cache senza cambiare ID e percorso della carta',async()=>{
  const {context}=fixture(),url=runInContext('imageAssetURL',context);
  assert.equal(url('cards/a.webp','https://example.test/'),'https://example.test/cards/a.webp?v=webp82');
  assert.equal(url('cards/a.webp','https://example.test/','updated'),'https://example.test/cards/a.webp?v=updated-webp82');
  const catalog=await loadCatalog(),card=catalog.cards.find(c=>c.id==='pk-cc_gym-series-three-028');
  assert.equal(card.printedNumber,'028/132');assert.equal(card.image,'cards/pokemon/GYM_SERIES_THREE/028.webp');assert.ok(card.imageRevision);assert.match(card.imageSource,/714565/);
  await import('../public/review-notes.js');
  const rendered={...card,image:url(card.image,'https://example.test/',card.imageRevision)};
  const note=globalThis.TCG_REVIEW_NOTES.createObservation({cards:[rendered],sets:catalog.sets,products:catalog.products},{cardId:card.id,setId:card.setId,productId:'cc_gym-series-three',language:'en',text:'Osservazione simulata',id:'11111111-1111-4111-8111-111111111111'});
  assert.equal(note.image,card.image,'Le segnalazioni conservano il percorso canonico, senza parametri di cache');
});

test('I prezzi preferiscono minimo e Trend, poi la media più recente, senza mescolare stampe o lingue',async()=>{
  const {context,document}=fixture(),quote=runInContext('cardmarketQuote',context);
  const card={id:'chopper',game:'onepiece',code:'OP18-010'},entry={cardId:card.id,productId:'OP18',language:'ja',idProduct:926606,trend:10,low:9,avg1:8,avg7:7,avg30:6,avg:5};
  const data={createdAt:'2026-12-03T02:00:00Z',entries:[entry]};
  const expected=[['low','€ 9,00'],['trend','€ 10,00'],['avg1','€ 8,00'],['avg7','€ 7,00'],['avg30','€ 6,00'],['avg','€ 5,00']];
  for(const [metric,price]of expected){const actual=quote(data,card,'OP18','ja');assert.equal(actual.metric,metric);assert.equal(actual.price,price);assert.equal(actual.hasTrend,entry.trend>0);assert.ok(actual.url.endsWith('idProduct=926606&language=7'));entry[metric]=null;}
  assert.equal(quote(data,card,'OP18','ja').price,'N.D.');
  for(const invalid of [0,-1,NaN,Infinity,'0.02']){for(const [field]of expected)entry[field]=invalid;assert.equal(quote(data,card,'OP18','ja').metric,null);}
  Object.assign(entry,{trend:null,low:null,avg1:0.02,avg7:0.03,avg30:0.04,avg:0.05});
  for(const [other,product,language]of [[{...card,id:'other'},'OP18','ja'],[card,'OP17','ja'],[card,'OP18','en']]){const unmatched=quote(data,other,product,language);assert.equal(unmatched.matched,false);assert.equal(unmatched.price,'N.D.');}
  document.body.innerHTML='<div id="price"></div>';
  Object.assign(context,{loadCardmarketPrices:async()=>data,esc:v=>String(v),shortDateLabel:v=>v,languageName:v=>v,icon:()=>'<svg></svg>'});
  new Script(source.slice(source.indexOf('async function renderCardmarketPrice('),source.indexOf('function toast('))).runInContext(context);
  await runInContext('renderCardmarketPrice',context)(document.querySelector('#price'),[{...card,productId:'OP18'}],'ja');
  assert.equal(document.querySelector('.price-kind'),null,'Il valore non mostra più etichette min./media');
  assert.match(document.querySelector('.price-reference').textContent,/0,02/);
  assert.match(document.querySelector('a').title,/Media di vendita di 1 giorno/);
  entry.sourceName='ADV Expansion Pack';
  await runInContext('renderCardmarketPrice',context)(document.querySelector('#price'),[{...card,productId:'OP18'}],'ja');
  assert.match(document.querySelector('a').title,/ADV Expansion Pack/);assert.match(document.querySelector('a').getAttribute('aria-label'),/ADV Expansion Pack/);
});

test('I filtri delle immagini rispettano la lingua della stampa e raggruppano le ristampe per artwork',()=>{
  const {context}=fixture();
  const api=runInContext('({filterCards,visibleCardResults,defaultCatalogFilters,hasCatalogFilters})',context);
  for(const game of ['pokemon','onepiece']){
    const filters={game,...api.defaultCatalogFilters(game)};
    const card={game,id:'base',name:'A',code:'001',setId:'A',image:'en',imageLanguage:'en',imageVersions:[{image:'en',language:'en'},{image:'ja',language:'ja'}],productVersions:[{productId:'A',languages:['en','ja']}]};
    const cards=[card,{...card,id:'second',artworkGroup:'other',image:'other',imageVersions:[{image:'other',language:'en'}],isAlternative:true},
      {...card,id:'limited',productVersions:[{productId:'B',languages:['en']}]}];
    if(game==='onepiece')for(const c of cards)c.artVersion=c.isAlternative?2:1;
    assert.equal(api.hasCatalogFilters(filters),false);
    filters.imageLanguages=['ja'];
    assert.equal(api.hasCatalogFilters(filters),true);
    assert.deepEqual(Array.from(api.filterCards(cards,filters),c=>c.id),['base']);
    filters.imageLanguages=['en'];
    assert.equal(api.visibleCardResults(api.filterCards(cards,filters),filters.art).length,game==='onepiece'?1:2);
    filters.art='all';
    assert.equal(api.visibleCardResults(api.filterCards(cards,filters),filters.art).length,2);
  }
});

test('Il filtro OP18 non promuove le alternative di Loki ad artwork standard',async()=>{
  const {context}=fixture(),catalog=await loadCatalog();
  const filter=runInContext('filterCards',context),cards=catalog.cards.filter(card=>card.game==='onepiece');
  const standard=filter(cards,{game:'onepiece',art:'standard'}),standardIds=new Set(standard.map(card=>card.id));
  const selected=filter(cards,{game:'onepiece',art:'standard',sets:['onepiece:OP18']});
  assert.ok(standardIds.has('op-OP17-119'));assert.ok(selected.filter(card=>card.category!=='DON!!').every(card=>standardIds.has(card.id)));
  for(const id of ['op-OP17-119_p2','op-TCG712889']){assert.ok(!selected.some(card=>card.id===id));assert.ok(filter(cards,{game:'onepiece',art:'all',sets:['onepiece:OP18']}).some(card=>card.id===id));}
});

test('Gli artwork DON!! restano separati anche nel catalogo standard e nei filtri espansione',async()=>{
  const {context}=fixture(),catalog=await loadCatalog();
  const api=runInContext('({cardArtworkKey,filterCards,visibleCardResults,cardPopupVersions})',context),cards=catalog.cards.filter(card=>card.game==='onepiece'&&card.category==='DON!!'),byId=new Map(cards.map(card=>[card.id,card]));
  assert.equal(api.filterCards(cards,{game:'onepiece',art:'all'}).length,0,'I DON richiedono il filtro Tipo');
  assert.equal(api.filterCards(cards,{game:'onepiece',onlyFavorites:true},[cards[0].id]).length,1,'I preferiti conservano i DON salvati');
  const filtered=api.filterCards(cards,{game:'onepiece',art:'standard',categories:['DON!!']}),tiles=api.visibleCardResults(filtered,'standard');
  assert.equal(tiles.length,new Set(cards.map(api.cardArtworkKey)).size);
  for(const setId of ['OP01','OP14','OP17','PRB01','PRB02']){
    const selected=api.visibleCardResults(api.filterCards(cards,{game:'onepiece',art:'standard',categories:['DON!!'],sets:['onepiece:'+setId]}),'standard');
    assert.ok(selected.length>0);assert.ok(selected.every(card=>card.setIds.includes(setId)));
    assert.equal(selected.length,new Set(cards.filter(card=>card.setIds.includes(setId)).map(api.cardArtworkKey)).size);
  }
  assert.notEqual(api.cardArtworkKey(byId.get('op-don-712749')),api.cardArtworkKey(byId.get('op-don-712750')));
  const plain=api.cardPopupVersions(cards,byId.get('op-don-549342'),catalog.sets,catalog.products);
  assert.deepEqual([...new Set(plain.map(card=>card.id))],['op-don-549342']);
  assert.notEqual(api.cardArtworkKey(byId.get('op-TCG434340')),api.cardArtworkKey(byId.get('op-don-549342')),'La stessa immagine in prodotti distinti non unisce i DON');
  const winner=api.cardPopupVersions(cards,byId.get('op-TCG483145'),catalog.sets,catalog.products);
  assert.deepEqual([...new Set(winner.map(card=>card.id))].sort(),['op-TCG483145','op-TCG483146']);
  assert.ok(api.visibleCardResults(api.filterCards(cards,{game:'onepiece',art:'standard',categories:['DON!!'],sets:['onepiece:DON_CARDS']}),'standard').some(card=>card.id==='op-TCG482236'),'La finitura oro resta raggiungibile quando si filtra la sua provenienza');
});

test('Promo, Event Pack e Best Selection mantengono le stampe dei rispettivi prodotti',async()=>{
  const {cards,sets}=await loadCatalog();
  const {context}=fixture();
  const api=runInContext('({filterCards,catalogSetSelections})',context);
  assert.ok(sets.every(set=>set.image));
  const op=cards.filter(c=>c.game==='onepiece');
  for(const set of sets.filter(s=>s.subgroups)){
    const filter=id=>api.filterCards(op,{game:'onepiece',art:'all',sets:api.catalogSetSelections('onepiece',id,sets)});
    const parent=filter(set.id);
    let count=0;
    for(const id of Object.keys(set.subgroups)){
      const group=filter(id);
      assert.ok(group.length && group.every(c=>c.productVersions[0].productId===id));
      count+=group.length;
    }
    assert.equal(parent.length,count);
  }
  const promo=op.filter(c=>c.setIds.includes('P'));
  assert.ok(promo.length && promo.every(c=>/^P-\d+$/.test(c.code)));
  assert.equal(op.find(c=>c.id==='op-TCG539174').setId,'EVENT_PACK');
  assert.equal(op.filter(c=>c.code==='P-115' && c.setId==='RELEASE_EVENT').length,2);
  assert.ok(op.filter(c=>c.setId==='RELEASE_EVENT').every(c=>!c.variantLabel.includes('(')));
  for(let n=1;n<=6;n++){
    const volume=op.filter(c=>c.setId==='PCC_BS'+n);
    assert.equal(volume.length,12);
    assert.equal(new Set(volume.map(c=>c.code)).size,12);
    assert.ok(volume.every(c=>c.imageVersions.some(v=>v.language==='en')));
  }
});

test('Le espansioni terminano con i DON!! e affiancano i bordi dello stesso prodotto',async()=>{
  const {context}=fixture(),catalog=await loadCatalog();
  const {filterCards,visibleCardResults,withDonLast}=runInContext('({filterCards,visibleCardResults,withDonLast})',context);
  const cards=catalog.cards.filter(c=>c.game==='onepiece');
  const isDon=c=>c.category==='DON!!', dons=cards.filter(isDon);
  const filters={game:'onepiece',art:'all',categories:[]};
  for (const setId of new Set(dons.map(c=>c.setId))) {
    const selected={...filters,sets:['onepiece:'+setId]};
    const expected=dons.filter(c=>c.setId===setId);
    for (const sort of ['recent','index-desc','name']) {
      const results=visibleCardResults(filterCards(cards,{...selected,sort}),'all');
      const tail=results.slice(results.findIndex(isDon));
      assert.ok(tail.length && tail.every(c=>isDon(c) && c.setId===setId),setId);
      assert.deepEqual(new Set(tail.map(c=>c.image)),new Set(expected.map(c=>c.image)),setId);
      const seen=new Set();
      for (const [i,card] of tail.entries()) {
        if (seen.has(card.artworkGroup)) assert.equal(tail[i-1].artworkGroup,card.artworkGroup);
        seen.add(card.artworkGroup);
      }
    }
  }
  const op18={...filters,sets:['onepiece:OP18']};
  assert.equal(filterCards(cards,op18).filter(isDon).length,2);
  assert.equal(filterCards(cards,{...op18,categories:['LEADER']}).filter(isDon).length,0);
  assert.equal(filterCards(cards,{...op18,traits:['Red']}).filter(isDon).length,0);
  assert.equal(filterCards(cards,{...op18,rarities:['R']}).filter(isDon).length,0);
  const [plain,gold]=dons.filter(c=>c.setId==='OP18');
  const different={...plain,setId:'OP17',productVersions:[{productId:'OP17'}]};
  const normal=cards.find(c=>!isDon(c));
  assert.deepEqual([...withDonLast([plain,different,normal,gold])],[normal,plain,gold,different]);
});

test('Jungle e Fossil hanno scansioni distinte e Pidgeot mostra il numero della lingua scelta',async()=>{
  const {context}=fixture(),catalog=await loadCatalog();
  const {localizedPrint,cardPrintCode,printScope}=runInContext('({localizedPrint,cardPrintCode,printScope})',context);
  for (const id of ['JUNGLE','FOSSIL']) {
    const cards=catalog.cards.filter(c=>c.setId===id && c.imageLanguage==='en');
    assert.equal(new Set(cards.map(c=>c.image)).size,cards.length);
  }
  const jp=catalog.cards.find(c=>c.id==='pk-jp-PMCG2-no-018');
  const en=localizedPrint(catalog.cards,jp,jp.imageVersions.find(v=>v.language==='en'));
  assert.equal(cardPrintCode(en),'#8/64');
  assert.equal(printScope(en),'JUNGLE');
  assert.equal(cardPrintCode(jp),'#No. 018');
  assert.equal(en.marketLinks.en,'https://www.cardmarket.com/en/Pokemon/Products/Singles/Jungle/Pidgeot-V1-JU8');
  const scyther=catalog.cards.find(c=>c.id==='pk-jp_incandescent-arcana-001');
  const view=scyther.imageVersions.find(v=>v.language==='en');
  const translated=localizedPrint(catalog.cards,scyther,view);
  assert.equal(cardPrintCode(translated),'#006/159');
  assert.equal(translated.id,'pk-cc_crown-zenith-006');
  assert.equal(translated.regionalSourceId,scyther.id);
  assert.equal(translated.image,view.image);
  assert.equal(cardPrintCode(scyther),'#001/068');
  const magmortar=catalog.cards.find(c=>c.id==='pk-jp_dragon-blade-008');
  const english=localizedPrint(catalog.cards,magmortar,magmortar.imageVersions.find(v=>v.language==='en'));
  assert.equal(cardPrintCode(english),'#21/124');
  assert.equal(cardPrintCode(localizedPrint(catalog.cards,english,english.imageVersions.find(v=>v.language==='ja'))),'#008/050');
});

test('Luffy P-080 Fest 24-25 ha un’unica variante con due lingue',async()=>{
  const {context}=fixture(),catalog=await loadCatalog();
  const api=runInContext('({catalogPrints,cardPopupVersions,selectPopupVersion})',context);
  const products=new Map(catalog.products.map(p=>[p.game+':'+p.id,p]));
  const cards=catalog.cards.filter(c=>c.code==='P-080').flatMap(c=>api.catalogPrints(c,products));
  const versions=api.cardPopupVersions(cards,cards[0],catalog.sets,catalog.products);
  const en=api.selectPopupVersion(versions,'op-TCG580056'),ja=api.selectPopupVersion(versions,'op-complete-ja-P-080');
  assert.equal(en.versionKey,ja.versionKey);
  assert.equal(ja.id,'op-complete-ja-P-080');
  assert.deepEqual(Array.from(en.imageVersions,i=>i.language).sort(),['en','ja']);
});

test('Teach OP09-093 conserva le ristampe e unisce le promo regionali per lingua',async()=>{
  const {context}=fixture(),catalog=await loadCatalog();
  const api=runInContext('({catalogPrints,cardPopupVersions,visibleCardResults,selectPopupVersion})',context);
  const products=new Map(catalog.products.map(p=>[p.game+':'+p.id,p]));
  const cards=catalog.cards.filter(c=>c.code==='OP09-093').flatMap(c=>api.catalogPrints(c,products));
  const versions=api.cardPopupVersions(cards,cards[0],catalog.sets,catalog.products);
  assert.equal(api.visibleCardResults(cards,'all').length,8);
  assert.equal(versions.length,8);
  for(const v of versions)assert.deepEqual(Array.from(v.imageVersions,i=>i.language).sort(),['en','ja']);
  for(const [en,ja] of [['op-TCG635478','op-complete-ja-OP09-093_p6'],['op-TCG646572','op-reference-081cd748c3f8']]){
    const first=api.selectPopupVersion(versions,en),second=api.selectPopupVersion(versions,ja);
    assert.equal(first.versionKey,second.versionKey);
    assert.equal(second.id,ja);
    assert.equal(second.productId,ja.endsWith('_p6')?'OTHER':'OP12');
  }
});

test('Apoo distingue le espansioni, riusa la scansione e mantiene i prezzi per lingua',async()=>{
  const {context}=fixture(),catalog=await loadCatalog();
  const api=runInContext('({catalogPrints,cardPopupVersions,visibleCardResults,cardmarketQuote})',context);
  const products=new Map(catalog.products.map(p=>[p.game+':'+p.id,p]));
  const cards=catalog.cards.filter(c=>c.code==='EB01-015').flatMap(c=>api.catalogPrints(c,products));
  const tiles=api.visibleCardResults(cards,'all');
  const versions=api.cardPopupVersions(cards,cards[0],catalog.sets,catalog.products);
  assert.equal(tiles.length,8);
  assert.equal(versions.length,8);
  const base=tiles.find(c=>c.setId==='EB01'),deck=tiles.find(c=>c.setId==='ST24');
  assert.notEqual(base.id,deck.id);
  assert.equal(base.image,deck.image);
  const guide=JSON.parse(await readFile(new URL('../public/cardmarket-prices.json',import.meta.url),'utf8'));
  assert.equal(api.cardmarketQuote(guide,deck,'ST24','ja').idProduct,850750);
  assert.equal(api.cardmarketQuote(guide,base,'EB01','ja').idProduct,754154);
  const regular=versions.filter(v=>['EB01','PRB02','ST24'].includes(v.productId));
  assert.equal(regular.length,4);
  for(const v of regular)assert.deepEqual(Array.from(v.imageVersions,i=>i.language).sort(),['en','ja']);
});

test('Ivankov riunisce le traduzioni senza confondere full art, cornici e ristampe',async()=>{
  const {context}=fixture(),catalog=await loadCatalog(),api=runInContext('({cardPopupVersions,selectPopupVersion,visibleCardResults})',context),cards=catalog.cards.filter(c=>c.game==='onepiece'&&c.code==='OP06-003');
  const versions=api.cardPopupVersions(cards,cards[0],catalog.sets,catalog.products);
  for(const ids of [['op-complete-en-OP06-003_p2','op-complete-ja-OP06-003_p1'],['op-OP06-003_p3','op-TCG593483','op-complete-ja-OP06-003_p2']]){
    const matching=versions.filter(v=>v.languagePrints.some(p=>ids.includes(p.id)));
    assert.equal(matching.length,1);assert.equal(matching[0].productId,'PRB01');
    assert.deepEqual(Array.from(matching[0].imageVersions,v=>v.language).sort(),['en','ja']);
    for(const id of ids)assert.equal(api.selectPopupVersion(versions,id,'PRB01').id,id,'Ogni ID salvato resta selezionabile');
    assert.equal(api.visibleCardResults(cards.filter(c=>ids.includes(c.id)),'all').length,1);
  }
  assert.ok(versions.some(v=>v.id==='op-TCG541722'&&v.productId==='OP06_RELEASE'));
  assert.ok(versions.some(v=>v.id==='op-complete-en-OP06-003_r1'&&v.imageVersions.length===1));
});

test('I DON mostrano la provenienza e soltanto varianti di bordo visibili',async()=>{
  const {context}=fixture(),catalog=await loadCatalog(),api=runInContext('({cardPopupVersions,cardArtworkKey,cardRarities,donProvenanceLabel})',context),cards=catalog.cards.filter(c=>c.game==='onepiece'&&c.category==='DON!!');
  assert.ok(cards.every(c=>!Object.hasOwn(c,'rarity')&&!Object.hasOwn(c,'colors')&&api.cardRarities(c).length===0));
  for(const product of ['PRB01','PRB02']){
    const golds=cards.filter(c=>c.setId===product&&c.finishes?.includes('gold'));
    assert.equal(golds.length,30);
    for(const gold of golds){
      const versions=api.cardPopupVersions(cards,gold,catalog.sets,catalog.products),base=cards.find(c=>!c.isAlternative&&api.cardArtworkKey(c)===api.cardArtworkKey(gold));
      assert.ok(base);assert.equal(versions.length,2,'Nessuna anteprima separata per normale/foil');
      assert.equal(api.donProvenanceLabel(gold,product,catalog.products),product);
      assert.ok(versions.every(v=>v.productId===product));
    }
  }
  assert.equal(api.donProvenanceLabel(cards.find(c=>c.id==='op-don-EB02'),'EB02',catalog.products),'EB02');
  assert.equal(api.donProvenanceLabel(cards.find(c=>c.id==='op-TCG561656'),'P',catalog.products),'2023 World Championship Finals');
  for(const card of cards.filter(c=>/^DP\d{2}$/.test(c.productVersions[0].productId))){
    const product=catalog.products.find(p=>p.game==='onepiece'&&p.id===card.productVersions[0].productId);
    assert.ok(product.releaseDates.en);assert.equal(card.releaseDate,product.releaseDates.en);
    assert.equal(api.donProvenanceLabel(card,'DOUBLE_PACKS',catalog.products),product.id);
  }
});

test('Le raccolte One Piece mostrano le provenienze specifiche senza perdere ristampe e collegamenti ai set',()=>{
  const {context}=fixture(),api=runInContext('({cardPopupVersions,popupExpansionReferences,popupExpansionLabel})',context);
  const product={id:'OTHER',setId:'OTHER',game:'onepiece',name:'Carte da prodotti speciali',collection:true};
  const event={id:'PROMO_JP',setId:'P',game:'onepiece',name:'Carte da eventi e campagne',collection:true};
  const base={game:'onepiece',name:'Luffy',code:'P-001',setId:'OTHER',image:'same.webp',imageLanguage:'en',productVersions:[{productId:'OTHER',setId:'OTHER',languages:['en']}]};
  const cards=[{...base,id:'a',variantLabel:'Carte da prodotti speciali · Premium Card Collection -25th Edition-'},{...base,id:'b',variantLabel:'GIFT COLLECTION 2023 [GC-01]'}];
  const versions=api.cardPopupVersions(cards,cards[0],[product],[product]),refs=api.popupExpansionReferences(versions[0]);
  assert.equal(refs.length,1);assert.equal(versions.length,2);
  assert.ok(versions.every(version=>api.popupExpansionLabel(version,product)===product.name));
  assert.deepEqual(Array.from(versions,version=>version.provenanceLabel),['Premium Card Collection -25th Edition-','GIFT COLLECTION 2023 [GC-01]']);
  assert.ok(refs.every(ref=>ref.productId==='OTHER'&&ref.setId==='OTHER'),'I link continuano ad aprire il set corretto');
  const campaign={...base,id:'c',setId:'P',variantLabel:'Carte da eventi o campagne · Championship 2026 [Winner]',productVersions:[{productId:'PROMO_JP',setId:'P',languages:['en']}]};
  const variant=api.cardPopupVersions([campaign],campaign,[event],[event])[0];
  assert.equal(api.popupExpansionLabel(variant,event),event.name);
  assert.equal(variant.provenanceLabel,'Championship 2026 [Winner]');
  const regular={id:'OP18',game:'onepiece',name:'The Dominance Of God'};
  assert.equal(api.popupExpansionLabel({product:regular},regular),'[OP18] The Dominance Of God');
});

test('Un caricamento concorrente non invalida l’indirizzo delle carte senza varianti',()=>{
  const {document,api}=fixture();document.body.innerHTML='<div class="detail-art"><img data-src="cards/onepiece/ST35/ST35_003.webp"></div>';
  const observers=[];class Observer{constructor(callback){this.callback=callback;observers.push(this);}observe(image){this.image=image;}unobserve(){}disconnect(){}}
  const image=document.querySelector('img'),stops=[api.loadVisibleImages(document.body,{Observer}),api.loadVisibleImages(document.body,{Observer})];
  for(const observer of observers)observer.callback([{target:image,isIntersecting:true}]);
  assert.equal(image.getAttribute('src'),'cards/onepiece/ST35/ST35_003.webp');
  image.dispatchEvent(new document.defaultView.Event('load'));
  assert.equal(image.classList.contains('image-pending'),false);assert.equal(image.classList.contains('image-error'),false);
  assert.doesNotThrow(()=>api.loadVisibleImages(document.querySelector('.detail-variants'))());
  stops.forEach(stop=>stop());
});

test('Ordina per priorità di attivazione, poi conserva le parità del criterio classico',()=>{
  const {context}=fixture();
  const order=runInContext('orderByFacets',context);
  const cards=['a','b','c','d'].map((id,i)=>({id,game:'onepiece',name:id,category:i===2?'EVENT':'CHARACTER',rarity:i===1?'C':'R'}));
  const primary={key:'rarities',values:['C','R'],descending:true};
  const secondary={key:'categories',values:['EVENT','CHARACTER']};
  assert.equal(order(cards,[primary,secondary]).map(c=>c.id).join(''),'cadb');
  primary.descending=false;
  assert.equal(order(cards,[primary,secondary]).map(c=>c.id).join(''),'bcad');
  assert.equal(order(cards,[secondary,primary]).map(c=>c.id).join(''),'cbad');
  assert.equal(cards.map(c=>c.id).join(''),'abcd');
});
test('La scheda Pokémon unisce effetti identici, distingue le ristampe modificate e mantiene gli artwork',()=>{
  const {context}=fixture();
  context.PK_EFFECT_GROUPS=[['pokemon:first','pokemon:second']];
  context.PK_EFFECT_OVERRIDES={changed:'pokemon:first#1'};
  const api=runInContext('({cardVariants,visibleCardResults,filterCardProjection})',context);
  const cards=['first','second','first'].map((artworkGroup,i)=>({game:'pokemon',id:['one','two','changed'][i],setId:String(i),artworkGroup,image:artworkGroup,imageLanguage:'en'}));
  assert.equal(api.cardVariants(cards,cards[0]).length,2);
  assert.equal(api.visibleCardResults(cards,'standard').length,2);
  assert.equal(api.visibleCardResults(cards.map(api.filterCardProjection),'standard').length,2);
  assert.equal(api.visibleCardResults(cards,'all',['en']).length,3);
  const codes=cards.map(card=>({...card,code:card.artworkGroup,artworkGroup:undefined}));
  assert.equal(api.visibleCardResults(codes,'standard').length,2);
  assert.equal(api.visibleCardResults(codes.map(api.filterCardProjection),'standard').length,2);
});
test('Il filtro espansione conserva il nome e i pulsanti indicano la selezione',()=>{
  const {document,context}=fixture();
  document.body.innerHTML='<details id="set-filter"><summary><span class="filter-value"></span></summary><label><input value="chosen"><span>Romance Dawn · OP01</span></label></details><button data-facet="traits" value="Black"></button>';
  Object.assign(context,{state:{game:'onepiece',sets:['chosen'],traits:['Black']},$: (s,root=document)=>root.querySelector(s),$$:(s,root=document)=>[...root.querySelectorAll(s)]});
  context.groupedSets=new Map();
  new Script(source.slice(source.indexOf('function syncFilters()'),source.indexOf('const desktopFilters'))).runInContext(context);
  runInContext('syncFilters()',context);
  assert.equal(document.querySelector('.filter-value').textContent,'Romance Dawn · OP01');
  assert.equal(document.querySelector('button').getAttribute('aria-pressed'),'true');
  context.state.traits=[];runInContext('syncFilters()',context);
  assert.equal(document.querySelector('button').getAttribute('aria-pressed'),'false');
});

test('La prima apertura di ogni filtro posiziona solo il menu e conserva tutte le immagini della galleria',()=>{
  const {document,context}=fixture(),ids=['set-filter','category-filter','rarity-filter','type-filter'];
  document.body.innerHTML='<header class="app-header"></header><section id="filters"><button id="mobile-filter-close"></button>'+ids.map(id=>`<details class="multi-filter" id="${id}"><summary><span class="filter-value">Ogni</span></summary><div class="filter-options"><input></div></details>`).join('')+'</section><div id="gallery"><article><img src="loaded.webp"></article></div>';
  const gallery=document.querySelector('#gallery'),tile=gallery.firstElementChild,image=tile.firstElementChild;
  Object.assign(context,{$:(s,root=document)=>root.querySelector(s),$$:(s,root=document)=>[...root.querySelectorAll(s)],mobileFilterMedia:{matches:false},window:{innerHeight:900},innerHeight:900,closeChoicePanels(){},render(){throw Error('Non ridisegnare la pagina');},renderCardResults(){throw Error('Non ridisegnare le carte');}});
  for(const node of document.querySelectorAll('.multi-filter,.filter-value'))node.getBoundingClientRect=()=>({left:20,top:100,bottom:132,width:160});
  document.querySelector('.app-header').getBoundingClientRect=()=>({bottom:40});
  document.querySelector('#mobile-filter-close').getBoundingClientRect=()=>({left:145,top:50,bottom:90});
  for(const filter of document.querySelectorAll('.multi-filter'))Object.defineProperty(filter,'open',{get:()=>filter.hasAttribute('open'),set:open=>open?filter.setAttribute('open',''):filter.removeAttribute('open')});
  const menuHelpers=source.slice(source.indexOf('function dismissFilterPopover('),source.indexOf('function closeChoicePanels('));
  const filters=source.slice(source.indexOf('function closeFilterPanels('),source.indexOf("document.addEventListener('click', event => {\n  if (!event.target.closest('.multi-filter"));
  new Script(menuHelpers+filters).runInContext(context);
  for(const mobile of [false,true])for(const id of ids){
    context.mobileFilterMedia.matches=mobile;const filter=document.getElementById(id);filter.open=false;
    filter.querySelector('summary').dispatchEvent(new document.defaultView.Event('click',{bubbles:true}));
    assert.equal(filter.open,false);assert.equal(filter.querySelector('.filter-options').style.position,mobile?'absolute':'fixed','Il menu va posizionato prima dell’apertura nativa');
    filter.open=true;filter.dispatchEvent(new document.defaultView.Event('toggle'));
    assert.equal(document.querySelector('#gallery'),gallery);assert.equal(gallery.firstElementChild,tile);assert.equal(tile.firstElementChild,image);assert.equal(image.getAttribute('src'),'loaded.webp');assert.equal(image.className,'');
    assert.equal(document.querySelectorAll('.multi-filter[open]').length,1);
  }
  const filter=document.querySelector('#set-filter'), panel=filter.querySelector('.filter-options');
  let visible=false;
  panel.matches=selector=>selector===':popover-open' && visible;
  panel.showPopover=()=>{visible=true;};
  Object.defineProperty(panel,'scrollHeight',{value:230});
  panel.hidePopover=()=>{visible=false;};
  filter.querySelector('summary').dispatchEvent(new document.defaultView.Event('click',{bubbles:true}));
  assert.equal(panel.getAttribute('popover'),'manual','La tendina è nascosta prima del toggle nativo');
  assert.equal(visible,false);
  filter.open=true;filter.dispatchEvent(new document.defaultView.Event('toggle'));
  assert.equal(panel.style.top,'137px');
  assert.equal(panel.style.bottom,'auto');
  assert.equal(panel.style.width,'160px');
  filter.querySelector('.filter-value').getBoundingClientRect=()=>({left:20,top:800,bottom:832,width:160});
  context.positionFilterPanel(filter);
  assert.equal(panel.style.top,'auto');
  assert.equal(panel.style.bottom,'105px');
  assert.equal(visible,true);
  filter.open=false;filter.dispatchEvent(new document.defaultView.Event('toggle'));
  assert.equal(visible,false);
});

test('Il dialogo di acquisto consente di salvare senza spesa e usa un menu della larghezza del pulsante',async()=>{
  const {context,document}=fixture();
  const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  document.body.innerHTML='<header class="app-header"></header>'+html.match(/<dialog id="purchase-dialog"[\s\S]*?<\/dialog>/)[0];
  const $=s=>document.querySelector(s),select=$('#purchase-list'),input=$('#owned-amount'),form=$('#owned-purchase-form');
  const list={id:'test',name:'Test',favorites:[]};
  select.innerHTML='<option value="test" selected>Test</option>';
  assert.equal(input.hasAttribute('required'),false);
  const dialog=$('#purchase-dialog');
  Object.assign(dialog.dataset,{owner:'user',card:'free',language:'en',product:'OP18'});
  dialog.close=()=>{};
  let saved;
  Object.assign(context,{$,personalLists:()=>[list],memberLists:()=>[],libraryLoading:false,libraryStore:{scope:{uid:'user'}},
    saveCardMemberships:(id,previous,next,purchase)=>{saved=purchase;},innerHeight:780,mobileFilterMedia:{matches:false},closeFilterPanels(){}});
  const section=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
  new Script(section('function purchaseEuros(', 'function syncCurrency(')+section('function syncPurchaseDialog()', 'function openPurchaseDialog(')+
    section("$('#purchase-list').addEventListener","$('#favorite-form').addEventListener")+
    section('function openChoicePanel(choice)', 'for (const id of')).runInContext(context);
  context.syncPurchaseDialog();
  assert.equal($('#owned-save').disabled,false);
  form.dispatchEvent(new document.defaultView.Event('submit'));
  assert.equal(saved.amount,0);
  assert.equal(saved.listId,'test');
  input.dataset.rate='1.25';
  input.value='12,50';
  assert.equal(context.purchaseEuros(input),10);
  input.value='1,001';context.syncPurchaseDialog();
  assert.equal($('#owned-save').disabled,true);
  const root=$('#purchase-list-field'),trigger=document.createElement('button'),options=document.createElement('div');
  root.append(trigger,options);
  trigger.getBoundingClientRect=()=>({left:35,width:281.5,top:282,bottom:318});
  options.showPopover=()=>{};
  for(const mobile of [false,true]){
    context.mobileFilterMedia.matches=mobile;
    context.openChoicePanel({root,trigger,options});
    assert.equal(options.style.width,'281.5px');
    assert.equal(options.style.left,'35px');
  }
});

test('La collezione conserva il prezzo nei centesimi e mantiene le modifiche in corso',()=>{
  const {document,context}=fixture();
  document.body.innerHTML='<div class="purchase-price-controls"><div><input></div><button data-confirm-price></button></div>';
  const update=runInContext('updatePurchaseEditor',context), input=document.querySelector('input'), confirm=document.querySelector('button');
  update(input,2);
  assert.equal(input.value,'');assert.equal(input.placeholder,'2,00');assert.equal(confirm.disabled,true);
  input.value='12,50';
  update(input,2);
  assert.equal(input.value,'12,50');assert.equal(confirm.disabled,false);
  update(input,12.5,true);
  assert.equal(input.value,'');assert.equal(input.placeholder,'12,50');assert.equal(confirm.disabled,true);
  update(input,12.5);
  assert.equal(input.value,'');assert.equal(input.placeholder,'12,50');
});

test('Tutti i mazzi ST e le loro lingue caricano il popup con un solo caricatore per immagine',async()=>{
  const {document,context}=fixture(),catalog=await loadCatalog();
  document.body.innerHTML='<main id="card-dialog" hidden></main>';
  document.defaultView.HTMLElement.prototype.focus=function(){};
  Object.defineProperty(document,'activeElement',{get:()=>document.body});
  const dialog=document.querySelector('#card-dialog');
  const observers=new Set();class Observer{constructor(callback){this.callback=callback;this.targets=new Set();observers.add(this);}observe(image){this.targets.add(image);}unobserve(image){this.targets.delete(image);}disconnect(){this.targets.clear();observers.delete(this);}}
  Object.assign(context,{catalog,cardsById:new Map(catalog.cards.map(card=>[card.id,card])),state:{sets:[]},results:[],
    $:(s,root=document)=>root.querySelector(s),IntersectionObserver:Observer,renderCardmarketPrice:()=>{},esc:v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),icon:()=>'',numbersLabel:c=>c.code,languageName:l=>l,dateLabel:d=>d,shortDateLabel:d=>d,favoriteMarkup:()=>'',reviewDrafts:new Map()});
  const {openCard:open}=runInContext('createCardDialog',context)({
    ...context,getCatalog:()=>context,savedPrint:()=>null,onClose(){}
  });
  const products=catalog.products.filter(p=>p.game==='onepiece'&&/^ST\d{2}$/.test(p.id));
  let tested=0,withoutVariants=0,checkedPrices=false;
  for(const product of products)for(const card of catalog.cards.filter(c=>c.game==='onepiece'&&c.productVersions.some(v=>v.productId===product.id)))for(const view of runInContext('cardProductImages',context)(card,product.id)){
    dialog.hidden=true;dialog.dispatchEvent(new document.defaultView.Event('close'));
    open(card.id,'card',product.id,view.language);
    const main=dialog.querySelector('#detail-image');
    if(!tested){
      assert.ok(dialog.querySelector('.detail-info > .detail-navigation > .detail-close'));
      assert.ok(dialog.querySelector('.detail-info > .detail-navigation + .detail-info-content'));
    }
    const group=card.productVersions.find(p=>p.productId===product.id).printGroup;
    const expected=group ? catalog.cards.find(c=>c.id===group.slice(group.indexOf(':')+1)) : card;
    const source=expected.imageVersions?.find(v=>v.language===view.language)?.image || expected.image;
    assert.equal(dialog.querySelectorAll('.expansion-reference').length,1);
    const previews=[...dialog.querySelectorAll('.variant-thumb img')].map(img=>img.dataset.src||img.getAttribute('src'));
    assert.equal(new Set(previews).size,previews.length);
    assert.equal(main.dataset.src,source,card.id+':'+product.id+':'+view.language);
    assert.equal([...observers].filter(o=>o.targets.has(main)).length,1,'Un solo caricatore deve gestire la principale: '+card.id);
    if(!dialog.querySelector('.detail-variants'))withoutVariants++;
    else if(!checkedPrices){
      const rows=dialog.querySelectorAll('.variant-row');
      assert.ok(rows.length>1);
      assert.equal(dialog.querySelectorAll('.variant-row .history-plot').length,0);
      dialog.showVariantPrices();
      const observer=dialog.priceObserver;
      observer.callback([{target:rows[0],isIntersecting:true}],observer);
      assert.equal(rows[0].querySelectorAll('.market').length,2);
      assert.equal(rows[0].querySelectorAll('.history-plot').length,1);
      assert.equal(rows[1].querySelector('.history-plot'),null);
      observer.disconnect();
      checkedPrices=true;
    }
    for(const observer of [...observers])observer.callback([...observer.targets].map(target=>({target,isIntersecting:true})));
    for(const image of dialog.querySelectorAll('img[src]')){assert.notEqual(image.getAttribute('src'),'undefined');image.dispatchEvent(new document.defaultView.Event('load'));}
    assert.equal(main.getAttribute('src'),source);assert.equal(main.className,'');
    // A cached image retained by a language/refresh patch must remain visible.
    Object.defineProperties(main,{complete:{configurable:true,value:true},naturalWidth:{configurable:true,value:600}});
    open(card.id,'refresh',product.id,view.language);
    assert.equal(dialog.querySelector('#detail-image'),main);assert.equal(main.className,'');assert.equal(main.getAttribute('src'),source);
    tested++;
  }
  assert.ok(checkedPrices);assert.ok(products.length>=36);assert.ok(tested>=1300);assert.ok(withoutVariants>0);
  console.log(`Popup ST verificati: ${products.length} mazzi, ${tested} combinazioni carta/prodotto/lingua; ${withoutVariants} senza pannello varianti.`);
});
function popup(image,selected,label='Caption'){
  return `<div><div class="detail-heading">H</div><nav class="detail-sections"></nav><dl class="detail-facts">F</dl><div class="card-extras"></div><form class="card-observation-form"></form><nav class="detail-navigation"></nav><button class="detail-image-open" aria-label="Open"><img id="detail-image" data-src="${image}"></button><a data-image-tab href="${image}"></a><div class="variant-list">${['a','b'].map(key=>`<button data-render-key="${key}" class="variant-thumb${selected===key?' selected':''}" data-variant="${key}" data-variant-set="set" title="${key}" aria-label="${key}" aria-pressed="${selected===key}"><img data-src="${key}.webp"><span>${key==='a'?label:'B'}</span></button>`).join('')}</div></div>`;
}
test('Cambiare variante preserva gli elementi delle anteprime e sostituisce solo l’immagine principale',()=>{
  const {document,api}=fixture(),root=api.markupNode(popup('a.webp','a'));document.body.append(root);
  for(const image of root.querySelectorAll('img')){image.setAttribute('src',image.dataset.src);image.removeAttribute('data-src');}
  const thumbs=[...root.querySelectorAll('.variant-thumb')],images=thumbs.map(node=>node.querySelector('img')),list=root.querySelector('.variant-list'),main=root.querySelector('#detail-image');list.scrollTop=131;
  assert.equal(api.patchPopupContent(root,popup('b.webp','b')),false);
  assert.equal(root.querySelector('.variant-list'),list);assert.equal(list.scrollTop,131);
  for(let i=0;i<2;i++){assert.equal(list.children[i],thumbs[i]);assert.equal(thumbs[i].querySelector('img'),images[i]);assert.equal(images[i].getAttribute('src'),`${i?'b':'a'}.webp`);}
  assert.notEqual(root.querySelector('#detail-image'),main);assert.equal(root.querySelector('#detail-image').dataset.src,'b.webp');assert.equal(thumbs[1].getAttribute('aria-pressed'),'true');
  api.patchPopupContent(root,popup('b-jp.webp','b','日本語'));
  assert.equal(thumbs[0].querySelector('span').textContent,'日本語');assert.equal(thumbs[0].querySelector('img'),images[0]);
});

test('I blocchi aggiungono 100 carte, conservano le precedenti e terminano senza duplicati',()=>{
  const {document,context,api}=fixture();document.body.innerHTML='<section id="cards-page"><div id="gallery"></div><button id="gallery-more"></button><select id="card-size"></select></section><main id="card-dialog" hidden></main>';
  const observers=[];class Observer{constructor(callback){this.callback=callback;observers.push(this);}observe(node){this.node=node;}disconnect(){this.node=null;}}
  const cards=Array.from({length:237},(_,i)=>({id:String(i),game:'onepiece',setId:'OP08',image:`${i}.webp`,imageLanguage:'en'}));
  Object.assign(context,api,{state:{view:'catalog',sets:[],size:'small'},catalog:{sets:[{game:'onepiece',id:'OP08'}]},results:cards,visibleCount:100,galleryObserver:undefined,IntersectionObserver:Observer,
    $:selector=>document.querySelector(selector),tile:card=>`<article class="card-tile" data-id="${card.id}"><img src="${card.image}"></article>`,stopGalleryImages:()=>{},loadVisibleImages:()=>()=>{},syncFavoriteButtons:()=>{},syncCardSize:()=>{},syncBackToTop:()=>{},gameName:x=>x,esc:x=>x});
  new Script(source.slice(source.indexOf('function displayedPrint('),source.indexOf('function tile('))).runInContext(context);
  new Script(source.slice(source.indexOf('function appendCardBatch('),source.indexOf("$('#gallery-more').addEventListener"))).runInContext(context);
  runInContext('appendCardBatch(false)',context);const first=document.querySelector('.card-tile'),image=first.querySelector('img');assert.equal(document.querySelectorAll('.card-tile').length,100);
  observers.at(-1).callback([{isIntersecting:true}]);assert.equal(document.querySelectorAll('.card-tile').length,200);assert.equal(document.querySelector('.card-tile'),first);assert.equal(first.querySelector('img'),image);
  observers.at(-1).callback([{isIntersecting:true}]);assert.equal(document.querySelectorAll('.card-tile').length,237);assert.equal(document.querySelector('#gallery-more').hidden,true);
  runInContext('appendCardBatch()',context);assert.equal(document.querySelectorAll('.card-tile').length,237);assert.equal(new Set([...document.querySelectorAll('.card-tile')].map(node=>node.dataset.id)).size,237);
});

test('I DON dei set principali mantengono prezzi e lingue propri per bordo nero e oro',async()=>{
const{context}=fixture(),catalog=await loadCatalog(),{curatedBindings}=await import('./cardmarket.mjs'),bindings=curatedBindings(),api=runInContext('({cardPopupVersions,cardArtworkKey})',context),dons=catalog.cards.filter(c=>c.game==='onepiece'&&c.category==='DON!!');
assert.ok(dons.every(c=>c.productVersions.length===1));
const base=dons.find(c=>c.id==='op-don-735288'),gold=dons.find(c=>c.id==='op-don-735289');assert.equal(api.cardArtworkKey(base),api.cardArtworkKey(gold));assert.equal(bindings.find(b=>b.cardId===base.id&&b.language==='en').idProduct,923825);assert.equal(bindings.find(b=>b.cardId===gold.id&&b.language==='en').idProduct,923826);
for(let id of ['op-don-710859','op-don-710860','op-don-711421','op-don-698314','op-don-677559','op-don-677567','op-don-677569','op-don-677571','op-don-710746','op-don-660710']){const card=dons.find(c=>c.id===id);assert.deepEqual(Array.from(card.imageVersions,v=>v.language).sort(),['en','ja']);for(let language of ['en','ja'])assert.ok(bindings.some(b=>b.cardId===id&&b.language===language));}
const origin=dons.find(c=>c.id==='op-don-EB04-672188'),international=dons.find(c=>c.id==='op-don-672188');assert.notEqual(api.cardArtworkKey(origin),api.cardArtworkKey(international));assert.equal(origin.releaseDate,'2026-01-31');assert.ok(api.cardPopupVersions(dons,origin,catalog.sets,catalog.products).every(v=>v.productId==='EB04'));
});
test('Set Sail mantiene trenta stampe con emblema e prezzi specifici senza scansioni duplicate',async()=>{
const{context}=fixture(),catalog=await loadCatalog(),{SET_MARKETS}=await import('./cardmarket.mjs'),api=runInContext('({cardPopupVersions,popupVariantPreviews})',context),cards=catalog.cards.filter(c=>c.game==='onepiece'),sail=cards.filter(c=>c.productVersions.some(p=>p.productId==='SD01'));assert.equal(new Set(sail.map(c=>c.code)).size,30);assert.ok(sail.every(c=>c.isAlternative&&c.productVersions.length===1&&c.image.includes('/SD01/')));
assert.ok(sail.some(c=>c.id==='op-OP16-001_p2'));assert.ok(sail.some(c=>c.id==='op-OP15-098_p2'));assert.equal(sail.length,30);assert.equal(SET_MARKETS.SD01.unlisted.length,2);
for(let code of ['OP16-001','OP15-098']){const same=sail.filter(c=>c.code===code),versions=api.cardPopupVersions(same,same[0],catalog.sets,catalog.products);assert.equal(api.popupVariantPreviews(versions,versions[0]).length,1);}
assert.equal(SET_MARKETS.SPECIAL_TOURNAMENTS.bindings.find(b=>b[0]==='op-TCG710741')[2],901283);
});
test('Il grafico applica il cambio storico senza usare un tasso futuro',()=>{
 const {context}=fixture();
 const convert=runInContext('convertMarket',context);
 const fx={'2026-12-11':1.25,'2026-12-14':1.1};
 assert.equal(convert(10,'USD','EUR',fx,'2026-12-13'),8);
 assert.equal(convert(8,'EUR','USD',fx,'2026-12-11'),10);
 assert.equal(convert(8,'EUR','USD',fx,'2026-12-10'),null);
 assert.equal(convert(8,'EUR','EUR',{},'2026-12-10'),8);
});
test('Le varianti linguistiche non richiedono coppie di immagini',()=>{
 const {context}=fixture();
 const lists=runInContext('regionalLists',context)(['ja','en','ja'].map((l,i)=>({
  id:String(i),game:'onepiece',code:'OP01-001',setId:'OP01',productId:'OP01',versionKey:String(i),
  image:String(i),imageLanguage:l,imageVersions:[{image:String(i),language:l}]
 })));
 assert.deepEqual(Array.from(lists.get('ja'),v=>v.id),['0','2']);
 assert.deepEqual(Array.from(lists.get('en'),v=>v.id),['1']);
});

test('Swipe mobile limitato alle schede sorelle, esclusi quaderno e gesti verticali',async()=>{
  const {document,Event}=parseHTML('<html><body><nav class="mobile-subnav"><button>Prima</button><button aria-current="page">Seconda</button></nav><div class="layout"><div id="gallery"></div></div></body></html>');
  const state={view:'catalog'},grid=document.querySelector('#gallery');
  const context=createContext({document,state,innerWidth:390,mobileFilterMedia:{matches:true},reducedMotion:{matches:true},$:()=>({value:'book'})});
  runInContext(source.slice(source.indexOf('let sectionSwipe;'),source.indexOf('let dockTap;')),context);
  let clicks=0;
  document.querySelector('button').onclick=()=>clicks++;
  function swipe(x,y){
    const touch={clientX:180,clientY:100,identifier:1};
    grid.dispatchEvent(Object.assign(new Event('touchstart',{bubbles:true}),{touches:[touch]}));
    const end={...touch,clientX:x,clientY:y};
    grid.dispatchEvent(Object.assign(new Event('touchmove',{bubbles:true}),{touches:[end]}));
    grid.dispatchEvent(Object.assign(new Event('touchend',{bubbles:true}),{touches:[],changedTouches:[end]}));
  }
  swipe(300,151);
  assert.equal(clicks,1);
  swipe(80,100);
  swipe(320,270);
  swipe(210,100);
  state.view='favorites';
  swipe(300,110);
  assert.equal(clicks,1);
  state.view='catalog';
  context.matchMedia=()=>({matches:false});
  document.startViewTransition=callback=>{
    assert.equal(document.documentElement.dataset.slide,'previous');
    callback();
    return {finished:Promise.resolve()};
  };
  swipe(230,110);
  await Promise.resolve();
  assert.equal(clicks,2);
  assert.equal(document.documentElement.dataset.slide,undefined);
});

test('Il ripristino della carta propaga errori di caricamento invece di lasciare la schermata iniziale',async()=>{
  const {document,context}=fixture();
  document.body.innerHTML='<main id="card-dialog" hidden></main>';
  const card={id:'pk-test',game:'pokemon'};
  const cardsById=new Map([[card.id,card]]);
  const {openCard}=runInContext('createCardDialog',context)({
    $:s=>document.querySelector(s), getCatalog:()=>({cardsById,catalogLoader:{ready:()=>false}}),
    requestCards:async()=>{throw Error('offline')}
  });
  assert.equal(openCard('missing','restore'),false);
  await assert.rejects(openCard(card.id,'restore'),/offline/);
});

test('Un blocco catalogo sospeso termina con errore e non resta in attesa',()=>{
  let fire,errors=0;
  const script={onload:()=>assert.fail(),onerror:()=>errors++};
  const ctx=createContext({document:{head:{append(){}}},setTimeout:f=>{fire=f},clearTimeout(){}});
  runInContext(source.slice(source.indexOf('function appendCatalogScript'),source.indexOf('function loadCatalogFile')),ctx);
  ctx.appendCatalogScript(script);
  fire();
  assert.equal(errors,1);
  assert.equal(script.onload,null);
});

test('Il trascinamento ai bordi aggiorna solo dalla cima con un gesto verticale completo',()=>{
  const {document,Event}=parseHTML('<html><body><header></header><div id="pull-refresh" hidden></div><main class="catalog"></main><footer></footer></body></html>');
  let reloads=0;
  const panel=document.querySelector('main');
  panel.animate=()=>{};
  panel.getBoundingClientRect=()=>({top:108});
  const spinner=document.querySelector('#pull-refresh');
  document.documentElement.scrollHeight=1600;
  const context=createContext({document,window:{},innerHeight:800,scrollY:0,mobileFilterMedia:{matches:true},
    matchMedia:()=>({matches:false}),$:s=>document.querySelector(s),location:{reload:()=>reloads++}});
  runInContext(source.slice(source.indexOf('const reducedMotion=matchMedia'),source.indexOf('let sectionSwipe;')),context);
  function drag(x,y,end='touchend'){
    const send=(type,clientX=0,clientY=0)=>panel.dispatchEvent(Object.assign(new Event(type,{bubbles:true}),{touches:[{clientX,clientY}]}));
    send('touchstart');send('touchmove',x,y);
    const shift=panel.style.translate;
    if(!spinner.hidden){
      assert.ok(Math.abs(parseFloat(spinner.style.top)-108-parseFloat(shift.split(' ')[1])/2)<.01);
    }
    send(end);
    if(!reloads)assert.ok(!panel.style.translate && spinner.hidden);
    return shift;
  }
  assert.ok(drag(2,70));
  drag(0,154,'touchcancel');
  drag(200,150);
  context.scrollY=800;
  assert.ok(drag(0,-150));
  drag(0,150);
  assert.equal(reloads,0);
  context.scrollY=0;
  drag(1,150);
  assert.equal(reloads,1);
  assert.ok(panel.style.translate && spinner.classList.contains('ready'));
});
