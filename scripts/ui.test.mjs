import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createContext,Script,runInContext} from 'node:vm';
import {parseHTML} from 'linkedom';

const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
function fixture(){
  const context=createContext({Intl,URL});new Script(source).runInContext(context);
  const {document}=parseHTML('<html><body></body></html>');context.document=document;
  return{context,document,api:runInContext('({markupNode,patchPopupContent,reconcileChildren,cardProductImages,cardDisplaySet})',context)};
}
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
