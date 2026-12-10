import{test}from'node:test';import assert from'node:assert/strict';import{createContext,Script,runInContext}from'node:vm';import{readFile}from'node:fs/promises';
const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),library=await readFile(new URL('../public/library.js',import.meta.url),'utf8');
function api(){let context=createContext({Intl,URL});new Script(source).runInContext(context);return runInContext('({emptyLibrary,validateLibrary,assignFavoriteLists,saveFavoriteSelection,clearFavoriteList,portableList,importListContent})',context);}
test('Collezione migra le liste senza perdere i contenuti e registra prezzi validati e portabili',()=>{
const a=api(),old={schemaVersion:2,listOrder:'newest-first',lists:[{id:'one',name:'Personale',favorites:['a'],notes:{a:'x'}}],defaultListId:'one'},migrated=a.validateLibrary(old),personal=migrated.lists.find(l=>l.kind==='collection');
assert.equal(personal.name,'Collezione');assert.equal(migrated.lists[0].notes.a,'x');assert.equal(a.validateLibrary(migrated).lists.length,2);
let added=a.saveFavoriteSelection(migrated,'card',['one',personal.id]);assert.equal(added.lists.find(l=>l.kind==='collection').purchases.card,1);
added=a.saveFavoriteSelection(added,'other',[personal.id],2.359);assert.equal(added.lists.find(l=>l.kind==='collection').purchases.other,2.36);
added=a.saveFavoriteSelection(added,'other',[personal.id],3.50);assert.equal(added.lists.find(l=>l.kind==='collection').purchases.other,3.50);
added=a.assignFavoriteLists(added,'other',['one',personal.id]);assert.equal(added.lists.find(l=>l.kind==='collection').purchases.other,3.50);
for(let price of[-1,Infinity,'no',1000001])assert.throws(()=>a.saveFavoriteSelection(migrated,'bad',[personal.id],price));
const cards=[{id:'card',game:'onepiece',code:'OP01-001'},{id:'other',game:'onepiece',code:'OP01-002'}],list=added.lists.find(l=>l.kind==='collection'),file=a.portableList(list,cards),imported=a.importListContent(a.emptyLibrary(),'collection',file,cards);
assert.equal(imported.lists.find(l=>l.kind==='collection').purchases.other,3.50);assert.equal(file.cards[0].purchasePrice,1);
const cleared=a.clearFavoriteList(added,personal.id);assert.equal(Object.keys(cleared.lists.find(l=>l.kind==='collection').purchases).length,0);
const removed=a.saveFavoriteSelection(added,'card',['one']);assert.equal(removed.lists.find(l=>l.kind==='collection').purchases.card,undefined);
});
test('Il merge fra dispositivi conserva prezzi remoti e modifiche locali indipendenti',()=>{
const context=createContext({});new Script(library).runInContext(context);const merge=context.TCG_LIBRARIES.mergeLibraries;
const make=p=>({schemaVersion:2,listOrder:'newest-first',lists:[{id:'collection',name:'Collezione',kind:'collection',favorites:['a','b'],notes:{},purchases:p}],defaultListId:null});
const result=merge(make({a:1,b:1}),make({a:2,b:1}),make({a:1,b:3}));assert.deepEqual(JSON.parse(JSON.stringify(result.lists[0].purchases)),{a:2,b:3});
});
