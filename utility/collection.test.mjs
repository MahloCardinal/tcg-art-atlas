import{test}from'node:test';import assert from'node:assert/strict';import{createContext,Script,runInContext}from'node:vm';import{readFile}from'node:fs/promises';
import {appSource as source} from './app-source.mjs';
const library=await readFile(new URL('../public/library.js',import.meta.url),'utf8');
test('Valore stimato usa TCGplayer solo in assenza di prezzi Cardmarket per la stampa inglese',async()=>{
  const prices=await readFile(new URL('../public/prices.js',import.meta.url),'utf8');
  const context=createContext({loadMarketUSD:async()=>({onepiece:{
    fx:{'2026-01-02':1.25,'2026-01-01':1.1},quotes:{a:[10,99],b:[11,5],c:[12,10]}
  }})});
  new Script(prices).runInContext(context);
  context.pricesWithHistory=async()=>({createdAt:'2026-01-02',entries:[
    {cardId:'a',language:'en',productId:'op',trend:3}
  ]});
  const favorites=['a','b','c'];
  const cards=new Map(favorites.map(id=>[id,{game:'onepiece',setId:'op',imageLanguage:'en'}]));
  const result=await context.collectionValue({favorites,prints:{c:{language:'ja'}}},cards);
  assert.equal(result.value,7);
  assert.equal(result.rate,1.25);
  assert.equal(result.missing,1);
});
test('Le liste iniziali seguono la lingua finché il nome non viene personalizzato',()=>{
  const context=createContext({Intl,URL});
  new Script(source).runInContext(context);
  const api=runInContext('({emptyLibrary,validateLibrary,listDisplayName})',context);
  const guest=api.emptyLibrary();
  const account=api.emptyLibrary();
  context.TCG_I18N={t:name=>name==='Preferiti'?'Favourites':'Collection'};
  assert.equal(api.listDisplayName(guest.lists[0]),'Favourites');
  assert.equal(api.listDisplayName(account.lists[1]),'Collection');
  guest.lists[0].customName=true;
  const saved=api.validateLibrary(JSON.parse(JSON.stringify(guest)));
  context.TCG_I18N.t=name=>name==='Preferiti'?'Favoris':'Collection';
  assert.equal(api.listDisplayName(saved.lists[0]),'Preferiti');
  assert.equal(api.listDisplayName(account.lists[0]),'Favoris');
  assert.equal(api.listDisplayName({id:'collection',name:'Album'}),'Album');
});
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
added.lists.find(l=>l.kind==='collection').prints.card={product:'OP01',language:'ja'};
const cards=[{id:'card',game:'onepiece',code:'OP01-001'},{id:'other',game:'onepiece',code:'OP01-002'}],list=added.lists.find(l=>l.kind==='collection'),file=a.portableList(list,cards),imported=a.importListContent(a.emptyLibrary(),'collection',file,cards);
assert.equal(imported.lists.find(l=>l.kind==='collection').purchases.other,3.50);assert.equal(file.cards[0].purchasePrice,0);
const cleared=a.clearFavoriteList(added,personal.id);assert.equal(Object.keys(cleared.lists.find(l=>l.kind==='collection').purchases).length,0);
assert.equal(imported.lists.find(l=>l.kind==='collection').prints.card.language,'ja');
const removed=a.saveFavoriteSelection(added,'card',['one']);
assert.equal(removed.lists.find(l=>l.kind==='collection').purchases.card,undefined);
assert.equal(removed.lists.find(l=>l.kind==='collection').prints.card,undefined);
assert.ok(removed.lists.find(l=>l.id==='one').favorites.includes('card'));
});
test('La stessa carta conserva prezzi e associazioni indipendenti in due Collezioni',()=>{
  const a=api(),library=a.emptyLibrary();
  library.lists.unshift({id:'japan',name:'Giappone',kind:'collection',favorites:[],notes:{},purchases:{},prints:{}});
  library.defaultCollectionId='japan';
  library.preferences={game:'onepiece',language:'fr',savedAt:5};
  const first=a.assignFavoriteLists(library,'card',['collection'],2.5,'collection');
  const second=a.assignFavoriteLists(first,'card',['collection','japan'],4.1,'japan');
  const saved=a.validateLibrary(second);
  assert.equal(saved.lists.find(list=>list.id==='collection').purchases.card,2.5);
  assert.equal(saved.lists.find(list=>list.id==='japan').purchases.card,4.1);
  assert.equal(saved.defaultCollectionId,'japan');
  assert.equal(saved.preferences.game,'onepiece');
  assert.equal(saved.preferences.language,'fr');
  const removed=a.assignFavoriteLists(saved,'card',['collection']);
  assert.equal(removed.lists.find(list=>list.id==='japan').purchases.card,undefined);
  assert.equal(removed.lists.find(list=>list.id==='collection').purchases.card,2.5);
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
const moved=make({a:1,b:1}),added=make({a:1,b:3,c:5});
moved.lists[0].favorites.reverse();
added.lists[0].favorites.push('c');
const reordered=merge(make({a:1,b:1}),moved,added).lists[0];
assert.deepEqual([...reordered.favorites],['b','a','c']);
assert.equal(reordered.purchases.b,3);
assert.equal(reordered.purchases.c,5);
const result=merge(make({a:1,b:1}),make({a:2,b:1}),make({a:1,b:3}));assert.deepEqual(JSON.parse(JSON.stringify(result.lists[0].purchases)),{a:2,b:3});
const base={...make({}),preferences:{game:'pokemon',language:'en',savedAt:1}};
const local={...base,preferences:{game:'onepiece',language:'en',savedAt:2}};
const remote={...base,preferences:{game:'pokemon',language:'it',savedAt:3}};
assert.equal(merge(base,local,remote).preferences.language,'it');
assert.equal(merge(base,local,base).preferences.game,'onepiece');
});
test('Il prezzo digitato accetta punto e virgola, fino a 999999,99',()=>{
  const a=api();
  assert.equal(a.parsePurchaseInput('0'),0);
  assert.equal(a.parsePurchaseInput('',{optional:true}),0);
  assert.throws(()=>a.parsePurchaseInput(',',{optional:true}));
  const saved=a.saveFavoriteSelection(a.emptyLibrary(),'free',['collection'],a.parsePurchaseInput('',{optional:true}));
  assert.equal(a.validateLibrary(saved).lists.find(l=>l.kind==='collection').purchases.free,0);
  assert.equal(a.parsePurchaseInput('1,5'),1.5);
  assert.equal(a.parsePurchaseInput('999999,99'),999999.99);
  assert.equal(a.parsePurchaseInput('1.20'),1.2);
  assert.equal(a.parsePurchaseInput('1,'),1);
  assert.equal(a.parsePurchaseInput('1.'),1);
  for(const value of ['1,234','1000000','-1','1e2',' 1',''])assert.throws(()=>a.parsePurchaseInput(value));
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

test('Tasche indipendenti per formato, sincronizzazione e rimozione dalla lista',()=>{
 const a=api(),base=a.emptyLibrary(),list=base.lists[0];
 list.favorites=['a','b','c'];
 list.binder={size:2,color:'#abcdef',compact:true,slots:{2:{0:'a',1:'a',2:'missing'},3:{4:'a'}}};
 const clean=a.validateLibrary(JSON.parse(JSON.stringify(base)));
 const read=data=>data.lists.find(l=>l.id===list.id).binder.slots;
 assert.deepEqual({...read(clean)[2]},{0:'a'});
 assert.equal(read(clean)[3][4],'a');
 const mine=structuredClone(clean),other=structuredClone(clean);
 read(mine)[2][1]='b';read(other)[2][2]='c';
 const ctx=createContext({});new Script(library).runInContext(ctx);
 const merged=ctx.TCG_LIBRARIES.mergeLibraries(clean,mine,other);
 assert.deepEqual({...read(merged)[2]},{0:'a',1:'b',2:'c'});
 const removed=a.assignFavoriteLists(merged,'a',[]);
 assert.deepEqual({...read(removed)[2]},{1:'b',2:'c'});
 assert.equal(read(removed)[3][4],undefined);
});

test('Valuta account e pagine vuote sopravvivono al salvataggio e al merge',()=>{
 const a=api(),base=a.emptyLibrary();
 const ctx=createContext({});new Script(library).runInContext(ctx);
 const mine=structuredClone(base),remote=structuredClone(base);
 remote.currency='USD';
 mine.lists[0].favorites=['card'];
 mine.lists[0].binder={size:2,pages:{2:4},slots:{2:{0:'card'},3:{27:'card'}}};
 const stored=a.validateLibrary(JSON.parse(JSON.stringify(mine)));
 assert.equal(stored.lists[0].binder.pages[2],4);
 assert.equal(stored.lists[0].binder.pages[3],4);
 const combined=a.validateLibrary(ctx.TCG_LIBRARIES.mergeLibraries(base,stored,remote));
 assert.equal(combined.currency,'USD');
 assert.equal(combined.lists[0].binder.pages[2],4);
 const shortened=structuredClone(combined);
 shortened.lists[0].binder.pages[2]=3;
 for(const [local,remote] of [[combined,shortened],[shortened,combined]]){
   const merged=ctx.TCG_LIBRARIES.mergeLibraries(combined,local,remote);
   assert.equal(merged.lists[0].binder.pages[2],3);
 }
 const changed=structuredClone(combined);changed.currency='EUR';
 assert.equal(ctx.TCG_LIBRARIES.mergeLibraries(combined,changed,combined).currency,'EUR');
 changed.currency='invalid';
 assert.equal(a.validateLibrary(changed).currency,undefined);
});

test('Quaderno: dieci facciate vuote totali per formato, senza perdere le carte',()=>{
 const apiContext=createContext({Intl,URL});new Script(source).runInContext(apiContext);
 const {cleanBinder,emptyBinderPages}=runInContext('({cleanBinder,emptyBinderPages})',apiContext);
 const {binder}=cleanBinder({size:2,pages:{2:18,3:10},slots:{2:{0:'a',1:'b',65:'c'},3:{}}},['a','b','c']);
 assert.equal(emptyBinderPages(binder),10);
 assert.equal(binder.pages[2],12);
 assert.equal(binder.pages[3],10);
 assert.deepEqual({...binder.slots[2]},{0:'a',1:'b',45:'c'});
 const reduced=cleanBinder(binder,['c']).binder;
 assert.equal(reduced.pages[2],11);
 assert.equal(reduced.slots[2][41],'c');
});
