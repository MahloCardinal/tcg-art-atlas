import http from 'node:http';
import path from 'node:path';
import {createReadStream} from 'node:fs';
import {readFile,readdir,stat,open} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {Script,createContext,runInContext} from 'node:vm';
import assert from 'node:assert/strict';

const root=path.dirname(fileURLToPath(import.meta.url));
const site=path.join(root,'public');
const prefix='globalThis.TCG_ART_ATLAS_CATALOG=';
function asset(name){
  assert.ok(typeof name==='string'&&!name.includes('\\'),'Percorso asset non valido');
  const target=path.resolve(site,name.replace(/^\.\//,''));
  assert.ok(target.startsWith(site+path.sep),'Asset fuori public: '+name);
  return target;
}
async function fileList(base=site){
  const result=[];
  for(const item of await readdir(base,{withFileTypes:true})){
    const target=path.join(base,item.name);
    if(item.isDirectory())result.push(...await fileList(target));else result.push(target);
  }
  return result;
}
export async function check(){
  const text=(await readFile(asset('catalog.js'),'utf8')).trim();
  assert.ok(text.startsWith(prefix)&&text.endsWith(';'),'Formato catalogo non valido');
  const catalog=JSON.parse(text.slice(prefix.length,-1));
  const html=await readFile(asset('index.html'),'utf8'),images=new Set();
  for(const [,name] of html.matchAll(/<(?:script|link|img)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/g)){
    if(/^(?:https?:|data:|#)/.test(name))continue;
    assert.ok((await stat(asset(name))).isFile(),'Risorsa HTML mancante: '+name);
    if(name.endsWith('.webp'))images.add(name.replace(/^\.\//,''));
  }
  const scripts={};
  for(const name of ['app.js','auth.js','library.js','review-notes.js']){
    scripts[name]=await readFile(asset(name),'utf8');new Script(scripts[name],{filename:name});
  }
  const sets=new Map(catalog.sets.map(set=>[set.game+':'+set.id,set]));
  const products=new Map(catalog.products.map(product=>[product.game+':'+product.id,product]));
  assert.equal(sets.size,catalog.sets.length,'Set duplicati');assert.equal(products.size,catalog.products.length,'Prodotti duplicati');
  for(const product of products.values())assert.ok(sets.has(product.game+':'+product.setId),'Set del prodotto mancante: '+product.id);
  const ids=new Set();
  for(const card of catalog.cards){
    assert.ok(card.id&&!ids.has(card.id),'ID carta duplicato: '+card.id);ids.add(card.id);
    assert.ok(sets.has(card.game+':'+card.setId),'Set della carta mancante: '+card.id);
    assert.ok(card.imageWidth>0&&card.imageHeight>0,'Dimensioni mancanti: '+card.id);
    for(const view of card.imageVersions||[{image:card.image}])images.add(view.image);
    images.add(card.image);
    for(const version of card.productVersions||[])assert.ok(products.has(card.game+':'+version.productId),'Prodotto della stampa mancante: '+card.id);
  }
  for(const set of sets.values())for(const name of [set.image,set.symbol])if(name)images.add(name);
  let bytes=0,cursor=0;const queue=[...images];
  await Promise.all(Array.from({length:12},async()=>{
    while(cursor<queue.length){
      const name=queue[cursor++],handle=await open(asset(name),'r');
      try{
        const header=Buffer.alloc(12);await handle.read(header,0,12,0);const info=await handle.stat();
        assert.equal(header.toString('ascii',0,4),'RIFF',name);assert.equal(header.toString('ascii',8,12),'WEBP',name);
        assert.equal(header.readUInt32LE(4)+8,info.size,'Immagine incompleta: '+name);bytes+=info.size;
      }finally{await handle.close();}
    }
  }));
  const files=await fileList();
  assert.ok(!files.some(file=>path.relative(site,file).split(path.sep)[0]==='__'),'Il percorso /__/ è gestito da Firebase');
  console.log(`Verifica completata: ${catalog.cards.length} stampe, ${catalog.sets.length} set, ${catalog.products.length} prodotti, ${images.size} immagini referenziate (${(bytes/1048576).toFixed(2)} MiB), ${files.length} file pubblici.`);
  return{catalog,scripts};
}
export async function test(data){
  data??=await check();
  const {catalog,scripts}=data;
  const context=createContext({URL,Intl,TextEncoder,TCG_ART_ATLAS_CATALOG:catalog});
  for(const name of ['library.js','app.js'])new Script(scripts[name],{filename:name}).runInContext(context);
  const api=runInContext('({filterCards,portableList,importListContent,validateLibrary,emptyLibrary})',context);
  const libraries=context.TCG_LIBRARIES,plain=value=>JSON.parse(JSON.stringify(value));
  const base=catalog.cards.find(card=>card.id==='pk-BASE_SET-1');assert.ok(base);
  assert.ok(api.filterCards(catalog.cards,{game:'pokemon',query:'Alakazam Ken'}).length,'Ricerca nome/illustratore');
  const original=api.emptyLibrary();original.lists[0].favorites=[base.id];
  const exported=api.portableList(original.lists[0],catalog.cards);
  const imported=api.importListContent(api.emptyLibrary(),'preferiti',exported,catalog.cards);
  assert.deepEqual(plain(imported.lists[0].favorites),[base.id],'Import/export preferiti');
  assert.throws(()=>api.validateLibrary({schemaVersion:2,lists:[]}),'Backup vuoto rifiutato');
  const upgraded=api.validateLibrary({schemaVersion:1,favorites:[base.id],notes:{[base.id]:'Nota'}});
  assert.equal(upgraded.schemaVersion,2);assert.equal(upgraded.lists[0].notes[base.id],'Nota');
  const baseline=plain(original),local=plain(original),remote=plain(original);
  local.lists[0].favorites=['local'];remote.lists[0].favorites.push('remote');
  const merged=libraries.mergeLibraries(baseline,local,remote);
  assert.deepEqual(new Set(merged.lists[0].favorites),new Set(['local','remote']),'Sincronizzazione preserva aggiunte remote e rimozioni locali');
  const payload={notes:'😀'.repeat(50000)},chunks=libraries.libraryChunks(payload),revision='test';
  assert.ok(chunks.length>1);const documents=new Map([['metadata',{schemaVersion:1,count:chunks.length,revision}]]);
  chunks.forEach((text,index)=>documents.set('chunk_'+index,{payload:text,revision}));
  assert.deepEqual(plain(libraries.readLibraryDocuments(documents)),payload,'Ricostruzione chunk Unicode');
  documents.delete('chunk_0');assert.throws(()=>libraries.readLibraryDocuments(documents),'Rifiuta dati online incompleti');
  const cache=new Map(),storage={getItem:key=>cache.get(key)||null,setItem:(key,value)=>cache.set(key,value)};
  const store=new libraries.AccountLibraries({storage,guestKey:'test',empty:api.emptyLibrary,validate:api.validateLibrary,onChange(){}});
  await store.switchAccount(null);store.save(original);
  let receive;const cloud=api.emptyLibrary();cloud.lists[0].favorites=['cloud'];
  await store.switchAccount('user',async()=>({watch(callback){receive=callback;return()=>{};}}));receive(cloud);
  assert.deepEqual(plain(store.scope.value.lists[0].favorites),['cloud'],'Account separato dagli ospiti');
  await store.switchAccount(null);assert.deepEqual(plain(store.scope.value.lists[0].favorites),[base.id],'Ripristina i preferiti ospite');
  console.log('Test superati: ricerca, import/export, formato preferiti, merge cloud, chunk Unicode e separazione degli account.');
}
export function createServer(){
  const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml'};
  return http.createServer(async(request,response)=>{
    if(!['GET','HEAD'].includes(request.method)){response.writeHead(405,{Allow:'GET, HEAD'});response.end();return;}
    try{
      const pathname=decodeURIComponent(new URL(request.url,'http://localhost').pathname);
      if(pathname.includes('\0')||pathname.includes('\\'))throw new Error('Percorso non valido');
      const target=asset(pathname==='/'?'index.html':'.'+pathname),info=await stat(target);
      if(!info.isFile())throw new Error('File mancante');
      response.writeHead(200,{'Content-Type':mime[path.extname(target)]||'application/octet-stream','Content-Length':info.size,'Cache-Control':'no-cache','Cross-Origin-Opener-Policy':'same-origin-allow-popups','X-Content-Type-Options':'nosniff'});
      if(request.method==='HEAD')response.end();else createReadStream(target).on('error',()=>response.destroy()).pipe(response);
    }catch{response.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});response.end('Risorsa non trovata');}
  });
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv.includes('--check'))await check();
  else if(process.argv.includes('--test'))await test();
  else{
    const index=process.argv.indexOf('--port'),port=Number(index>=0?process.argv[index+1]:process.env.PORT||5300),server=createServer();
    server.on('error',error=>{console.error(error.message);process.exitCode=1;});
    server.listen(port,'127.0.0.1',()=>console.log(`TCG Art Atlas: http://127.0.0.1:${port}\nCtrl+C per terminare.`));
  }
}
