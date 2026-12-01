import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createContext,Script,runInContext} from 'node:vm';
import {parseHTML} from 'linkedom';

const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
function fixture(){
  const context=createContext({Intl,URL});new Script(source).runInContext(context);
  const {document}=parseHTML('<html><body></body></html>');context.document=document;
  return{context,document,api:runInContext('({markupNode,patchPopupContent,reconcileChildren,cardProductImages,cardDisplaySet,loadVisibleImages})',context)};
}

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

test('Un solo checkbox mostra la propria etichetta, compresi colore e nome completo dell’espansione',()=>{
  const {document,context}=fixture(),keys=['sets','categories','rarities','traits'];
  const ids=['set-filter','category-filter','rarity-filter','type-filter'],labels=['Romance Dawn · OP01','Personaggio','Super Rare','Nero'];
  document.body.innerHTML=ids.map((id,i)=>`<details id="${id}"><summary><span class="filter-value"></span></summary><label><input value="all"><span>Ogni</span></label><label><input value="chosen"><span>${labels[i]}</span></label></details>`).join('');
  Object.assign(context,{state:{game:'onepiece',...Object.fromEntries(keys.map(key=>[key,['chosen']]))},$: (s,root=document)=>root.querySelector(s),$$:(s,root=document)=>[...root.querySelectorAll(s)]});
  new Script(source.slice(source.indexOf('function syncFilters()'),source.indexOf('const mobileFilterMedia'))).runInContext(context);
  runInContext('syncFilters()',context);ids.forEach((id,i)=>assert.equal(document.querySelector('#'+id+' .filter-value').textContent,labels[i]));
  context.state.traits=['chosen','other'];runInContext('syncFilters()',context);assert.equal(document.querySelector('#type-filter .filter-value').textContent,'2 colori selezionati');
  context.state.traits=[];runInContext('syncFilters()',context);assert.equal(document.querySelector('#type-filter .filter-value').textContent,'Ogni colore');
});

test('La prima apertura di ogni filtro posiziona solo il menu e conserva tutte le immagini della galleria',()=>{
  const {document,context}=fixture(),ids=['set-filter','category-filter','rarity-filter','type-filter'];
  document.body.innerHTML='<header class="app-header"></header>'+ids.map(id=>`<details class="multi-filter" id="${id}"><summary><span class="filter-value">Ogni</span></summary><div class="filter-options"><input></div></details>`).join('')+'<div id="gallery"><article><img src="loaded.webp"></article></div>';
  const gallery=document.querySelector('#gallery'),tile=gallery.firstElementChild,image=tile.firstElementChild;
  Object.assign(context,{$:(s,root=document)=>root.querySelector(s),$$:(s,root=document)=>[...root.querySelectorAll(s)],mobileFilterMedia:{matches:false},window:{innerHeight:900},closeChoicePanels(){},render(){throw Error('Non ridisegnare la pagina');},renderCardResults(){throw Error('Non ridisegnare le carte');}});
  for(const node of document.querySelectorAll('.app-header,.multi-filter,.filter-value'))node.getBoundingClientRect=()=>({left:20,top:100,bottom:132,width:160});
  for(const filter of document.querySelectorAll('.multi-filter'))Object.defineProperty(filter,'open',{get:()=>filter.hasAttribute('open'),set:open=>open?filter.setAttribute('open',''):filter.removeAttribute('open')});
  new Script(source.slice(source.indexOf('function closeFilterPanels('),source.indexOf("document.addEventListener('click', event => {\n  if (!event.target.closest('.multi-filter"))).runInContext(context);
  for(const mobile of [false,true])for(const id of ids){
    context.mobileFilterMedia.matches=mobile;const filter=document.getElementById(id);filter.open=false;
    filter.querySelector('summary').dispatchEvent(new document.defaultView.Event('click',{bubbles:true}));
    assert.equal(filter.open,false);assert.equal(filter.querySelector('.filter-options').style.position,mobile?'absolute':'fixed','Il menu va posizionato prima dell’apertura nativa');
    filter.open=true;filter.dispatchEvent(new document.defaultView.Event('toggle'));
    assert.equal(document.querySelector('#gallery'),gallery);assert.equal(gallery.firstElementChild,tile);assert.equal(tile.firstElementChild,image);assert.equal(image.getAttribute('src'),'loaded.webp');assert.equal(image.className,'');
    assert.equal(document.querySelectorAll('.multi-filter[open]').length,1);
  }
});

test('Tutti i mazzi ST e le loro lingue caricano il popup con un solo caricatore per immagine',async()=>{
  const {document,context}=fixture(),raw=(await readFile(new URL('../public/catalog.js',import.meta.url),'utf8')).trim();
  const catalog=JSON.parse(raw.slice('globalThis.TCG_ART_ATLAS_CATALOG='.length,-1));
  document.body.innerHTML='<dialog id="card-dialog"></dialog>';
  document.defaultView.HTMLElement.prototype.focus=function(){};
  Object.defineProperty(document,'activeElement',{get:()=>document.body});
  const dialog=document.querySelector('dialog');dialog.showModal=()=>{dialog.open=true;};
  const observers=new Set();class Observer{constructor(callback){this.callback=callback;this.targets=new Set();observers.add(this);}observe(image){this.targets.add(image);}unobserve(image){this.targets.delete(image);}disconnect(){this.targets.clear();observers.delete(this);}}
  Object.assign(context,{catalog,state:{sets:[]},results:[],visibleCount:0,currentCardId:undefined,currentCardSetId:undefined,currentCardProductId:undefined,filteredCardIds:[],filteredCardIndex:0,imageLanguages:new Map(),popupLanguage:undefined,
    $:(s,root=document)=>root.querySelector(s),IntersectionObserver:Observer,stopDetailImage:()=>{},stopVariantImages:()=>{},renderCardmarketPrice:()=>{},esc:v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),icon:()=>'',numbersLabel:c=>c.code,languageName:l=>l,dateLabel:d=>d,shortDateLabel:d=>d,favoriteMarkup:()=>'',reviewDrafts:new Map()});
  new Script(source.slice(source.indexOf('function openCard('),source.indexOf('function stepCard('))).runInContext(context);
  const open=runInContext('openCard',context),products=catalog.products.filter(p=>p.game==='onepiece'&&/^ST\d{2}$/.test(p.id));
  let tested=0,withoutVariants=0;
  for(const product of products)for(const card of catalog.cards.filter(c=>c.game==='onepiece'&&c.productVersions.some(v=>v.productId===product.id)))for(const view of runInContext('cardProductImages',context)(card,product.id)){
    dialog.open=false;dialog.dispatchEvent(new document.defaultView.Event('close'));
    open(card.id,'card',product.id,view.language);
    const main=dialog.querySelector('#detail-image');
    assert.equal(main.dataset.src,view.image,card.id+':'+product.id+':'+view.language);
    assert.equal([...observers].filter(o=>o.targets.has(main)).length,1,'Un solo caricatore deve gestire la principale: '+card.id);
    if(!dialog.querySelector('.detail-variants'))withoutVariants++;
    for(const observer of [...observers])observer.callback([...observer.targets].map(target=>({target,isIntersecting:true})));
    for(const image of dialog.querySelectorAll('img[src]')){assert.notEqual(image.getAttribute('src'),'undefined');image.dispatchEvent(new document.defaultView.Event('load'));}
    assert.equal(main.getAttribute('src'),view.image);assert.equal(main.className,'');
    // A cached image retained by a language/refresh patch must remain visible.
    Object.defineProperties(main,{complete:{configurable:true,value:true},naturalWidth:{configurable:true,value:600}});
    open(card.id,'refresh',product.id,view.language);
    assert.equal(dialog.querySelector('#detail-image'),main);assert.equal(main.className,'');assert.equal(main.getAttribute('src'),view.image);
    tested++;
  }
  assert.ok(products.length>=36);assert.ok(tested>=1300);assert.ok(withoutVariants>0);
  console.log(`Popup ST verificati: ${products.length} mazzi, ${tested} combinazioni carta/prodotto/lingua; ${withoutVariants} senza pannello varianti.`);
});
function popup(image,selected,label='Caption'){
  return `<div><div class="detail-heading">H</div><dl class="detail-facts">F</dl><form class="card-observation-form"></form><nav class="detail-navigation"></nav><button class="detail-image-open" aria-label="Open"><img id="detail-image" data-src="${image}"></button><a data-image-tab href="${image}"></a><div class="variant-list">${['a','b'].map(key=>`<button data-render-key="${key}" class="variant-thumb${selected===key?' selected':''}" data-variant="${key}" data-variant-set="set" title="${key}" aria-label="${key}" aria-pressed="${selected===key}"><img data-src="${key}.webp"><span>${key==='a'?label:'B'}</span></button>`).join('')}</div></div>`;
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
  const {document,context,api}=fixture();document.body.innerHTML='<section id="cards-page"><div id="gallery"></div><button id="gallery-more"></button><select id="card-size"></select></section><dialog id="card-dialog"></dialog>';
  const observers=[];class Observer{constructor(callback){this.callback=callback;observers.push(this);}observe(node){this.node=node;}disconnect(){this.node=null;}}
  const cards=Array.from({length:237},(_,i)=>({id:String(i),game:'onepiece',setId:'OP08',image:`${i}.webp`,imageLanguage:'en'}));
  Object.assign(context,api,{state:{view:'catalog',sets:[],size:'small'},catalog:{sets:[{game:'onepiece',id:'OP08'}]},results:cards,visibleCount:100,galleryObserver:undefined,IntersectionObserver:Observer,
    $:selector=>document.querySelector(selector),tile:card=>`<article class="card-tile" data-id="${card.id}"><img src="${card.image}"></article>`,stopGalleryImages:()=>{},loadVisibleImages:()=>()=>{},syncFavoriteButtons:()=>{},syncChoiceSelects:()=>{},syncBackToTop:()=>{},gameName:x=>x,esc:x=>x});
  new Script(source.slice(source.indexOf('function appendCardBatch('),source.indexOf("$('#gallery-more').addEventListener"))).runInContext(context);
  runInContext('appendCardBatch(false)',context);const first=document.querySelector('.card-tile'),image=first.querySelector('img');assert.equal(document.querySelectorAll('.card-tile').length,100);
  observers.at(-1).callback([{isIntersecting:true}]);assert.equal(document.querySelectorAll('.card-tile').length,200);assert.equal(document.querySelector('.card-tile'),first);assert.equal(first.querySelector('img'),image);
  observers.at(-1).callback([{isIntersecting:true}]);assert.equal(document.querySelectorAll('.card-tile').length,237);assert.equal(document.querySelector('#gallery-more').hidden,true);
  runInContext('appendCardBatch()',context);assert.equal(document.querySelectorAll('.card-tile').length,237);assert.equal(new Set([...document.querySelectorAll('.card-tile')].map(node=>node.dataset.id)).size,237);
});
