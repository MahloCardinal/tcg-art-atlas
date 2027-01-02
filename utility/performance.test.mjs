import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,mkdtemp,rm,stat} from 'node:fs/promises';
import {createContext,Script,runInContext} from 'node:vm';
import {Worker as ThreadWorker} from 'node:worker_threads';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseHTML} from 'linkedom';
import {loadCatalog,saveCatalog} from './catalog.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
import {appSource as source} from './app-source.mjs';
function api(){const context=createContext({Intl,URL,setTimeout,clearTimeout});new Script(source).runInContext(context);return{context,...runInContext('({createCatalogLoader,cardGamesForView,createCardFilterWorker,filterCards,visibleCardResults,bindSearchInput})',context)};}

test('I blocchi conservano tutte le stampe, l’ordine e i metadati senza duplicare il catalogo',async()=>{
  const temp=path.join(root,'temp');await mkdir(temp,{recursive:true});const directory=await mkdtemp(path.join(temp,'catalog-test-'));
  try{
    const catalog={sets:[],products:[],illustratorAliases:{},cards:Array.from({length:6},(_,i)=>({id:String(i),game:i%2?'onepiece':'pokemon',image:'cards/'+i+'.webp',name:'Card '+i,code:String(i),description:'x'.repeat(650)}))};
    const files=await saveCatalog(catalog,directory,{maxBytes:1000});assert.deepEqual(await loadCatalog(directory),catalog);assert.equal(files.length,6);
    const manifest=JSON.parse((await readFile(path.join(directory,'catalog.js'),'utf8')).trim().slice('globalThis.TCG_ART_ATLAS_CATALOG='.length,-1));assert.deepEqual(manifest.cards,[]);
    const old=files.at(-1).file;catalog.cards.pop();await saveCatalog(catalog,directory,{maxBytes:1000});await assert.rejects(stat(path.join(directory,old)));assert.deepEqual(await loadCatalog(directory),catalog);
    const first=files[0].file;await writeFile(path.join(directory,first),(await readFile(path.join(directory,first),'utf8')).replace('Card 0','Other 0'));await assert.rejects(loadCatalog(directory),/Contenuto blocco/);
    manifest.cardFiles[0].file='../private.js';await writeFile(path.join(directory,'catalog.js'),'globalThis.TCG_ART_ATLAS_CATALOG='+JSON.stringify(manifest)+';');await assert.rejects(loadCatalog(directory),/Blocco catalogo/);
  }finally{assert.ok(directory.startsWith(temp+path.sep));await rm(directory,{recursive:true,force:true});}
});

test('Le espansioni non richiedono carte; i download concorrenti e i retry riusano i blocchi',async()=>{
  const {createCatalogLoader,cardGamesForView}=api(),files=[{key:'a',game:'pokemon',count:1},{key:'b',game:'onepiece',count:1}],calls=[];let fail=true;
  const loader=createCatalogLoader({cardFiles:files},async file=>{calls.push(file.key);if(file.key==='b'&&fail){fail=false;throw Error('offline');}return[{id:file.key,game:file.game}];});
  assert.deepEqual(Array.from(cardGamesForView('expansions','onepiece')),[]);assert.deepEqual(Array.from(cardGamesForView('catalog','onepiece')),['onepiece']);
  assert.deepEqual(Array.from(cardGamesForView('favorites','pokemon')),[]);
  const ownedSelection={keys:new Set(['a'])};
  await Promise.all([loader.load(['pokemon','onepiece'],ownedSelection),loader.load(['pokemon','onepiece'],ownedSelection)]);assert.deepEqual(calls,['a']);assert.equal(loader.ready('pokemon'),true);assert.equal(loader.ready('onepiece'),false);
  const first=await loader.load(['pokemon']);
  assert.equal(first,await loader.load(['pokemon']));
  await assert.rejects(loader.load(['onepiece']),/offline/);
  const cards=await loader.load(['onepiece']);
  assert.notEqual(first,cards);
  assert.deepEqual(calls,['a','b','b']);assert.deepEqual(Array.from(cards,c=>c.id),['a','b']);
});

test('Preferiti e collezioni caricano solo i blocchi che contengono le stampe salvate',async()=>{
  const {context}=api(),calls=[],cardsById=new Map(),unavailableListCards=new Set();
  const catalogData={collectionIndex:{},cardFiles:[{key:'a'},{key:'b'},{key:'c'}]};
  const rows=[['pk-1','pk-2'],['op-1'],['op-2']];
  let indexReads=0;
  Object.assign(context,{catalogData,cardsById,unavailableListCards,
    loadCatalogFile:async()=>{indexReads++;return rows;},
    requestCards:async(games,{keys},worker)=>{
      assert.equal(worker,false);
      calls.push([...keys]);
      for(const [i,file] of catalogData.cardFiles.entries())if(keys.has(file.key))for(const id of rows[i])cardsById.set(id,{id});
    }});
  new Script('let listCardLocations;'+source.slice(source.indexOf('async function requestListCards('),source.indexOf('function ordinaryLists('))).runInContext(context);
  await context.requestListCards(['pk-1','pk-2','op-2','unknown']);
  await context.requestListCards(['op-1']);
  assert.deepEqual(calls,[['a','c'],['b']]);
  assert.equal(indexReads,1);
  assert.deepEqual([...unavailableListCards],['unknown']);
});

test('Le varianti sono indicizzate una sola volta e includono i blocchi aggiunti',()=>{
  const {context}=api(),variants=runInContext('cardVariants',context);
  let reads=0;
  const first={game:'onepiece',code:'OP01-001',id:'a'};
  const cards=[first,{game:'onepiece',get code(){reads++;return 'OP01-002';},id:'b'}];
  assert.deepEqual(Array.from(variants(cards,first),c=>c.id),['a']);
  variants(cards,first).pop();
  assert.equal(variants(cards,first).length,1);
  assert.equal(reads,1);
  const more=[...cards,{...first,id:'c',isAlternative:true}];
  assert.deepEqual(Array.from(variants(more,first),c=>c.id),['a','c']);
  assert.equal(reads,2);
});

test('Il worker reale conserva artwork, lingue, ordini e filtri e scarta le ricerche superate',async()=>{
  const {createCardFilterWorker,filterCards,visibleCardResults}=api(),catalog=await loadCatalog();
  class BrowserWorker{
    constructor(){
      this.thread=new ThreadWorker(`const {parentPort,workerData}=require('node:worker_threads'),{readFileSync}=require('node:fs'),{createContext,Script}=require('node:vm');
        const self={postMessage:data=>parentPort.postMessage(data)},context=createContext({self,URL,Intl,setTimeout,clearTimeout,importScripts:file=>{if(file!=='catalog-core.js')throw Error('Unexpected import');new Script(readFileSync(workerData.core,'utf8')).runInContext(context);}});
        new Script(readFileSync(workerData.worker,'utf8')).runInContext(context);parentPort.on('message',data=>self.onmessage({data}));`,{eval:true,workerData:{core:path.join(root,'public/catalog-core.js'),worker:path.join(root,'public/filter-worker.js')}});
      this.thread.on('message',data=>this.onmessage?.({data}));this.thread.on('error',error=>this.onerror?.(error));
    }
    postMessage(data){this.thread.postMessage(data);}terminate(){this.thread.terminate();}
  }
  const engine=createCardFilterWorker('https://example.test/filter-worker.js',{Worker:BrowserWorker});
  try{
    const names=new Map([...catalog.sets,...catalog.products].map(p=>[p.game+':'+p.id,p.name]));engine.setCards(catalog.cards,catalog.illustratorAliases,names);
    const filters=[...['recent','oldest','name','name-desc'].map(sort=>({game:'pokemon',sort,art:'all'})),{game:'onepiece',sets:['onepiece:OP18'],sort:'index',art:'standard'},{game:'onepiece',sort:'index-desc',art:'all',imageLanguages:['ja']},{game:'pokemon',art:'standard',imageLanguages:['en']},
      {game:'pokemon',query:'pikachu',traits:['Lightning']},{game:'all',illustrator:'Pikachu Project'},{game:'all',illustrator:'Akira Egawa',searchExpansions:true,query:'op18',expansionNames:names},
      {game:'onepiece',query:'Romance Dawn',expansionNames:names},
      {game:'onepiece',sets:['onepiece:PRB01','onepiece:OP18'],sort:'name',art:'all'},
      {game:'onepiece',rarities:['SP CARD'],art:'standard'},{game:'all',art:'all',onlyFavorites:true}];
    const favorites=[catalog.cards.find(c=>c.game==='pokemon').id,catalog.cards.find(c=>c.game==='onepiece').id];
    for(const filter of filters)assert.deepEqual(await engine.search(filter,favorites),Array.from(visibleCardResults(filterCards(catalog.cards,filter,favorites),filter.art,filter.imageLanguages),c=>c.id),JSON.stringify(filter));
    const old=engine.search({game:'pokemon',query:'charizard'},[]),current=engine.search({game:'pokemon',query:'pikachu'},[]);assert.equal(await old,null);assert.ok((await current).length);
  }finally{engine.close();}
  assert.equal(createCardFilterWorker('file:///catalog/filter-worker.js',{Worker:BrowserWorker}),null);
});

test('Le ricerche attendono una pausa e una risposta tardiva non sovrascrive una nuova sezione',async()=>{
  const {context,bindSearchInput}=api(),{document}=parseHTML('<html><body><input><div id="gallery"></div><div id="empty-state"></div><button id="reset-filters"></button></body></html>');
  const timers=new Map();let sequence=0,updates=0;context.setTimeout=callback=>{timers.set(++sequence,callback);return sequence;};context.clearTimeout=id=>timers.delete(id);
  const input=document.querySelector('input'),state={query:'',view:'catalog',game:'pokemon'},jobs=[];
  bindSearchInput(input,state,'query',()=>updates++,{delay:160,active:()=>state.view==='catalog'});
  for(const value of ['pi','pik','pika']){input.value=value;input.dispatchEvent(new document.defaultView.Event('input'));}assert.equal(updates,0);assert.equal(timers.size,1);[...timers.values()][0]();assert.equal(updates,1);
  Object.assign(context,{document,state,catalog:{cards:[]},galleryObserver:undefined,stopGalleryImages:()=>{},filterEngine:{search:()=>new Promise(resolve=>jobs.push(resolve))},cardsById:new Map([['new',{id:'new'}],['old',{id:'old'}]]),$:selector=>document.querySelector(selector),collectionRoute:()=>false,renderFilterChips:()=>{},syncBackToTop:()=>{}});
  new Script(source.slice(source.indexOf('function renderCardResults('),source.indexOf('function appendCardBatch('))+`function appendCardBatch(){document.querySelector('#gallery').textContent=results.map(c=>c.id).join(',');}`).runInContext(context);
  runInContext('renderCardResults();renderCardResults()',context);
  assert.equal(document.querySelectorAll('#gallery > .loading-tile').length,12);
  jobs[1](['new']);await Promise.resolve();jobs[0](['old']);await Promise.resolve();assert.equal(document.querySelector('#gallery').textContent,'new');
  assert.equal(document.querySelector('#gallery .loading-tile'),null);
  runInContext('renderCardResults()',context);state.view='expansions';jobs[2](['old']);await Promise.resolve();assert.equal(document.querySelector('#gallery').textContent,'new');
});

test('La selezione di un set scarica solo i suoi blocchi; aprire una carta completa il gruppo fra set diversi',async()=>{
const {createCatalogLoader}=api(),calls=[],files=[{key:'a',game:'pokemon',count:1,sets:['A'],groups:['pokemon:shared']},{key:'b',game:'pokemon',count:1,sets:['B'],groups:['pokemon:shared']},{key:'c',game:'pokemon',count:1,sets:['C'],groups:['pokemon:other']}],loader=createCatalogLoader({cardFiles:files},async f=>{calls.push(f.key);return[{id:f.key,game:'pokemon'}];});
await loader.load(['pokemon'],{sets:['pokemon:A']});assert.deepEqual(calls,['a']);assert.equal(loader.ready('pokemon'),false);assert.equal(loader.ready('pokemon',{sets:['pokemon:A']}),true);assert.equal(loader.ready('pokemon',{group:'pokemon:shared'}),false);
const cards=await loader.load(['pokemon'],{group:'pokemon:shared'});assert.deepEqual(calls,['a','b']);assert.deepEqual(Array.from(cards,c=>c.id),['a','b']);assert.equal(loader.ready('pokemon',{group:'pokemon:shared'}),true);
await loader.load(['pokemon']);assert.deepEqual(calls,['a','b','c']);
});

test('Il filtro iniziale evita i crediti e il cambio degli alias aggiorna indice e ricerca',()=>{
  const {context,filterCards}=api();
  const {indexIllustrators,setIllustratorAliases}=runInContext('({indexIllustrators,setIllustratorAliases})',context);
  let reads=0;
  const cards=[{id:'a',game:'pokemon',name:'Pikachu',code:'X',setId:'X',imageLanguage:'en',get illustrator(){reads++;return 'Alias'}}];
  const filters={game:'pokemon',art:'standard',imageLanguages:['en','ja']};
  assert.equal(filterCards(cards,filters).length,1);
  assert.equal(reads,0);
  for(const illustrator of ['Mario Rossi','Anna Bianchi']){
    setIllustratorAliases({Alias:illustrator});
    assert.equal(indexIllustrators(cards)[0].name,illustrator);
    assert.equal(filterCards(cards,{...filters,illustrator}).length,1);
  }
  assert.equal(filterCards(cards,{...filters,illustrator:'Mario Rossi'}).length,0);
});

test('Le opzioni includono i sottoinsiemi evento e si aggiornano con i nuovi blocchi',()=>{
  const {context}=api();
  const {facetsForGame,cardFilterData}=runInContext('({facetsForGame,cardFilterData})',context);
  const event={game:'onepiece',setId:'EVENT_PACK',productId:'EVENT_PACK_2',name:'Test',category:'Character'};
  const cards=[event];
  const options=facetsForGame(cards,'onepiece');
  assert.equal(options,facetsForGame(cards,'onepiece'));
  assert.deepEqual([...options.setKeys],[...cardFilterData(event).sets]);
  assert.ok(options.setKeys.size>1);
  assert.ok(facetsForGame([...cards,{...event,setId:'OP02'}],'onepiece').setKeys.has('onepiece:OP02'));
  assert.equal(facetsForGame(cards,'pokemon').categories.size,0);
});
