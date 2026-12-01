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
