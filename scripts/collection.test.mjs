import{test}from'node:test';import assert from'node:assert/strict';import{createContext,Script,runInContext}from'node:vm';import{readFile}from'node:fs/promises';
const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),library=await readFile(new URL('../public/library.js',import.meta.url),'utf8');
function api(){let context=createContext({Intl,URL});new Script(source).runInContext(context);return runInContext('({emptyLibrary,validateLibrary,assignFavoriteLists,saveFavoriteSelection,listChangeMessages,clearFavoriteList,portableList,importListContent,parsePurchaseInput,purchaseInputValue})',context);}
test('Collezione migra le liste senza perdere i contenuti e registra prezzi validati e portabili',()=>{
const a=api(),old={schemaVersion:2,listOrder:'newest-first',lists:[{id:'one',name:'Personale',favorites:['a'],notes:{a:'x'}}],defaultListId:'one'},migrated=a.validateLibrary(old),personal=migrated.lists.find(l=>l.kind==='collection');
assert.equal(personal.name,'Collezione');assert.equal(migrated.lists[0].notes.a,'x');assert.equal(a.validateLibrary(migrated).lists.length,2);
assert.throws(()=>a.saveFavoriteSelection(migrated,'card',['one',personal.id]),/Prezzo di acquisto non valido/);
let added=a.saveFavoriteSelection(migrated,'card',['one',personal.id],0);assert.equal(added.lists.find(l=>l.kind==='collection').purchases.card,0);
added=a.saveFavoriteSelection(added,'other',[personal.id],2.359);assert.equal(added.lists.find(l=>l.kind==='collection').purchases.other,2.36);
added=a.saveFavoriteSelection(added,'other',[personal.id],3.50);assert.equal(added.lists.find(l=>l.kind==='collection').purchases.other,3.50);
added=a.assignFavoriteLists(added,'other',['one',personal.id]);assert.equal(added.lists.find(l=>l.kind==='collection').purchases.other,3.50);
for(let price of[-1,Infinity,'no',1000000])assert.throws(()=>a.saveFavoriteSelection(migrated,'bad',[personal.id],price));
const cards=[{id:'card',game:'onepiece',code:'OP01-001'},{id:'other',game:'onepiece',code:'OP01-002'}],list=added.lists.find(l=>l.kind==='collection'),file=a.portableList(list,cards),imported=a.importListContent(a.emptyLibrary(),'collection',file,cards);
assert.equal(imported.lists.find(l=>l.kind==='collection').purchases.other,3.50);assert.equal(file.cards[0].purchasePrice,0);
const cleared=a.clearFavoriteList(added,personal.id);assert.equal(Object.keys(cleared.lists.find(l=>l.kind==='collection').purchases).length,0);
added.lists.find(l=>l.kind==='collection').prints.card={product:'OP01',language:'ja'};
const removed=a.saveFavoriteSelection(added,'card',['one']);
assert.equal(removed.lists.find(l=>l.kind==='collection').purchases.card,undefined);
assert.equal(removed.lists.find(l=>l.kind==='collection').prints.card,undefined);
assert.ok(removed.lists.find(l=>l.id==='one').favorites.includes('card'));
});
test('Le notifiche identificano la carta e soltanto le liste effettivamente modificate',()=>{
  const a=api(),lists=[{id:'one',name:'Preferiti'},{id:'two',name:'Set nuovi'},{id:'collection',name:'Collezione',kind:'collection'}];
  assert.deepEqual(Array.from(a.listChangeMessages('Karoo',lists,['one','collection'],['two'])),['Karoo rimosso da Preferiti','Karoo inserito in Set nuovi','Karoo rimosso dalla Collezione']);
  assert.deepEqual(Array.from(a.listChangeMessages('Karoo',lists,[],['collection'])),['Karoo inserito nella Collezione']);
  assert.equal(a.listChangeMessages('Karoo',lists,['one'],['one']).length,0);
});
test('Il merge fra dispositivi conserva prezzi remoti e modifiche locali indipendenti',()=>{
const context=createContext({});new Script(library).runInContext(context);const merge=context.TCG_LIBRARIES.mergeLibraries;
const make=p=>({schemaVersion:2,listOrder:'newest-first',lists:[{id:'collection',name:'Collezione',kind:'collection',favorites:['a','b'],notes:{},purchases:p}],defaultListId:null});
const result=merge(make({a:1,b:1}),make({a:2,b:1}),make({a:1,b:3}));assert.deepEqual(JSON.parse(JSON.stringify(result.lists[0].purchases)),{a:2,b:3});
});
test('Il prezzo digitato usa solo cifre e virgola, fino a 999999,99',()=>{
  const a=api();
  assert.equal(a.parsePurchaseInput('0'),0);
  assert.equal(a.parsePurchaseInput('1,5'),1.5);
  assert.equal(a.parsePurchaseInput('999999,99'),999999.99);
  for(const value of ['1.20','1,234','1000000','-1','1e2','1,',' 1',''])assert.throws(()=>a.parsePurchaseInput(value));
  assert.equal(a.purchaseInputValue(12.35),'12,35');
});
test('La cancellazione dell’account svuota le liste prima di cancellare l’identità',async()=>{
  const context=createContext({});
  new Script(library).runInContext(context);
  const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  const libraryStore=new context.TCG_LIBRARIES.AccountLibraries({storage,guestKey:'test',empty:api().emptyLibrary,validate:v=>v,onChange(){}});
  const uid='demo',calls=[];
  values.set(libraryStore.key(uid),'{}');
  values.set(libraryStore.key(null),'guest');
  libraryStore.scope={uid,ready:true,pending:false,value:{}};
  await assert.rejects(libraryStore.deleteAccount('another',()=>{},()=>{}));
  await assert.rejects(libraryStore.deleteAccount(uid,async()=>{throw Error('offline');},async()=>calls.push('identity')));
  assert.deepEqual(calls,[]);
  assert.ok(values.has(libraryStore.key(uid)));
  await libraryStore.deleteAccount(uid,async()=>calls.push('lists'),async()=>calls.push('identity'));
  assert.deepEqual(calls,['lists','identity']);
  assert.equal(values.has(libraryStore.key(uid)),false);
  assert.equal(values.get(libraryStore.key(null)),'guest');
});
