import {test} from 'node:test';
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
