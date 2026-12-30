import {test} from 'node:test';
import {reconcilePrices,samePriceBindings as bindingsMatch} from './hosting.mjs';
import {parseUsd} from './tcgplayer.mjs';

test('Un push conserva i prezzi Cardmarket più recenti per prodotto e lo storico online',()=>{
  const local=JSON.stringify({game:'onepiece',createdAt:'2026-12-20',entries:[
    {cardId:'nuova',idProduct:8,trend:1,avg:2},{cardId:'cambiata',idProduct:9,trend:5}]});
  const online=JSON.stringify({game:'onepiece',createdAt:'2026-12-29',history:{'2026-12-28':{}},
    entries:[{cardId:'precedente',idProduct:8,trend:4,low:3}]});
  const result=reconcilePrices('/cardmarket-prices.json',Buffer.from(local),online);
  assert.ok(bindingsMatch(local,result));
  const {entries,history,createdAt}=JSON.parse(result);
  assert.equal(createdAt,'2026-12-29');
  assert.deepEqual(history,{'2026-12-28':{}});
  assert.deepEqual(entries.map(r=>[r.trend,r.low,r.avg]),[[4,3,null],[null,null,null]]);
  assert.equal(JSON.parse(reconcilePrices('/cardmarket-prices.json',online,local)).entries[0].trend,4);
});

test('Il deploy USD distingue le finiture e conserva cambi e storico',()=>{
  const usd=g=>'globalThis.PK_USD='+JSON.stringify(g)+';';
  const local=usd({date:'2026-12-26',quotes:{a:[1,3,'Holofoil'],b:[1,1,'Normal']}});
  const online=usd({date:'2026-12-29',quotes:{a:[1,6,'Normal']},fx:{'2026-12-28':1.2},history:{'2026-12-28':{1:5}}});
  const result=reconcilePrices('/pokemon-usd.js',Buffer.from(local),online);
  assert.ok(bindingsMatch(local,result));
  assert.deepEqual(parseUsd(result),{...parseUsd(online),quotes:{a:[1,null,'Holofoil'],b:[1,6,'Normal']}});
});
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {makePlan,parseTree,publishedPath,servingConfig,publish,gzipMatches,blobHash,matchesBlob,SITE,REPOSITORY,REPOSITORY_ID} from './hosting.mjs';

const h=letter=>letter.repeat(64),oid=letter=>letter.repeat(40);
const previous='/projects/'+SITE+'/sites/'+SITE+'/versions/old';
const version=previous.slice(1).replace('/old','/next');
const payload=Buffer.from('compressed data'),digest=createHash('sha256').update(payload).digest('hex');
function plan(){return{schemaVersion:1,site:SITE,repository:REPOSITORY,repositoryId:REPOSITORY_ID,target:oid('a'),baseline:oid('b'),previousVersion:previous.slice(1),config:{headers:[]},previousConfig:{headers:[]},files:{'/index.html':digest,'/catalog.js':h('c'),'/cards/old.webp':h('d')},changed:['/index.html'],removed:['/cards/deleted.webp'],payloads:[digest],upperBytes:1000};}
function fakeApi({required=[digest],raceAt=Infinity,failUpload=false,failVerify=false}={}){
  const calls=[],uploads=[];let reads=0,current=previous.slice(1);
  const api={async request(method,route,body,query){
    calls.push({method,route,body,query});
    if(route.endsWith('/channels/live'))return{release:{version:{name:++reads>=raceAt?'projects/'+SITE+'/sites/'+SITE+'/versions/other':current}}};
    if(method==='POST'&&route.endsWith('/versions'))return{name:version};
    if(route.endsWith(':populateFiles'))return{uploadRequiredHashes:required,uploadUrl:'https://upload-firebasehosting.googleapis.com/upload/sites/'+SITE+'/versions/next/files'};
    if(route.endsWith('/releases')){assert.equal(query.versionName,version);current=query.versionName;return{};}
    return{};
  },async upload(url,bytes){uploads.push({url,bytes});if(failUpload)throw Error('offline');}};
  return{api,calls,uploads,verifyOnline:async()=>{if(failVerify)throw Error('online diverso');}};
}
test('Aggiunte, modifiche, eliminazioni e rinomine conservano solo gli hash invariati',()=>{
  const old={'/index.html':oid('1'),'/catalog.js':oid('2'),'/cards/unchanged.webp':oid('3'),'/cards/modified.webp':oid('4'),'/cards/removed.webp':oid('5')};
  const next={...old,'/cards/modified.webp':oid('6'),'/cards/new.webp':oid('7'),'/cards/renamed.webp':old['/cards/removed.webp']};delete next['/cards/removed.webp'];
  const previousFiles=Object.fromEntries(Object.keys(old).map((name,index)=>[name,String(index).repeat(64)]));
  const result=makePlan(old,next,previousFiles);
  assert.equal(result.files['/cards/unchanged.webp'],previousFiles['/cards/unchanged.webp']);
  assert.deepEqual(result.changed.sort(),['/cards/modified.webp','/cards/new.webp','/cards/renamed.webp']);
  assert.deepEqual(result.removed,['/cards/removed.webp']);assert.ok(!result.files['/cards/removed.webp']);
  assert.throws(()=>makePlan(old,next,{...previousFiles,'/external.webp':h('e')}),/non coincide/);
  const withReserved=makePlan(old,next,{...previousFiles,'/__/firebase/init.js':h('a'),'/__/firebase/init.json':h('b')});
  assert.equal(withReserved.files['/__/firebase/init.js'],h('a'),'La configurazione Firebase generata dal servizio resta disponibile');
});
test('I metadati Git bastano; symlink, traversal e file riservati vengono rifiutati',()=>{
  const tree=parseTree(Buffer.from(`100644 blob ${oid('a')}\tpublic/index.html\0`+`100644 blob ${oid('b')}\tpublic/catalog.js\0`+`100644 blob ${oid('c')}\tpublic/cards/OP01/A.webp\0`));
  assert.equal(tree['/cards/OP01/A.webp'],oid('c'));
  assert.equal(publishedPath('public/__/firebase/init.json'),null);assert.equal(publishedPath('public/.secret'),null);
  assert.throws(()=>publishedPath('public/../outside'));
  assert.throws(()=>parseTree(Buffer.from(`120000 blob ${oid('a')}\tpublic/index.html\0`)),/simbolici/);
});
test('Bootstrap verifica realmente i byte, anche tra gzip Windows e Linux',()=>{
  const bytes=Buffer.from('hello\n'),compressed=gzipSync(bytes,{level:9}),linux=Buffer.from(compressed);linux[9]=3;
  assert.ok(gzipMatches(compressed,createHash('sha256').update(linux).digest('hex')));
  assert.ok(!gzipMatches(compressed,h('a')));
  assert.ok(matchesBlob(Buffer.from('hello\r\n'),blobHash(bytes),'/app.js'));
  assert.ok(!matchesBlob(Buffer.from('hello\r\n'),blobHash(bytes),'/image.webp'));
});
test('La configurazione REST preserva intestazioni e rifiuta opzioni non supportate',()=>{
  assert.deepEqual(servingConfig({hosting:{site:SITE,public:'public',headers:[{source:'**',headers:[{key:'X-Test',value:'yes'}]}]}}),{headers:[{glob:'**',headers:{'X-Test':'yes'}}]});
  assert.throws(()=>servingConfig({hosting:{site:SITE,public:'public',rewrites:[]}}),/supportare/);
});
test('Il deploy pubblica il manifesto intero ma carica soltanto il payload richiesto',async()=>{
  const state=fakeApi(),input=plan();let read=0,cleaned=false,verified=false;
  const result=await publish(state.api,input,{readPayload:async key=>{assert.equal(key,digest);read++;return payload;},verifyOnline:async()=>{verified=true;},cleanup:async()=>{assert.ok(verified);cleaned=true;}});
  assert.equal(result.uploaded,1);assert.equal(read,1);assert.equal(state.uploads.length,1);assert.ok(cleaned);
  const populated=state.calls.find(call=>call.route.endsWith(':populateFiles')).body.files;
  assert.equal(populated['/cards/old.webp'],h('d'));assert.ok(!populated['/cards/deleted.webp']);
  assert.equal(state.calls.find(call=>call.route.endsWith('/versions')&&call.method==='POST').body.labels.github_commit,input.target);
  assert.equal(state.calls.find(call=>call.route.endsWith('/channels/live/releases')).query.versionName,version);
});
test('Nessuna modifica pubblica: nessuna nuova versione',async()=>{
  const state=fakeApi(),input={...plan(),changed:[],removed:[],config:{headers:[],cleanUrls:true},previousConfig:{cleanUrls:true,headers:[]}};
  assert.ok((await publish(state.api,input)).skipped);assert.ok(state.calls.every(call=>call.method==='GET'));
});
test('File nuovi già presenti su Firebase: nessun upload',async()=>{
  const state=fakeApi({required:[]});const result=await publish(state.api,plan(),{readPayload:()=>assert.fail('Nessun download necessario')});assert.equal(result.uploaded,0);
});
test('Base cambiata, contenuto invariato mancante e upload fallito non sovrascrivono il sito',async()=>{
  for(const options of[{raceAt:1},{raceAt:2},{required:[h('d')]},{failUpload:true}]){
    const state=fakeApi(options);await assert.rejects(()=>publish(state.api,plan(),{readPayload:async()=>payload}));
    assert.ok(!state.calls.some(call=>call.route.endsWith('/releases')));
  }
});
test('Una verifica online fallita non elimina la versione appena pubblicata',async()=>{
  const state=fakeApi({failVerify:true});await assert.rejects(()=>publish(state.api,plan(),{readPayload:async()=>payload,verifyOnline:state.verifyOnline}),/online diverso/);
  assert.ok(!state.calls.some(call=>call.method==='DELETE'&&call.route==='/'+version));
});
test('Popolamento in blocchi gestisce anche più di mille file senza perdere percorsi',async()=>{
  const state=fakeApi({required:[]}),input=plan();for(let i=0;i<2200;i++)input.files['/cards/'+i+'.webp']=h('f');
  await publish(state.api,input);
  const populated=state.calls.filter(call=>call.route.endsWith(':populateFiles')).flatMap(call=>Object.keys(call.body.files));
  assert.equal(new Set(populated).size,Object.keys(input.files).length);assert.equal(populated.length,Object.keys(input.files).length);
});

test('Una quotazione giornaliera diversa resta riconoscibile solo con gli stessi abbinamenti',async()=>{
const{samePriceBindings,managedPriceFile}=await import('./hosting.mjs'),base={schemaVersion:2,game:'pokemon',currency:'EUR',scope:'A',entries:[{cardId:'a',productId:'A',language:'en',idProduct:1,idExpansion:2,trend:1}]},updated=structuredClone(base);updated.entries[0].trend=2;updated.createdAt='2026-12-10';assert.ok(samePriceBindings(JSON.stringify(base),JSON.stringify(updated)));updated.entries[0].idProduct=2;assert.ok(!samePriceBindings(JSON.stringify(base),JSON.stringify(updated)));assert.ok(!samePriceBindings('bad','bad'));assert.ok(managedPriceFile('/cardmarket-prices.json'));assert.ok(!managedPriceFile('/app.js'));
});

test('La migrazione delle scansioni rispetta il budget e conserva il vecchio frontend fino al passaggio finale',async()=>{
const{publishSafely}=await import('./hosting.mjs'),sha=bytes=>createHash('sha256').update(bytes).digest('hex'),buffers=new Map(),add=(length,value)=>{const bytes=Buffer.alloc(length,value),digest=sha(bytes);buffers.set(digest,bytes);return digest;};
const baseline=oid('b'),target=oid('a'),index=add(10,8),catalog=add(10,9),oldFiles={'/index.html':index,'/catalog.js':catalog},nextFiles={...oldFiles};
for(let i=0;i<3;i++){oldFiles['/cards/'+i+'.webp']=add(300,i);nextFiles['/cards/'+i+'.webp']=add(150,i+3);}
const old={name:previous.slice(1),config:{headers:[]},labels:{github_commit:baseline,github_repository:REPOSITORY_ID},files:oldFiles,fileCount:5,versionBytes:'920'},versions=new Map([[old.name,old]]),releases=[];let current=old.name,counter=0;
const api={async request(method,route,body,query){
if(route.endsWith('/channels/live'))return{release:{version:versions.get(current)}};
if(method==='POST'&&route.endsWith('/versions')){const name=old.name.replace('/old','/next-'+(++counter));versions.set(name,{name,config:body.config,labels:body.labels,files:{}});return{name};}
if(route.endsWith(':populateFiles')){Object.assign(versions.get(route.slice(1).replace(':populateFiles','')).files,body.files);return{uploadRequiredHashes:[],uploadUrl:'https://upload-firebasehosting.googleapis.com/upload/sites/'+SITE+'/files'};}
if(route.endsWith('/files')){const v=versions.get(route.slice(1,-6));return{files:Object.entries(v.files).map(([path,hash])=>({path,hash}))};}
if(method==='PATCH'){const v=versions.get(route.slice(1));v.fileCount=Object.keys(v.files).length;v.versionBytes=String(Object.values(v.files).reduce((n,d)=>n+buffers.get(d).length,0));return{};}
if(route.endsWith('/releases')){current=query.versionName;releases.push(versions.get(current));return{};}
throw Error('Unexpected '+method+' '+route);
}};
const changed=Object.keys(nextFiles).filter(f=>f.startsWith('/cards/')),payloads=changed.map(f=>nextFiles[f]),input={...plan(),target,baseline,previousVersion:old.name,previousConfig:old.config,config:old.config,files:nextFiles,changed,removed:[],payloads,payloadSizes:Object.fromEntries(payloads.map(d=>[d,150])),upperBytes:1370};
let verified=0,cleaned=0;const result=await publishSafely(api,input,{readPayload:d=>buffers.get(d),verifyOnline:()=>verified++,cleanup:()=>cleaned++},{storageLimit:1200,maxBatch:180,reserve:50});
assert.equal(result.intermediateReleases,1);assert.equal(releases.length,2);assert.equal(releases[0].labels.github_commit,baseline);assert.equal(releases[0].labels.asset_migration_target,target);assert.equal(releases[1].labels.github_commit,target);assert.deepEqual(releases[1].files,nextFiles);assert.equal(verified,1);assert.equal(cleaned,2);assert.equal(releases[0].files['/index.html'],oldFiles['/index.html']);assert.equal(releases[0].versionBytes,'770');
});

test('Una release appena pubblicata può omettere le statistiche nel riepilogo del canale',async()=>{
const{live,manifest}=await import('./hosting.mjs'),version={name:previous.slice(1)},api={async request(_method,route){if(route.endsWith('/channels/live'))return{release:{version}};if(route.endsWith('/files'))return{files:[{path:'/index.html',hash:h('a')},{path:'/catalog.js',hash:h('b')}]};return{...version,fileCount:'2',versionBytes:'200'};}};
assert.equal((await live(api,{statistics:true})).versionBytes,'200');const files=await manifest(api,version);assert.equal(Object.keys(files).length,2);await assert.rejects(()=>manifest(api,{...version,fileCount:'3'}),/incompleto/);
});

test('Un fix successivo riprende la migrazione solo se conserva le stesse scansioni, senza accettare rollback',async()=>{
const{compatibleImageMigration}=await import('./hosting.mjs'),base={'/index.html':oid('1'),'/cards/a.webp':oid('2'),'/cards/b.webp':oid('3')},migrating={...base,'/cards/a.webp':oid('4')},target={...migrating,'/index.html':oid('5'),'/cards/new.webp':oid('6')};assert.ok(compatibleImageMigration(base,migrating,target));assert.ok(!compatibleImageMigration(base,migrating,{...target,'/cards/a.webp':base['/cards/a.webp']}));const removed={...target};delete removed['/cards/a.webp'];assert.ok(compatibleImageMigration(base,migrating,removed),'Le rimozioni avvengono solo al passaggio atomico finale insieme al catalogo');
});
