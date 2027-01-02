import {parseUsd,serializeUsd} from './tcgplayer.mjs';
import {readFile} from 'node:fs/promises';
test('Il DON!! Rocks Special Foil e quello ordinario hanno quotazioni distinte',async()=>{
 const bindings=JSON.parse(await readFile(new URL('./optcg/tcg-bindings.json',import.meta.url),'utf8'));
 assert.deepEqual(bindings['op-optcg-don-card-don-4'],[711420,24736,'DON!!','don-scan','Foil']);
 assert.equal(bindings['op-don-712749'][0],712749);
});

test('Ryuma P-072 Best Selection usa la stampa Foil con sigillo di Oda',async()=>{
 const bindings=JSON.parse(await readFile(new URL('./optcg/tcg-bindings.json',import.meta.url),'utf8'));
 assert.deepEqual(bindings['op-complete-en-P-072'],[626673,17675,'P-072','promo-source','Foil']);
 assert.notEqual(bindings['op-complete-ja-P-072']?.[0],626673);
});

test('PRB conserva il prodotto inglese sulle ristampe verificate',async()=>{
 const bindings=JSON.parse(await readFile(new URL('./optcg/tcg-bindings.json',import.meta.url),'utf8'));
 for(const [id,product] of [
  ['op-optcg-op04-089-bartolomeo-p4',586602],
  ['op-complete-en-OP04-089_p2',586603],
  ['op-complete-ja-OP04-089_p1',586603],
  ['op-complete-en-OP04-100_p3',594350],
  ['op-optcg-op04-100-capone-gang-bege-p3',586483],
  ['op-complete-en-OP05-015_p3',594346],
  ['op-optcg-op05-015-belo-betty-p3',586192],
  ['op-complete-en-OP05-034_p3',594343],
  ['op-optcg-op05-034-baby-5-p3',586899],
  ['op-complete-en-OP05-076_p2',641243],
  ['op-complete-en-OP05-076_p3',641244],
  ['op-OP06-003_p3',593483],
  ['op-complete-ja-OP06-003_p2',593483],
  ['op-optcg-op06-047-charlotte-pudding-alt',654142]
 ])assert.equal(bindings[id][0],product,id);
});
const usd={date:'2026-12-15',quotes:{demo:[123,4]}};
import{test}from'node:test';import assert from'node:assert/strict';import{gunzipSync}from'node:zlib';import{pricePlan,PRICE_FILES}from'./price-publisher.mjs';import{REPOSITORY_ID,makePlan}from'./hosting.mjs';
import {verifyPublishedPrices} from './price-publisher.mjs';
test('Il publisher prezzi conserva tutti gli asset online e modifica soltanto i quattro listini',()=>{
const commit='a'.repeat(40),previous={name:'version',versionBytes:'100',config:{headers:[]},labels:{github_commit:commit,github_repository:REPOSITORY_ID}},files={'/index.html':'b'.repeat(64),'/catalog.js':'c'.repeat(64),'/cards/a.webp':'d'.repeat(64),...Object.fromEntries(PRICE_FILES.map(f=>[f,'e'.repeat(64)]))},guides=[{entries:[{trend:1}]},{entries:[{trend:2}]},usd,structuredClone(usd)],result=pricePlan(previous,files,commit,guides);
assert.deepEqual(result.plan.changed,PRICE_FILES);assert.equal(result.plan.files['/cards/a.webp'],files['/cards/a.webp']);assert.equal(result.plan.files['/index.html'],files['/index.html']);assert.equal(result.payloads.size,4);assert.deepEqual(parseUsd(gunzipSync(result.payloads.get(result.plan.files[PRICE_FILES[2]]))),usd);
for(let i=0;i<2;i++)assert.deepEqual(JSON.parse(gunzipSync(result.payloads.get(result.plan.files[PRICE_FILES[i]]))),guides[i]);
assert.throws(()=>pricePlan(previous,files,'f'.repeat(40),guides),/Pubblicare prima/);
for(const i of [2,3])assert.deepEqual(pricePlan(previous,files,commit,guides,new Set([i])).plan.changed,PRICE_FILES.filter((_,index)=>index!==i));
const partial=pricePlan(previous,files,commit,guides,true);
assert.deepEqual(partial.plan.changed,PRICE_FILES.slice(0,2));
assert.equal(partial.plan.files[PRICE_FILES[2]],files[PRICE_FILES[2]]);
const fresh=pricePlan(previous,result.plan.files,commit,guides);assert.equal(fresh.plan.changed.length,0);
const tree=Object.fromEntries(Object.keys(files).map(f=>[f,'a'.repeat(40)]));assert.equal(makePlan(tree,tree,result.plan.files).files[PRICE_FILES[0]],result.plan.files[PRICE_FILES[0]],'Un push senza modifiche agli abbinamenti riusa il listino aggiornato online');
});

test('Un commit senza abbinamenti nuovi non blocca il listino; gli ID non ancora online vengono rifiutati',async()=>{
const{priceCommit}=await import('./price-publisher.mjs'),base='a'.repeat(40),next='b'.repeat(40),previous={labels:{github_commit:base,github_repository:REPOSITORY_ID}},guides=[{schemaVersion:2,game:'onepiece',currency:'EUR',scope:'A',entries:[{cardId:'a',productId:'A',language:'en',idProduct:1,idExpansion:2,trend:1}]},{schemaVersion:2,game:'pokemon',currency:'EUR',scope:'B',entries:[]},usd,structuredClone(usd)];let reads=0;
assert.equal(await priceCommit(previous,base,guides,()=>assert.fail('Nessuna lettura aggiuntiva')),base);
assert.equal(await priceCommit(previous,next,guides,async file=>{reads++;const i=PRICE_FILES.indexOf(file),copy=structuredClone(guides[i]);if(i===0)copy.entries[0].trend=2;return i===3?serializeUsd(copy).replace("ATLAS_USD","PK_USD"):i===2?serializeUsd(copy):JSON.stringify(copy);}),base);assert.equal(reads,4);
await assert.rejects(()=>priceCommit(previous,next,guides,async()=>JSON.stringify({...guides[0],entries:[]})),/Pubblicare prima/);
});

test('La verifica dei listini ritenta se Firebase serve ancora dati precedenti e controlla i prezzi effettivi',async()=>{
  const commit='a'.repeat(40);
  const previous={name:'sites/atlas/versions/before',versionBytes:'100',config:{},labels:{github_commit:commit,github_repository:REPOSITORY_ID}};
  const version='sites/atlas/versions/current';
  const guides=[{createdAt:'2026-12-12',entries:[{trend:1}]},{createdAt:'2026-12-12',entries:[{trend:2}]},usd,structuredClone(usd)];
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
test('Cambi BCE e conservazione dello storico USD per ID prodotto',async()=>{
 const {ecbRates,mergeUsdHistory}=await import('./tcgplayer.mjs');
 const fx=ecbRates('<Cube time="2026-12-11"><Cube currency="USD" rate="1.25"/></Cube>');
 assert.equal(fx['2026-12-11'],1.25);
 assert.throws(()=>ecbRates('<html/>'));
 const current={date:'2026-12-14',quotes:{abc:[10,5],def:[11,null]},fx};
 mergeUsdHistory(current,{date:'2026-12-11',quotes:{abc:[10,4]},history:{'2025-01-01':{10:8}}});
 assert.deepEqual(current.history,{'2026-12-11':{10:4},'2026-12-14':{10:5}});
 assert.deepEqual(parseUsd(serializeUsd(current)),current);
});
