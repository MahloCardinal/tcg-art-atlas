import{test}from'node:test';import assert from'node:assert/strict';import{gunzipSync}from'node:zlib';import{pricePlan,PRICE_FILES}from'./price-publisher.mjs';import{REPOSITORY_ID,makePlan}from'./hosting.mjs';
import {verifyPublishedPrices} from './price-publisher.mjs';
test('Il publisher prezzi conserva tutti gli asset online e modifica soltanto i due listini',()=>{
const commit='a'.repeat(40),previous={name:'version',versionBytes:'100',config:{headers:[]},labels:{github_commit:commit,github_repository:REPOSITORY_ID}},files={'/index.html':'b'.repeat(64),'/catalog.js':'c'.repeat(64),'/cards/a.webp':'d'.repeat(64),...Object.fromEntries(PRICE_FILES.map(f=>[f,'e'.repeat(64)]))},guides=[{entries:[{trend:1}]},{entries:[{trend:2}]}],result=pricePlan(previous,files,commit,guides);
assert.deepEqual(result.plan.changed,PRICE_FILES);assert.equal(result.plan.files['/cards/a.webp'],files['/cards/a.webp']);assert.equal(result.plan.files['/index.html'],files['/index.html']);assert.equal(result.payloads.size,2);
for(let i=0;i<2;i++)assert.deepEqual(JSON.parse(gunzipSync(result.payloads.get(result.plan.files[PRICE_FILES[i]]))),guides[i]);
assert.throws(()=>pricePlan(previous,files,'f'.repeat(40),guides),/Pubblicare prima/);
const fresh=pricePlan(previous,result.plan.files,commit,guides);assert.equal(fresh.plan.changed.length,0);
const tree=Object.fromEntries(Object.keys(files).map(f=>[f,'a'.repeat(40)]));assert.equal(makePlan(tree,tree,result.plan.files).files[PRICE_FILES[0]],result.plan.files[PRICE_FILES[0]],'Un push senza modifiche agli abbinamenti riusa il listino aggiornato online');
});

test('Un commit senza abbinamenti nuovi non blocca il listino; gli ID non ancora online vengono rifiutati',async()=>{
const{priceCommit}=await import('./price-publisher.mjs'),base='a'.repeat(40),next='b'.repeat(40),previous={labels:{github_commit:base,github_repository:REPOSITORY_ID}},guides=[{schemaVersion:2,game:'onepiece',currency:'EUR',scope:'A',entries:[{cardId:'a',productId:'A',language:'en',idProduct:1,idExpansion:2,trend:1}]},{schemaVersion:2,game:'pokemon',currency:'EUR',scope:'B',entries:[]}];let reads=0;
assert.equal(await priceCommit(previous,base,guides,()=>assert.fail('Nessuna lettura aggiuntiva')),base);
assert.equal(await priceCommit(previous,next,guides,async file=>{reads++;const i=PRICE_FILES.indexOf(file),copy=structuredClone(guides[i]);if(i===0)copy.entries[0].trend=2;return JSON.stringify(copy);}),base);assert.equal(reads,2);
await assert.rejects(()=>priceCommit(previous,next,guides,async()=>JSON.stringify({...guides[0],entries:[]})),/Pubblicare prima/);
});

test('La verifica dei listini ritenta se Firebase serve ancora dati precedenti e controlla i prezzi effettivi',async()=>{
  const commit='a'.repeat(40);
  const previous={name:'sites/atlas/versions/before',versionBytes:'100',config:{},labels:{github_commit:commit,github_repository:REPOSITORY_ID}};
  const version='sites/atlas/versions/current';
  const guides=[{createdAt:'2026-12-12',entries:[{trend:1}]},{createdAt:'2026-12-12',entries:[{trend:2}]}];
  const {plan,payloads,contentHashes}=pricePlan(previous,{},commit,guides);
  const current=file=>new Response(gunzipSync(payloads.get(plan.files[file])));
  const old=()=>new Response(JSON.stringify({...guides[0],entries:[{trend:4}]}));
  const requests=[];

  await verifyPublishedPrices(contentHashes,version,{
    retryDelays:[0,0],
    fetchFile:async (url,options)=>{
      requests.push(url);
      assert.equal(options.cache,'no-store');
      if (requests.length===1) return new Response(null,{status:503});
      if (requests.length===2) return old();
      return current(url.pathname);
    },
  });
  assert.deepEqual(requests.map(url=>url.pathname),[PRICE_FILES[0],PRICE_FILES[0],...PRICE_FILES]);
  assert.equal(new Set(requests.slice(0,3).map(url=>url.search)).size,3);

  await assert.rejects(verifyPublishedPrices(contentHashes,version,{
    retryDelays:[0],
    fetchFile:async()=>old(),
  }),/cardmarket-prices\.json.*2 tentativi.*SHA-256 ricevuto/);
});
