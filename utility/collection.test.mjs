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

test('Quaderno: inserimento, rimozione di una griglia piena e ultima facciata',()=>{
 const ctx=createContext({Intl,URL});new Script(source).runInContext(ctx);
 const edit=runInContext('editBinderPage',ctx);
 const a=api(),data=a.emptyLibrary(),list=data.lists[0];
 list.favorites=['a','b','c'];
 const b=list.binder={size:2,pages:{2:3,3:1},slots:{2:{0:'a',5:'b',11:'c'},3:{1:'a'}}};
 assert.equal(edit(b,1,true),true);
 assert.deepEqual({...b.slots[2]},{0:'a',9:'b',15:'c'});
 assert.equal(edit(b,2,false),true);
 assert.deepEqual({...b.slots[2]},{0:'a',11:'c'});
 assert.equal(edit(b,3,false),false);
 assert.equal(edit(b,-1,true),false);
 const before=structuredClone(data);
 for(let i=0;i<3;i++)assert.equal(edit(b,0,false),true);
 assert.deepEqual({...b.slots[2]},{});
 assert.deepEqual(b.slots[3],{1:'a'});
 assert.deepEqual(list.favorites,['a','b','c']);
 new Script(library).runInContext(ctx);
 const merged=ctx.TCG_LIBRARIES.mergeLibraries(before,data,before);
 assert.equal(a.validateLibrary(merged).lists[0].binder.pages[2],0);
 assert.equal(edit(b,0,true),true);
 assert.equal(b.pages[2],1);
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

test('I filtri delle liste si combinano senza alterare importi o posti nel quaderno',()=>{
  const context=createContext({Intl,URL});
  new Script(source).runInContext(context);
  const {listCardSelection, listSpending}=runInContext('({listCardSelection,listSpending})',context);
  const list={favorites:['a','b','c','d'],binder:{slots:{3:{0:'a',1:'b'}}}};
  const collections=[
    {kind:'collection',favorites:['a','x'],purchases:{a:2,x:12}},
    {kind:'collection',favorites:['d'],purchases:{d:3}}
  ];
  const owned=new Set(collections.flatMap(l=>l.favorites));
  const filter=(checks,prices=new Set(['b','d']))=>listCardSelection(list.favorites,owned,prices,checks);
  assert.deepEqual([...filter({absent:true}).visible],['b','c']);
  assert.deepEqual([...filter({unpriced:true}).visible],['b','d']);
  assert.deepEqual([...filter({absent:true,unpriced:true}).visible],['b']);
  assert.deepEqual(list.binder.slots[3],{0:'a',1:'b'});
  assert.equal(filter({},new Set()).unpriced,false);
  assert.equal(filter({},new Set(list.favorites)).unpriced,false);
  assert.equal(filter({unpriced:true},new Set(['a','d'])).absent,false);
  assert.equal(listCardSelection([],owned,new Set(),{}).absent,false);
  assert.equal(listSpending(list),0);
  assert.equal(listSpending(collections[0]),14);
});

test('Importazione ospite aggiuntiva, ripetibile e separata dalle preferenze account',async()=>{
  const context=createContext({Intl,URL,crypto,TextEncoder});
  new Script(source).runInContext(context);
  const {emptyLibrary,validateLibrary,guestListCopies,appendGuestLists}=runInContext(
    '({emptyLibrary,validateLibrary,guestListCopies,appendGuestLists})',context);
  const guest=emptyLibrary();
  assert.equal((await guestListCopies(guest)).length,0);
  Object.assign(guest.lists[0],{favorites:['a'],notes:{a:'Nota'},binder:{size:2,slots:{2:{3:'a'}}}});
  Object.assign(guest.lists[1],{favorites:['b'],purchases:{b:2.5},prints:{b:{product:'base',language:'en'}}});
  guest.lists.push({id:'extra',kind:'favorites',name:'Nuova',favorites:[],notes:{}});
  const account=validateLibrary(emptyLibrary());
  account.defaultListId='preferiti';
  account.lists[0].favorites=['online'];
  const original=JSON.stringify(account);
  const copies=await guestListCopies(validateLibrary(guest));
  const result=appendGuestLists(account,copies);
  assert.equal(JSON.stringify(account),original);
  assert.equal(result.defaultListId,'preferiti');
  assert.equal(result.lists.length,5);
  assert.equal(result.lists[0].favorites[0],'online');
  assert.equal(result.lists[2].name,'Preferiti (1)');
  assert.equal(result.lists[2].notes.a,'Nota');
  assert.equal(result.lists[2].binder.slots[2][3],'a');
  assert.equal(result.lists[3].name,'Collezione (1)');
  assert.equal(result.lists[3].purchases.b,2.5);
  assert.equal(result.lists[3].prints.b.language,'en');
  assert.equal(result.lists[4].name,'Nuova');
  result.lists[2].name='Rinominata';
  const again=appendGuestLists(result,await guestListCopies(validateLibrary(guest)));
  assert.equal(again.lists.length,5);
  assert.equal(again.lists[2].name,'Rinominata');
  assert.equal(guest.lists[0].name,'Preferiti');
});

test('Importazione senza liste predefinite intatte e con primo suffisso libero',async()=>{
  const context=createContext({Intl,URL,crypto,TextEncoder});
  new Script(source).runInContext(context);
  const api=runInContext('({emptyLibrary,validateLibrary,guestListCopies,appendGuestLists,validListName})',context);
  const guest=api.emptyLibrary();
  guest.lists[0].favorites.push('card');
  const account=api.emptyLibrary();
  for(const n of [1,2,4])account.lists.push({id:'f'+n,name:'Preferiti ('+n+')',favorites:[],notes:{}});
  const copies=await api.guestListCopies(api.validateLibrary(guest));
  const result=api.appendGuestLists(api.validateLibrary(account),copies);
  assert.equal(result.lists.length,6);
  assert.equal(result.lists[5].name,'Preferiti (3)');
  assert.ok(!api.validListName('123456789012345 (1)'));
  assert.ok(api.validListName('123456789012345'));
  assert.ok(!api.validListName('1234567890123456'));
  result.lists[5].name='L'.repeat(80);
  assert.equal(api.validateLibrary(result).lists[5].name.length,80);
});

test('Una lista ospite aggiornata conserva dati, eliminazioni e identità online',async()=>{
  const context=createContext({Intl,URL,crypto,TextEncoder});
  new Script(source).runInContext(context);
  new Script(library).runInContext(context);
  const api=runInContext('({emptyLibrary,validateLibrary,guestListCopies,appendGuestLists,mergeLibraries})',context);
  const original=api.validateLibrary(api.emptyLibrary()),guest=api.validateLibrary(api.emptyLibrary());
  const list=guest.lists[1];
  Object.assign(list,{favorites:['a','b'],notes:{a:'ospite'},purchases:{a:5,b:7}});
  const copy=async(origin='browser')=>api.guestListCopies(guest,origin);
  const first=api.appendGuestLists(original,await copy());
  const remote=api.validateLibrary(first),saved=remote.lists[2];
  saved.favorites=['a'];saved.name='Modificata';saved.notes.a='online';saved.purchases.a=22;
  list.favorites.push('c');list.purchases.c=10; list.notes.c='nuova';
  const copies=await copy();
  assert.equal(copies[0].id,saved.id);
  const preview=[],updated=api.appendGuestLists(remote,copies,preview);
  assert.deepEqual([...preview[0].favorites],['c']);
  assert.deepEqual([...updated.lists[2].favorites],['a','c']);
  assert.equal(updated.lists[2].purchases.a,22);
  assert.equal(updated.lists[2].purchases.c,10);
  assert.equal(updated.lists[2].notes.a,'online');
  assert.equal(updated.lists[2].notes.c,'nuova');
  assert.equal(updated.lists[2].name,'Modificata');
  const parallel=api.appendGuestLists(original,copies);
  const merged=api.mergeLibraries(original,parallel,remote);
  assert.deepEqual([...merged.lists[2].favorites],['a','c']);
  assert.equal(merged.lists[2].purchases.a,22);
  const deleted={...remote,lists:remote.lists.slice(0,2)};
  assert.equal(api.appendGuestLists(deleted,copies).lists.length,2);
  assert.equal(api.mergeLibraries(original,parallel,deleted).lists.length,2);
  const device=api.appendGuestLists(original,await copy('other'));
  const joint=api.mergeLibraries(original,device,parallel);
  assert.equal(new Set(joint.lists.map(l=>l.id)).size,4);
  assert.equal(new Set(joint.lists.map(l=>l.name)).size,4);
});

test('Gli importi sono locali alla lista e la valuta non si separa dal valore',()=>{
  const context=createContext({Intl,URL});
  new Script(source).runInContext(context);
  const {listSpending,listAmount}=runInContext('({listSpending,listAmount})',context);
  const list={kind:'collection',favorites:['a','b'],purchases:{a:999999.99,b:999999.99,c:99}};
  assert.equal(listSpending(list),1999999.98);
  for(const lang of ['it-IT','en-GB','fr-FR'])for(const currency of ['EUR','USD']){
    const amount=listAmount(listSpending(list),currency,1.25,lang);
    assert.equal(amount[1],'\u00a0');
    assert.equal(amount.slice(2),(currency==='USD'?2499999.975:1999999.98).toLocaleString(lang,{minimumFractionDigits:2,maximumFractionDigits:2}));
  }
});

test('Una copia con ID del vecchio formato viene riconosciuta anche dopo una nuova aggiunta ospite',async()=>{
  const context=createContext({Intl,URL,crypto,TextEncoder});
  new Script(source).runInContext(context);
  const api=runInContext('({emptyLibrary,validateLibrary,guestListCopies,guestImportId,appendGuestLists})',context);
  const account=api.validateLibrary(api.emptyLibrary()),guest=api.validateLibrary(api.emptyLibrary());
  guest.lists[0].favorites=['first'];
  const old=await api.guestImportId(guest.lists[0]);
  account.lists.push({...guest.lists[0],id:old,name:'Preferiti (1)',customName:true});
  guest.lists[0].favorites=['first','second'];
  const copies=await api.guestListCopies(guest,'device',account,{});
  const result=api.appendGuestLists(account,copies);
  assert.equal(result.lists.length,3);
  assert.equal(result.lists[2].id,old);
  assert.deepEqual([...result.lists[2].favorites],['first','second']);
});

test('Il valore distingue prodotto e lingua e conserva il fallback inglese della stampa',async()=>{
  const prices=await readFile(new URL('../public/prices.js',import.meta.url),'utf8');
  const context=createContext({loadMarketUSD:async()=>({onepiece:{fx:{today:2},quotes:{card:[0,14]}}})});
  new Script(prices).runInContext(context);
  context.pricesWithHistory=async()=>({entries:[{cardId:'card',language:'ja',productId:'alt',trend:4},{cardId:'card',language:'en',productId:'set',trend:20}]});
  const cards=new Map(['ja','en'].map(lang=>['card@lang-'+lang,{game:'onepiece',setId:'alt',imageLanguage:lang,basePrintId:'card'}]));
  const list={favorites:[...cards.keys()]};
  const result=await context.collectionValue(list,cards);
  assert.equal(result.value,11);
  assert.equal(result.missing,0);
  list.prints={'card@lang-ja':{product:'other',language:'ja'}};
  const next=await context.collectionValue(list,cards);
  assert.equal(next.value,7);
  assert.equal(next.missing,1);
});

test('Il pulsante acquisto distingue appartenenza globale e lista destinataria',()=>{
  const a={id:'a',name:'A',favorites:['card']},b={id:'b',name:'B',favorites:[]};
  const collection={lists:[a,b]};
  const ctx=createContext({ownedView:()=>false,activeList:()=>a,collection,
    personalLists:()=>collection.lists,ownedIds:new Set(['card']),listDisplayName:list=>list.name});
  new Script(source.slice(source.indexOf('function purchaseAction('),source.indexOf('function memberLists('))).runInContext(ctx);
  const action=()=>ctx.purchaseAction('card');
  assert.equal(action().label,'Gestisci collezioni');
  collection.defaultCollectionId='b';
  assert.equal(action().owned,false);
  assert.match(action().label,/^Aggiungi alla collezione .*B$/);
  b.favorites.push('card');
  assert.equal(action().owned,true);
  assert.match(action().label,/^Rimuovi dalla collezione .*B$/);
  ctx.ownedView=()=>true;
  assert.equal(action().target,a);
});
