import http from 'node:http';
import path from 'node:path';
import {createReadStream} from 'node:fs';
import {readFile,readdir,stat,open} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {Script,createContext,runInContext} from 'node:vm';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';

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
  for(const name of ['library.js','review-notes.js','app.js'])new Script(scripts[name],{filename:name}).runInContext(context);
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
  const reviews=context.TCG_REVIEW_NOTES,product=base.productVersions[0];
  const input={id:'11111111-2222-4333-8444-555555555555',cardId:base.id,setId:product.setId,productId:product.productId,language:product.languages[0],text:'  Verificare il tipo.\r\nGrazie!  '};
  const entry=reviews.createObservation(catalog,input);
  assert.equal(entry.text,'Verificare il tipo.\nGrazie!');assert.equal(entry.productId,product.productId);assert.equal(entry.status,'open');
  for(const invalid of [{text:'  '},{text:'a'.repeat(5001)},{cardId:'missing'},{setId:'missing'},{productId:'missing'},{language:'missing'},{id:'invalid'}])assert.throws(()=>reviews.createObservation(catalog,{...input,...invalid}));
  const auth={currentUser:{uid:'writer'}},database={},records=new Map();let writes=0;
  const sdk={
    doc:(database,...parts)=>parts.join('/'),serverTimestamp:()=>({serverTimestamp:true}),
    async runTransaction(database,callback){
      const pending=[];
      await callback({get:async ref=>({exists:()=>records.has(ref),data:()=>records.get(ref)}),set:(ref,value)=>pending.push([ref,value])});
      for(const [ref,value]of pending){records.set(ref,value);writes++;}
    },
  };
  await assert.rejects(()=>reviews.saveObservation(sdk,database,{currentUser:null},entry),/Accedi con Google/);
  await reviews.saveObservation(sdk,database,auth,entry);
  await reviews.saveObservation(sdk,database,auth,entry);
  assert.equal(writes,1,'Retry senza invii duplicati');assert.equal(records.values().next().value.authorUid,'writer');
  assert.deepEqual(plain(records.values().next().value.createdAt),{serverTimestamp:true});
  await assert.rejects(()=>reviews.saveObservation(sdk,database,auth,{...entry,text:'Testo diverso'}),/altro invio/);
  await assert.rejects(()=>reviews.saveObservation({...sdk,async runTransaction(db,callback){await callback({get:async()=>{auth.currentUser={uid:'other'};return{exists:()=>false};},set(){throw new Error('Non deve scrivere');}});}},database,auth,entry),/Account cambiato/);
  assert.match(reviews.errorMessage({code:'unavailable'}),/testo resta disponibile/);
  let query;
  const noteResult=await readObservations({async post(route,body){assert.ok(route.endsWith('/documents:runQuery'));query=body;return{body:[{readTime:'now'},{document:{name:'projects/p/databases/(default)/documents/cardObservations/note-2',fields:{createdAt:{timestampValue:'2026-11-30T12:00:00Z'},text:{stringValue:'Seconda'}}}},{document:{name:'projects/p/databases/(default)/documents/cardObservations/note-1',fields:{createdAt:{timestampValue:'2026-11-29T12:00:00Z'},schemaVersion:{integerValue:'1'},text:{stringValue:'Prima'}}}}]};}});
  assert.equal(query.structuredQuery.where.fieldFilter.value.stringValue,'open');assert.equal(noteResult.count,2);assert.equal(noteResult.notes[0].id,'note-1');assert.equal(noteResult.notes[0].schemaVersion,1);
  await readObservations({async post(route,body){assert.equal(body.structuredQuery.where,undefined);return{body:[]};}},{all:true});
  const hostingBase='projects/tcg-art-atlas/sites/tcg-art-atlas',removed=[];
  const hostingVersions=[['old','FINALIZED','2026-11-28'],['expired','EXPIRED','2026-11-28'],['preview','FINALIZED','2026-11-28'],['live','FINALIZED','2026-11-29'],['upload','CREATED','2026-11-30']].map(([id,status,date])=>({name:hostingBase+'/versions/'+id,status,createTime:date+'T00:00:00Z'}));
  const cleanup=await cleanupHostingVersions({
    async get(route){return{body:route.endsWith('/channels')?{channels:[{name:hostingBase+'/channels/live',retainedReleaseCount:1,release:{version:{name:hostingBase+'/versions/live'}}},{name:hostingBase+'/channels/preview',release:{version:{name:hostingBase+'/versions/preview'}}}]}:{versions:hostingVersions}};},
    async delete(route){removed.push(route);},
  });
  assert.deepEqual(removed,['/'+hostingBase+'/versions/old','/'+hostingBase+'/versions/expired'],'La pulizia protegge live, preview e nuovi caricamenti');
  assert.equal(cleanup.liveVersion,hostingBase+'/versions/live');
  await assert.rejects(()=>cleanupHostingVersions({async get(){return{body:{channels:[]}};},async delete(){throw new Error('Non deve eliminare');}}),/pulizia annullata/);
  console.log('Test superati: ricerca, preferiti, sincronizzazione, note con stampa e lingua, invio autenticato, retry, cambio account, lettura JSON e pulizia sicura Hosting.');
}
export function decodeFirestoreValue(value){
  for(const key of ['stringValue','timestampValue','booleanValue'])if(key in value)return value[key];
  if('integerValue' in value)return Number(value.integerValue);
  if('doubleValue' in value)return value.doubleValue;
  if('nullValue' in value)return null;
  if(value.arrayValue)return(value.arrayValue.values||[]).map(decodeFirestoreValue);
  if(value.mapValue)return Object.fromEntries(Object.entries(value.mapValue.fields||{}).map(([key,item])=>[key,decodeFirestoreValue(item)]));
  throw new Error('Tipo Firestore non supportato.');
}
export async function readObservations(client,{all=false}={}){
  const query={from:[{collectionId:'cardObservations'}]};
  if(!all)query.where={fieldFilter:{field:{fieldPath:'status'},op:'EQUAL',value:{stringValue:'open'}}};
  // Sort locally so the reader does not require a composite Firestore index.
  const result=await client.post('/projects/tcg-art-atlas/databases/(default)/documents:runQuery',{structuredQuery:query});
  const notes=result.body.filter(row=>row.document).map(({document})=>({
    ...Object.fromEntries(Object.entries(document.fields||{}).map(([key,value])=>[key,decodeFirestoreValue(value)])),
    id:document.name.split('/').at(-1),
  }));
  notes.sort((a,b)=>(Date.parse(a.createdAt)||0)-(Date.parse(b.createdAt)||0)||a.id.localeCompare(b.id));
  return{project:'tcg-art-atlas',fetchedAt:new Date().toISOString(),status:all?'all':'open',count:notes.length,notes};
}
async function firebaseClient(urlPrefix,apiVersion='v1'){
  const require=createRequire(import.meta.url);
  let globalModules;
  try{globalModules=execFileSync(process.platform==='win32'?'npm.cmd':'npm',['root','--global'],{encoding:'utf8',shell:process.platform==='win32',stdio:['ignore','pipe','pipe']}).trim();}
  catch{throw new Error('Serve Firebase CLI 15.36.0: npm install --global firebase-tools@15.36.0');}
  const cli=path.join(globalModules,'firebase-tools');
  let auth,requireAuth,Client;
  try{
    auth=require(path.join(cli,'lib/auth.js'));
    ({requireAuth}=require(path.join(cli,'lib/requireAuth.js')));
    ({Client}=require(path.join(cli,'lib/apiv2.js')));
  }catch{throw new Error('Serve Firebase CLI 15.36.0: npm install --global firebase-tools@15.36.0');}
  // Reuse the existing Firebase CLI session; credentials never enter the repository.
  const options={project:'tcg-art-atlas',projectRoot:root,nonInteractive:true};
  const account=auth.getProjectDefaultAccount(root);
  if(account)auth.setActiveAccount(options,account);
  await requireAuth(options);
  return new Client({urlPrefix,apiVersion,auth:true});
}
async function notesCommand(){
  try{
    const client=await firebaseClient('https://firestore.googleapis.com');
    const result=await readObservations(client,{all:process.argv.includes('--all')});
    console.log(JSON.stringify(result,null,2));
  }catch(error){
    if(error.status===403)throw new Error('L’account Firebase non può leggere le osservazioni. Usa un account amministrativo autorizzato con firebase login.');
    throw new Error('Lettura delle osservazioni non riuscita. Verifica firebase login e la connessione. '+(error.message||''));
  }
}
export async function cleanupHostingVersions(client){
  const base='/projects/tcg-art-atlas/sites/tcg-art-atlas';
  async function list(resource,key){
    const entries=[];let pageToken='';
    do{const result=await client.get(base+'/'+resource,{queryParams:{pageSize:100,pageToken}});entries.push(...(result.body[key]||[]));pageToken=result.body.nextPageToken||'';}while(pageToken);
    return entries;
  }
  const channels=await list('channels','channels');
  const live=channels.find(channel=>channel.name.endsWith('/channels/live'));
  if(!live?.release?.version?.name)throw new Error('Nessuna versione live identificabile: pulizia annullata.');
  const versions=await list('versions','versions');
  const active=versions.find(version=>version.name===live.release.version.name);
  const cutoff=Date.parse(active?.createTime);
  if(!Number.isFinite(cutoff))throw new Error('Data della versione live assente: pulizia annullata.');
  if(live.retainedReleaseCount!==1)await client.patch(base+'/channels/live',{retainedReleaseCount:1},{queryParams:{updateMask:'retainedReleaseCount'}});
  const deleted=[];
  for(const version of versions){
    if(!['CREATED','FINALIZED','EXPIRED'].includes(version.status)||!Number.isFinite(Date.parse(version.createTime))||Date.parse(version.createTime)>=cutoff)continue;
    if(!version.name.startsWith(base.slice(1)+'/versions/'))throw new Error('Versione di un sito diverso: pulizia annullata.');
    // Recheck all channels before each deletion; never remove a serving version.
    const currentChannels=await list('channels','channels');
    if(currentChannels.some(channel=>channel.release?.version?.name===version.name))continue;
    try{await client.delete('/'+version.name);deleted.push(version.name);}
    catch(error){if(error.status!==404)throw error;}
  }
  return{site:'tcg-art-atlas',liveVersion:active.name,deleted};
}
async function cleanupHostingCommand(){
  const client=await firebaseClient('https://firebasehosting.googleapis.com','v1beta1');
  console.log(JSON.stringify(await cleanupHostingVersions(client),null,2));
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
  if(process.argv.includes('--notes')){
    try{await notesCommand();}catch(error){console.error(error.message);process.exitCode=1;}
  }
  else if(process.argv.includes('--hosting-cleanup')){
    try{await cleanupHostingCommand();}catch(error){console.error(error.message);process.exitCode=1;}
  }
  else if(process.argv.includes('--check'))await check();
  else if(process.argv.includes('--test'))await test();
  else{
    const index=process.argv.indexOf('--port'),port=Number(index>=0?process.argv[index+1]:process.env.PORT||5300),server=createServer();
    server.on('error',error=>{console.error(error.message);process.exitCode=1;});
    server.listen(port,'127.0.0.1',()=>console.log(`TCG Art Atlas: http://127.0.0.1:${port}\nCtrl+C per terminare.`));
  }
}
