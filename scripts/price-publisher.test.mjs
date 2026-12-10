import{test}from'node:test';import assert from'node:assert/strict';import{gunzipSync}from'node:zlib';import{pricePlan,PRICE_FILES}from'./price-publisher.mjs';import{REPOSITORY_ID,makePlan}from'./hosting.mjs';
test('Il publisher prezzi conserva tutti gli asset online e modifica soltanto i due listini',()=>{
const commit='a'.repeat(40),previous={name:'version',versionBytes:'100',config:{headers:[]},labels:{github_commit:commit,github_repository:REPOSITORY_ID}},files={'/index.html':'b'.repeat(64),'/catalog.js':'c'.repeat(64),'/cards/a.webp':'d'.repeat(64),...Object.fromEntries(PRICE_FILES.map(f=>[f,'e'.repeat(64)]))},guides=[{entries:[{trend:1}]},{entries:[{trend:2}]}],result=pricePlan(previous,files,commit,guides);
assert.deepEqual(result.plan.changed,PRICE_FILES);assert.equal(result.plan.files['/cards/a.webp'],files['/cards/a.webp']);assert.equal(result.plan.files['/index.html'],files['/index.html']);assert.equal(result.payloads.size,2);
for(let i=0;i<2;i++)assert.deepEqual(JSON.parse(gunzipSync(result.payloads.get(result.plan.files[PRICE_FILES[i]]))),guides[i]);
assert.throws(()=>pricePlan(previous,files,'f'.repeat(40),guides),/Pubblicare prima/);
const fresh=pricePlan(previous,result.plan.files,commit,guides);assert.equal(fresh.plan.changed.length,0);
const tree=Object.fromEntries(Object.keys(files).map(f=>[f,'a'.repeat(40)]));assert.equal(makePlan(tree,tree,result.plan.files).files[PRICE_FILES[0]],result.plan.files[PRICE_FILES[0]],'Un push senza modifiche agli abbinamenti riusa il listino aggiornato online');
});
