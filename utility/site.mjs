import {loadCatalog} from './catalog.mjs';
import http from 'node:http';
import path from 'node:path';
import {readFile,readdir,stat,open} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {Script,createContext,runInContext} from 'node:vm';
import assert from 'node:assert/strict';
import '../public/review-notes.js';
import {cleanupHostingVersions,readObservations} from './firebase.mjs';
import {auditGuide,buildGuide,OP18_BINDINGS,EDITIONS,OP17_BINDINGS,OP17_EDITIONS,SET_MARKETS,curatedBindings,marketCode,marketEdition,languageReport} from './cardmarket.mjs';
import {validatePlan,HOSTING_STORAGE_LIMIT} from './hosting.mjs';
import {auditPokemonGuide} from './cardmarket-pokemon.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const site=path.join(root,'public');
const readCatalog=loadCatalog;
async function check(){
  const inventoryIndex=process.argv.indexOf('--hosting-inventory');
  const inventory=inventoryIndex<0?null:JSON.parse(await readFile(path.resolve(process.argv[inventoryIndex+1]),'utf8'));
  if(inventory)validatePlan(inventory);
  const changedImages=new Set(inventory?.changed.map(name=>name.slice(1)));
  const catalog=await readCatalog();const {appSource:app}=await import('./app-source.mjs');new Script(await readFile(path.join(site,'auth.js'),'utf8'),{filename:'auth.js'});
  auditPokemonGuide(catalog,JSON.parse(await readFile(path.join(site,'cardmarket-pokemon-prices.json'),'utf8')));
  for(const file of ['translations.js','i18n.js','filter-worker.js'])new Script(await readFile(path.join(site,file),'utf8'),{filename:file});
  const ids=new Set(),images=new Set(['logos/pokemon/pokemon_logo.webp','logos/onepiece/onepiece_logo.webp','logos/tcg_art_atlas_logo.webp','logos/tcg_art_atlas_symbol.webp','logos/app_icon.webp','home-background.webp','catalog-background.webp','cookie.webp']);
  const layout=await readFile(path.join(site,'layout.css'),'utf8');
  for(const [,icon] of layout.matchAll(/url\("\.\/(logos\/nav_\w+\.webp)"\)/g))images.add(icon);
  const sets=new Map(catalog.sets.map(s=>[s.game+':'+s.id,s]));assert.equal(sets.size,catalog.sets.length);
  const products=new Map(catalog.products.map(p=>[p.game+':'+p.id,p]));assert.equal(products.size,catalog.products.length);
  const populatedSets=new Set(), populatedProducts=new Set(), translations=new Map();
  const obsolete=/\bbase[1-9]\d*\b/i;assert.ok(!obsolete.test(JSON.stringify(catalog)),'Identificatore espansione obsoleto nel catalogo');
  for(const product of products.values())assert.ok(sets.has(product.game+':'+product.setId),'Prodotto senza set unificato');
  const artistAliases=new Map(Object.entries(catalog.illustratorAliases||{}).map(([alias,name])=>[alias.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),name]));
  const printedRecords=new Set();
  for(const card of catalog.cards){
    const record=JSON.stringify(Object.fromEntries(Object.keys(card).filter(key=>key!=='id').sort().map(key=>[key,card[key]])));assert.ok(!printedRecords.has(record),'Stampa duplicata: '+card.id);printedRecords.add(record);
    const artistName=String(card.illustrator||'').trim().replace(/\s+/g,' '),artistKey=artistName.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();assert.equal(artistAliases.get(artistKey)||artistName,artistName,'Illustratore non normalizzato: '+card.id);
    assert.ok(card.id&&!ids.has(card.id));ids.add(card.id);assert.ok(sets.has(card.game+':'+card.setId));assert.ok(card.imageWidth>0&&card.imageHeight>0);
    for(const key of ['thumbnail','assetPath','reviewNote','sourceUrl','catalogReference','printSources','imageHasSample'])assert.ok(!(key in card),'Metadato privato nel frontend: '+key);
    if(card.game==='pokemon'&&card.category==='Pokemon')assert.ok(card.types.length,'Pokemon senza tipo: '+card.id);
    const views=card.imageVersions||[{image:card.image,language:card.imageLanguage}];assert.equal(new Set(views.map(v=>v.language)).size,views.length);assert.ok(views.some(v=>v.image===card.image));
    for(const view of views){
      assert.ok(view.image.startsWith('cards/'+card.game+'/'));assert.match(path.basename(view.image),/^[A-Z0-9]+(?:_[A-Z0-9]+)*\.webp$/);
      assert.equal(/_JAP\.webp$/.test(view.image),['ja','jp','jap'].includes(view.language));images.add(view.image);
    }
    assert.ok(card.productVersions?.length,'Provenienza del prodotto assente: '+card.id);
    for (const id of card.setIds || [card.setId]) populatedSets.add(card.game+':'+id);
    const seen=new Set();
    for(const version of card.productVersions){
      assert.ok(!seen.has(version.productId));seen.add(version.productId);const product=products.get(card.game+':'+version.productId);assert.ok(product);
      populatedProducts.add(card.game+':'+version.productId);
      assert.equal(product.setId,version.setId);assert.ok((card.setIds||[card.setId]).includes(version.setId));
      assert.ok(version.languages.length&&version.languages.every(lang=>views.some(v=>v.language===lang)));
      if (version.translationGroup) {
        assert.ok(version.languages.includes(card.imageLanguage));
        const group=translations.get(version.translationGroup)||[];
        group.push({card,productId:version.productId});
        translations.set(version.translationGroup,group);
      }
    }
  }
  for (const [group,prints] of translations) {
    assert.equal(new Set(prints.map(({card,productId})=>[card.game,card.code,productId].join(':'))).size,1,group);
    assert.deepEqual(prints.map(({card})=>card.imageLanguage).sort(),['en','ja'],group);
  }
  assert.equal(populatedSets.size,sets.size,'Tutte le espansioni devono avere almeno una carta');
  assert.equal(populatedProducts.size,products.size,'Tutti i prodotti devono avere almeno una stampa');
  for(const product of products.values()){
    if(product.game!=='pokemon'||!/^(SPECIAL|ANNIVERSARY)_COLLECTIONS_/.test(product.setId))continue;
    assert.ok(product.image,'Logo espansione assente: '+product.id);
    images.add(product.image);
    if(product.symbol)images.add(product.symbol);
  }
  for(const set of sets.values()){
    assert.match(set.folder,/^[A-Z0-9]+(?:_[A-Z0-9]+)*$/);if(set.image)images.add(set.image);if(set.symbol)images.add(set.symbol);
    if(set.productCount)assert.equal([...products.values()].filter(p=>p.game===set.game&&p.setId===set.id).length,set.productCount);
  }
  if(inventory)for(const image of images)assert.ok(inventory.files['/'+image],'Immagine mancante dal piano Hosting: '+image);
  let bytes=0;const queue=[...images].filter(image=>!inventory||changedImages.has(image));let cursor=0;
  await Promise.all(Array.from({length:12},async()=>{while(cursor<queue.length){const image=queue[cursor++],handle=await open(path.join(site,image),'r');try{const header=Buffer.alloc(12);await handle.read(header,0,12,0);const info=await handle.stat();assert.equal(header.toString('ascii',0,4),'RIFF',image);assert.equal(header.toString('ascii',8,12),'WEBP',image);assert.equal(header.readUInt32LE(4)+8,info.size,image);assert.ok(info.size<=2_000_000_000,image);bytes+=info.size;}finally{await handle.close();}}}));
  async function files(relative=''){let result=[];for(const item of await readdir(path.join(site,relative),{withFileTypes:true})){const name=relative?relative+'/'+item.name:item.name;if(item.isDirectory()){assert.ok(!relative||name.startsWith('cards/')||/^logos\/(pokemon|onepiece|archivio)$/.test(name),'Annidamento eccessivo');result.push(...await files(name));}else result.push(name);}return result;}
  const publicFiles=inventory?Object.keys(inventory.files).filter(name=>!name.startsWith('/__/')).map(name=>name.slice(1)):await files();
  for(const file of publicFiles)if(file.endsWith('.webp')&&!file.startsWith('logos/archivio/'))assert.ok(images.has(file),'Immagine inutilizzata: '+file);
  // Large recompressions use bounded intermediate releases; the publisher
  // checks live version size again before each batch and the final switch.
  let hostingBytes=inventory?(inventory.stagedMigration?HOSTING_STORAGE_LIMIT:inventory.upperBytes):bytes;
  for(const file of publicFiles.filter(file=>!file.endsWith('.webp'))){const size=(await stat(path.join(site,file))).size;assert.ok(size<=2_000_000_000,'File oltre il limite Firebase Hosting: '+file);if(!inventory)hostingBytes+=size;}
  assert.ok(hostingBytes<10_000_000_000,'Il sito supera i 10 GB gratuiti di Firebase Hosting');
  const firebase=JSON.parse(await readFile(path.join(root,'firebase.json'),'utf8'));assert.equal(firebase.hosting.public,'public');assert.ok(!firebase.functions&&!firebase.storage&&!firebase.database,'Il catalogo deve essere pubblicato soltanto come file statici');
  assert.deepEqual(firebase.firestore,{rules:'firestore.rules'});new Script(await readFile(path.join(site,'library.js'),'utf8'),{filename:'library.js'});
  console.log(`Verifica completata: ${catalog.cards.length} stampe, ${catalog.sets.length} set unificati, ${catalog.products.length} prodotti, ${images.size} immagini; ${queue.length} file immagine verificati${inventory?' (solo nuovi/modificati)':''}.`);
  console.log(`Firebase Hosting: ${publicFiles.length} file, ${(hostingBytes/1e9).toFixed(3)} GB su 10 GB gratuiti; nessun file oltre 2 GB.`);
  return{catalog,app};
}
async function test(){
  const{catalog,app}=await check();const context=createContext({URL,Intl,TCG_ART_ATLAS_CATALOG:catalog});new Script(app).runInContext(context);
  const api=runInContext('({bindOutsideMenuDismiss,loadVisibleImages,formatIllustratorName,rememberViewFilters,restoredViewFilters,defaultCatalogFilters,defaultExpansionFilters,bindBackToTop,canonicalIllustrator,illustratorCredits,illustratorSectionName,indexIllustrators,filterIllustrators,bindMobileFilterToggle,catalogSortOptions,defaultCatalogSort,filterCards,cardArtworkKey,cardVariants,visibleCardResults,cardPopupVersions,popupVariantPreviews,popupExpansionReferences,popupLanguages,artistCardSearchText,cardmarketQuote,selectPopupVersion,cardProductImages,cardDisplaySet,canonicalRarity,orderedTraits,orderedRarities,resolveAlias,legacyIdHash,portableList,importListContent,validateLibrary,emptyLibrary,loadCollection,assignFavoriteLists,saveFavoriteSelection,clearFavoriteList,validListName,cardPrintCode,pokemonPrintTypes,catalogSetSelections,expansionTiles,groupExpansionSets,filterExpansionSets,expansionCategoryMap,formatSetName,setFullLabel,popupReleaseDateRows,printedDateLabel,cardRarities,factValue,filterDefaultLabel,listExportFilename,STORAGE_KEY})',context);
  api.popupExpansionLabel=runInContext('popupExpansionLabel',context);
  const cards=catalog.cards,by=new Map(cards.map(c=>[c.id,c])),plain=value=>JSON.parse(JSON.stringify(value));
  const teach=by.get('op-TCG714353');
  const teachVersions=api.cardPopupVersions(cards,teach,catalog.sets,catalog.products);
  const teachJapanese=api.selectPopupVersion(teachVersions,'op-P-100-TREASURE4-JA','TREASURE_4');
  assert.deepEqual(plain(teachJapanese.imageVersions.map(view=>view.language)),['en','ja']);
  const teachReferences=api.popupExpansionReferences(teachVersions,teachJapanese,'ja');
  assert.deepEqual(plain(teachReferences.map(reference=>[reference.id,reference.productId])),[['op-P-100-TREASURE4-JA','TREASURE_4']]);
  assert.equal(teachJapanese.product.name,'4th Anniversary Treasure Campaign Pack');
  assert.deepEqual(plain(api.popupReleaseDateRows(teachJapanese.product,teachJapanese)),[{region:'',date:'2026-08-22'}]);
  const treasure=cards.filter(card=>card.setId==='TREASURE_3');
  assert.equal(api.visibleCardResults(treasure,'all').length,8);
  new Script(await readFile(path.join(site,'onepiece-versions.js'),'utf8')).runInContext(context);
  for(const code of ['OP07-029','OP10-032']){
    const prints=cards.filter(c=>c.code===code).map(c=>({...c,artVersion:context.ATLAS_VERSIONS[c.id]}));
    const hits=api.visibleCardResults(api.filterCards(prints,{game:'onepiece',art:'standard'}),'standard');
    assert.equal(hits.length,1,code);
    assert.equal(hits[0].imageLanguage,'en',code);
    assert.equal(hits[0].artVersion,1);
  }
  for (const en of treasure.filter(card=>card.imageLanguage==='en'&&card.code!=='ST21-014')) {
    const ja=treasure.find(card=>card.imageLanguage==='ja'&&card.code===en.code);
    const versions=api.cardPopupVersions(cards,en,catalog.sets,catalog.products);
    const print=api.selectPopupVersion(versions,ja.id,'TREASURE_3');
    assert.deepEqual(plain(print.imageVersions.map(view=>view.language).sort()),['en','ja'],en.id);
    assert.deepEqual(plain(api.popupExpansionReferences(versions,print,'ja').map(reference=>reference.id)),[ja.id]);
  }
  const maintenanceBase='projects/tcg-art-atlas/sites/tcg-art-atlas',deletedVersions=[];
  const maintenanceVersions=[['old','FINALIZED','2026-11-28'],['expired','EXPIRED','2026-11-28'],['preview','FINALIZED','2026-11-28'],['live','FINALIZED','2026-11-29'],['upload','CREATED','2026-11-30']].map(([id,status,date])=>({name:maintenanceBase+'/versions/'+id,status,createTime:date+'T00:00:00Z'}));
  const maintenance=await cleanupHostingVersions({async get(route){return{body:route.endsWith('/channels')?{channels:[{name:maintenanceBase+'/channels/live',retainedReleaseCount:1,release:{version:{name:maintenanceBase+'/versions/live'}}},{name:maintenanceBase+'/channels/preview',release:{version:{name:maintenanceBase+'/versions/preview'}}}]}:{versions:maintenanceVersions}};},async delete(route){deletedVersions.push(route);}});
  assert.deepEqual(deletedVersions,['/'+maintenanceBase+'/versions/old','/'+maintenanceBase+'/versions/expired']);assert.equal(maintenance.liveVersion,maintenanceBase+'/versions/live');await assert.rejects(()=>cleanupHostingVersions({async get(){return{body:{channels:[]}};}}),/pulizia annullata/);
  const noteReader={async post(){return{body:[{document:{name:'notes/legacy',fields:{text:{stringValue:'Legacy'}}}},{document:{name:'notes/closed',fields:{status:{stringValue:'resolved'}}}}]};}};
  assert.deepEqual((await readObservations(noteReader)).notes.map(note=>note.id),['legacy'],'Notes without status must still be readable');assert.equal((await readObservations(noteReader,{all:true})).count,2);
  const reconcile=runInContext('reconcileChildren',context),rootNodes=[];let createdNodes=0,mutations=0;
  const listRoot={children:rootNodes,get firstElementChild(){return rootNodes[0]||null;},insertBefore(node,before){const old=rootNodes.indexOf(node);if(old>=0)rootNodes.splice(old,1);const position=before?rootNodes.indexOf(before):rootNodes.length;rootNodes.splice(position,0,node);mutations++;}};
  const makeNode=()=>{createdNodes++;return{dataset:{},get nextElementSibling(){return rootNodes[rootNodes.indexOf(this)+1]||null;},remove(){rootNodes.splice(rootNodes.indexOf(this),1);mutations++;}};};
  reconcile(listRoot,[{key:'a'},{key:'b'}],makeNode);const firstNode=rootNodes[0],secondNode=rootNodes[1];mutations=0;assert.equal(reconcile(listRoot,[{key:'a'},{key:'b'}],makeNode),false);assert.equal(mutations,0,'Unchanged results must not mutate the gallery');
  reconcile(listRoot,[{key:'b'},{key:'a'}],makeNode);assert.equal(rootNodes[0],secondNode);assert.equal(rootNodes[1],firstNode);assert.equal(createdNodes,2,'Sorting must reuse card/image nodes');reconcile(listRoot,[{key:'a'},{key:'c'}],makeNode);assert.equal(rootNodes[0],firstNode);assert.equal(createdNodes,3);
  const starterProducts=catalog.products.filter(p=>p.game==='onepiece'&&/^ST\d+(?:_PRE)?$/.test(p.id));assert.equal(starterProducts.length,42);assert.ok(!catalog.sets.some(s=>s.game==='onepiece'&&s.id.startsWith('STARTER_DECKS_')));
  for(const product of starterProducts){assert.equal(product.setId,product.id);assert.ok(catalog.sets.some(s=>s.game==='onepiece'&&s.id===product.id));assert.deepEqual(plain(api.catalogSetSelections('onepiece',product.id,catalog.sets,catalog.setAliases)),['onepiece:'+product.id]);const filtered=api.filterCards(cards,{game:'onepiece',sets:['onepiece:'+product.id],art:'all'});assert.ok(filtered.length);assert.ok(filtered.every(c=>c.productVersions.some(v=>v.productId===product.id)),'Starter selection must not include other decks from the same year');}
  const authCode=await readFile(path.join(site,'auth.js'),'utf8'),authContext=createContext({});new Script(authCode).runInContext(authContext);const authApi=runInContext('({bindGoogleAccount,authErrorMessage})',authContext);
  const accountNodes=Object.fromEntries(['menu','login','logout','name','status'].map(key=>[key,{open:false,hidden:false,disabled:false,textContent:'',handlers:{},addEventListener(type,handler){this.handlers[type]=handler;}}]));let authObserver,signIns=0,loads=0,cancelSignIn=false;
  authApi.bindGoogleAccount(accountNodes,async()=>{loads++;return{observe(callback){authObserver=callback;callback(null);},async signIn(){signIns++;if(cancelSignIn)throw{code:'auth/popup-closed-by-user'};authObserver({displayName:'Test User'});},async signOut(){authObserver(null);}};});
  assert.equal(loads,1,'Restore account identity immediately on mobile too');accountNodes.menu.open=true;await accountNodes.menu.handlers.toggle();assert.equal(loads,1);assert.equal(accountNodes.login.disabled,false);assert.equal(accountNodes.logout.hidden,true);
  await accountNodes.login.handlers.click();assert.equal(signIns,1);assert.equal(accountNodes.name.textContent,'Test User');assert.equal(accountNodes.login.hidden,true);assert.equal(accountNodes.logout.hidden,false);await accountNodes.logout.handlers.click();assert.equal(accountNodes.name.hidden,true);assert.equal(accountNodes.login.hidden,false);cancelSignIn=true;await accountNodes.login.handlers.click();assert.equal(accountNodes.status.hidden,true,'Closing Google login must not show an error');assert.equal(accountNodes.login.disabled,false);await accountNodes.menu.handlers.toggle();assert.equal(loads,1,'Reuse the initialized Auth client');
  assert.match(authApi.authErrorMessage({code:'auth/popup-blocked'}),/finestra/);
  let desktopLoads=0;const desktopNodes=Object.fromEntries(['menu','login','logout','name','status'].map(key=>[key,{open:false,hidden:false,disabled:false,textContent:'',addEventListener(){}}]));
  authApi.bindGoogleAccount({...desktopNodes,desktop:{matches:true,addEventListener(){}}},async()=>{desktopLoads++;return{observe(callback){callback(null);}};});assert.equal(desktopLoads,1,'Visible desktop login must prepare without opening the mobile menu');await Promise.resolve();assert.equal(desktopNodes.login.disabled,false);
  {
  const libraryContext=createContext({TextEncoder,crypto:globalThis.crypto});new Script(await readFile(path.join(site,'library.js'),'utf8')).runInContext(libraryContext);
  const {AccountLibraries,mergeLibraries,libraryChunks,readLibraryDocuments}=libraryContext.TCG_LIBRARIES;
  const makeLibrary=(name,ids=[])=>({schemaVersion:2,listOrder:'newest-first',lists:[{id:'preferiti',name,favorites:ids,notes:{}}],defaultListId:null});
  const memory=new Map(),storage={getItem:key=>memory.get(key)||null,setItem:(key,value)=>memory.set(key,value)};
  const cloud=new Map([['alice',makeLibrary('Alice',['a'])],['bob',makeLibrary('Bob',['b'])]]),listeners=new Map();
  let shown,accountStatus='',blockSave,releaseSave;
  const connect=uid=>async()=>({
    watch(callback){listeners.set(uid,callback);callback(plain(cloud.get(uid)||null));return()=>listeners.delete(uid);},
    read:async()=>plain(cloud.get(uid)||null),
    async save(value,base){if(blockSave)await new Promise(resolve=>{releaseSave=resolve;});const saved=cloud.has(uid)?mergeLibraries(base,value,cloud.get(uid)):value;cloud.set(uid,plain(saved));return plain(saved);},
  });
  const accountLibrary=new AccountLibraries({storage,guestKey:'guest',empty:api.emptyLibrary,validate:api.validateLibrary,onChange:value=>{shown=plain(value);},onStatus:value=>{accountStatus=value;}});
  const settle=async()=>{for(let i=0;i<5;i++)await new Promise(resolve=>setImmediate(resolve));};
  await accountLibrary.switchAccount(null);accountLibrary.save(makeLibrary('Ospite',['guest-card']));
  await accountLibrary.switchAccount('alice',connect('alice'));assert.equal(shown.lists[0].name,'Alice');assert.deepEqual(shown.lists[0].favorites,['a']);
  accountLibrary.save(makeLibrary('Alice',['a','new-card']));await settle();assert.deepEqual(cloud.get('alice').lists[0].favorites,['a','new-card']);assert.deepEqual(JSON.parse(memory.get('guest')).lists[0].favorites,['guest-card']);
  await accountLibrary.switchAccount('bob',connect('bob'));assert.equal(shown.lists[0].name,'Bob');assert.deepEqual(shown.lists[0].favorites,['b']);
  await accountLibrary.switchAccount(null);assert.equal(shown.lists[0].name,'Ospite');assert.deepEqual(shown.lists[0].favorites,['guest-card']);
  await accountLibrary.switchAccount('alice',connect('alice'));assert.deepEqual(shown.lists[0].favorites,['a','new-card']);
  blockSave=true;accountLibrary.save(makeLibrary('Alice',['a','new-card','slow']));await accountLibrary.switchAccount('bob',connect('bob'));releaseSave();await settle();blockSave=false;assert.equal(shown.lists[0].name,'Bob');assert.ok(!shown.lists[0].favorites.includes('slow'));assert.ok(cloud.get('alice').lists[0].favorites.includes('slow'));
  await accountLibrary.switchAccount('new-user',connect('new-user'));assert.deepEqual(shown.lists[0].favorites,[],'Guest favorites must never leak to a new account');
  await accountLibrary.switchAccount('offline',async()=>{throw Error('Offline');});accountLibrary.save(makeLibrary('Offline',['local']));assert.match(accountStatus,/dispositivo/);
  cloud.set('offline',makeLibrary('Cloud',['remote']));await accountLibrary.switchAccount(null);await accountLibrary.switchAccount('offline',connect('offline'));await settle();assert.deepEqual(new Set(shown.lists[0].favorites),new Set(['remote','local']));assert.equal(shown.lists[0].name,'Offline');
  let finishConnect;const delayed=accountLibrary.switchAccount('late',()=>new Promise(resolve=>{finishConnect=resolve;}));await accountLibrary.switchAccount('bob',connect('bob'));finishConnect(await connect('alice')());await delayed;assert.equal(shown.lists[0].name,'Bob','An old account response cannot replace the active account');
  const base=makeLibrary('Original',['keep','remove']),mine=makeLibrary('Renamed',['keep','local']),remote=makeLibrary('Original',['keep','remove','other']);
  const merged=mergeLibraries(base,mine,remote);assert.equal(merged.lists[0].name,'Renamed');assert.deepEqual(new Set(merged.lists[0].favorites),new Set(['keep','local','other']));
  const unicode=makeLibrary('Unicode');unicode.lists[0].notes.test='🌿'.repeat(90000);const chunks=libraryChunks(unicode);assert.ok(chunks.length>1);assert.ok(chunks.every(chunk=>new TextEncoder().encode(chunk).length<=262144));const documents=new Map([['metadata',{schemaVersion:1,count:chunks.length,revision:'r'}],...chunks.map((payload,i)=>['chunk_'+i,{payload,revision:'r'}])]);assert.deepEqual(plain(readLibraryDocuments(documents)),unicode);documents.delete('chunk_1');assert.throws(()=>readLibraryDocuments(documents));
  }
  {
    const handlers={},menu={open:true,contains:target=>target==='inside'},root={addEventListener(type,handler,capture){assert.equal(capture,true);handlers[type]=handler;}};
    api.bindOutsideMenuDismiss(menu,root);
    const gesture=(type,target='outside',pointerId=1)=>{const event={target,pointerId,preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;}};handlers[type](event);return event;};
    assert.ok(gesture('pointerdown').prevented);assert.equal(menu.open,true,'Keep the menu above the page until release');assert.ok(gesture('pointerup').stopped);assert.equal(menu.open,false);assert.ok(gesture('click').stopped,'The dismissal click must never activate the underlying card');
    assert.ok(!gesture('pointerdown').stopped);assert.ok(!gesture('click').stopped,'The next deliberate click remains usable');
    menu.open=true;assert.ok(!gesture('pointerdown','inside').stopped);assert.ok(!gesture('click','inside').stopped);assert.equal(menu.open,true,'Do not block the menu controls');assert.ok(gesture('click').stopped);assert.equal(menu.open,false,'Keyboard clicks outside also dismiss without activation');
    menu.open=true;gesture('pointerdown');gesture('pointercancel');assert.equal(menu.open,true);assert.ok(!gesture('click','inside').stopped,'Cancelled touch gestures must not block the next menu click');
  }
  const topCode=app.slice(app.indexOf('function returnToTop('),app.indexOf('bindBackToTop(backTop'));
  let topCalls=0;new Script(topCode+";returnToTop();").runInContext(createContext({window:{scrollTo(options){assert.equal(options.top,0);topCalls++;},matchMedia:()=>({matches:true})},$:()=>{throw Error('Back to top must not focus a field');}}));assert.equal(topCalls,1);
  const html=await readFile(path.join(site,'index.html'),'utf8');assert.ok(!html.includes('page-size')&&!html.includes('data-page-jump'));assert.ok(html.includes('id="gallery-more"'));assert.ok(html.includes('id="card-size"'));assert.equal(api.filterDefaultLabel('traits','onepiece'),'Ogni colore');assert.equal(api.filterDefaultLabel('rarities','pokemon'),'Ogni rarità');
  const trackImage=runInContext('trackImageLoading',context),imageClasses=new Set(),imageEvents=new Map();let imageFinished=0;
  const loadingImage={classList:{add(name){imageClasses.add(name);},remove(name){imageClasses.delete(name);}},addEventListener(type,listener){imageEvents.set(type,listener);},removeEventListener(type){imageEvents.delete(type);}};
  trackImage(loadingImage,()=>imageFinished++);assert.ok(imageClasses.has('image-pending'));imageEvents.get('error')({type:'error'});assert.ok(!imageClasses.has('image-pending'));assert.ok(imageClasses.has('image-error'));assert.equal(imageEvents.size,0);
  Object.assign(loadingImage,{complete:true,naturalWidth:600,getAttribute:()=> 'cached.webp'});trackImage(loadingImage,()=>imageFinished++);assert.equal(imageClasses.size,0,'Cached images must not leave a spinner behind');assert.equal(imageFinished,2);
  assert.equal(by.get('op-TCG544771').image,by.get('op-TCG544774').image);assert.notEqual(by.get('op-TCG544771').variantLabel,by.get('op-TCG544774').variantLabel,'Conservare la provenienza delle stampe che condividono una scansione');
  const fairyReprints=['pk-cc_xy-trainer-kit-sylveon-10','pk-cc_xy-trainer-kit-wigglytuff-10'].map(id=>by.get(id));assert.equal(api.cardArtworkKey(fairyReprints[0]),api.cardArtworkKey(fairyReprints[1]));assert.equal(api.visibleCardResults(fairyReprints,'all').length,1);assert.notEqual(fairyReprints[0].productVersions[0].productId,fairyReprints[1].productVersions[0].productId);
  assert.deepEqual(plain(api.catalogSortOptions('pokemon')).map(([value])=>value),['recent','oldest','name','name-desc','price-desc','price']);assert.deepEqual(plain(api.catalogSortOptions('onepiece')).map(([value])=>value),['recent','oldest','index','index-desc','name','name-desc','price-desc','price']);assert.equal(api.defaultCatalogSort('pokemon'),'recent');assert.equal(api.defaultCatalogSort('onepiece'),'recent');assert.equal(api.defaultCatalogSort('onepiece',['onepiece:P']),'recent');
  const otherProducts=api.groupExpansionSets(catalog.sets.filter(set=>set.game==='onepiece')).find(group=>group.name==='Prodotti speciali');assert.ok(otherProducts.sets.some(set=>set.id==='DOUBLE_PACKS'));assert.ok(!api.groupExpansionSets(catalog.sets.filter(set=>set.game==='onepiece')).some(group=>group.name==='Double Pack'));

  for(const [alias,name]of Object.entries(catalog.illustratorAliases)){assert.equal(api.canonicalIllustrator(alias),name);assert.equal(api.canonicalIllustrator(name),name);assert.ok(cards.some(card=>card.illustrator===name));}
  const artists=api.indexIllustrators(cards);assert.ok(api.filterIllustrators(artists,'Big Mama Tagawa').some(artist=>artist.name==='"Big Mama" Tagawa'));assert.equal(api.filterIllustrators(artists,'SHIE').length,1);assert.equal(api.filterIllustrators(artists,'SHIE')[0].name,'Sie Nanahara');
  assert.ok(!artists.some(artist=>/[&,]/.test(artist.name)));for(const member of ['"Big Mama" Tagawa','CR CG Gangs'])assert.ok(api.filterCards(cards,{game:'pokemon',illustrator:member}).some(card=>card.illustrator==='"Big Mama" Tagawa & CR CG Gangs'));assert.ok(artists.some(artist=>artist.name==='"Big Mama" Tagawa'));assert.ok(artists.some(artist=>artist.name==='CR CG Gangs'));
  assert.equal(api.canonicalIllustrator('kudo sakiko'),'Kudo Sakiko');assert.equal(api.canonicalIllustrator('kirisAki'),'KirisAki');assert.equal(api.formatIllustratorName(' AKIRA EGAWA '),'Akira Egawa');assert.equal(api.formatIllustratorName('aky CG Works'),'Aky CG Works');assert.equal(api.canonicalIllustrator('5ban Graphics'),'5Ban Graphics');
  for(const card of cards)assert.equal(api.formatIllustratorName(card.illustrator),card.illustrator||'');
  assert.equal(api.canonicalIllustrator('AKIRA EGAWA'),'Akira Egawa');assert.equal(api.formatIllustratorName('OOYAMA'),'OOYAMA');assert.equal(api.formatIllustratorName('DAI-XT.'),'DAI-XT.');
  assert.equal(by.get('op-TCG594325').illustrator,'TAPIOCA');assert.equal(by.get('op-complete-ja-P-028_p1').illustrator,'Boichi');assert.equal(by.get('op-OP02-063AA').illustrator,'KISUKE');
  assert.equal(by.get('op-OP01-017AA2').illustrator,'Nijihayashi');assert.equal(by.get('op-OP03-088AA').illustrator,'Hisashi Hujiwara');assert.equal(by.get('op-OP15-060').illustrator,'Nishinoshima');assert.equal(by.get('op-OP15-089').illustrator,'SHINRA AGENCY Co. Ltd.');assert.equal(by.get('op-ST29-008').illustrator,'Kou Takase');
  assert.equal(api.canonicalIllustrator('DemizuPosuka'),'Demizu Posuka');assert.equal(api.canonicalIllustrator('Akihiro MIYANO'),'Akihiro Miyano');
  assert.ok(!('aliases' in catalog),'Il catalogo non deve contenere alias delle carte');
  const removedSamples=[['op-TCG632471','op-OP11-095_p1'],['op-TCG586897','op-OP04-031_p3'],['op-TCG453511','op-OP01-025AA1'],['op-TCG454599','op-OP01-070AA']];
  for(const [oldId,currentId]of removedSamples){assert.ok(!by.has(oldId));assert.ok(by.has(currentId));}
  const egawa=cards.filter(card=>card.game==='onepiece'&&card.illustrator==='Akira Egawa');for(const code of ['OP11-095','OP04-031','PRB02-002'])assert.equal(api.visibleCardResults(egawa.filter(card=>card.code===code),'all').length,1,'Duplicate Egawa artwork: '+code);
  assert.equal(by.get('op-OP04-031_p3').setId,'PRB01');assert.equal(by.get('op-OP04-031_p3').releaseDate,'2024-11-08');assert.deepEqual(plain(by.get('op-OP04-031_p3').productVersions.map(product=>product.productId)),['PRB01']);
  const parallelLaw=by.get('op-complete-en-PRB02-002_p1'),parallelLawJa=by.get('op-complete-ja-PRB02-002_p1'),lawVersions=api.cardPopupVersions(cards,parallelLaw,catalog.sets,catalog.products),lawTranslation=lawVersions.filter(version=>version.languagePrints.some(print=>print.id===parallelLaw.id));assert.equal(lawTranslation.length,1);assert.ok(lawTranslation[0].languagePrints.some(print=>print.id===parallelLawJa.id));assert.deepEqual(plain(lawTranslation[0].imageVersions.map(image=>image.language)).sort(),['en','ja']);
  assert.equal(api.visibleCardResults([by.get('op-OP04-031_p1'),by.get('op-OP04-031_p3')],'all').length,2,'Different Doflamingo illustrations must stay separate');
  for(const [first,second]of [['op-TCG710269','op-TCG710248'],['op-TCG646572','op-OP09-093_p4'],['op-complete-ja-P-111','op-complete-en-P-111_p1'],['op-TCG525685','op-complete-ja-ST02-010_p2']]){const editions=[by.get(first),by.get(second)];assert.ok(editions.every(Boolean));assert.notEqual(editions[0].image,editions[1].image);assert.equal(api.visibleCardResults(editions,'all').length,2,'Do not combine Winner, Top Player, alternate foil or language-exclusive prizes');}
  const robinOrigins=[by.get('op-print-tcg-530892'),by.get('op-OP05-010')];assert.ok(robinOrigins.every(Boolean));assert.notEqual(robinOrigins[0].image,robinOrigins[1].image);assert.equal(api.visibleCardResults(robinOrigins,'all').length,2);assert.notEqual(robinOrigins[0].productVersions[0].productId,robinOrigins[1].productVersions[0].productId,'An anniversary print must preserve the original products');
  const sharedOrigins=[by.get('op-OP01-001'),by.get('op-TCG602789')];assert.ok(sharedOrigins.every(Boolean));assert.equal(sharedOrigins[0].image,sharedOrigins[1].image);assert.equal(api.visibleCardResults(sharedOrigins,'all').length,2);assert.notEqual(sharedOrigins[0].productVersions[0].productId,sharedOrigins[1].productVersions[0].productId,'A shared scan must preserve the original products');
  for(const c of by.values())if(/^PR_OP/.test(c.setId)){const base=by.get('op-'+c.code);if(base)assert.notEqual(c.image,base.image,c.id+' requires the stamped edition')}

  assert.equal(api.cardPrintCode(by.get('pk-jp_mega-evolution-promos-001')),'#001/M-P');

  let imageObserver;
  class ImageObserver {constructor(callback){this.callback=callback;this.targets=new Set();imageObserver=this;}observe(image){this.targets.add(image);}unobserve(image){this.targets.delete(image);}disconnect(){this.targets.clear();}}
  const queuedImages=Array.from({length:10},(_,index)=>({dataset:{src:`card-${index}.webp`},listeners:new Map(),addEventListener(type,listener){this.listeners.set(type,listener);},removeEventListener(type){this.listeners.delete(type);},removeAttribute(name){if(name==='data-src')delete this.dataset.src;}}));
  const stopImages=api.loadVisibleImages({querySelectorAll:()=>queuedImages},{Observer:ImageObserver,concurrency:2});
  assert.ok(queuedImages.every(image=>!image.src),'Offscreen images must not start network requests');
  imageObserver.callback(queuedImages.slice(0,5).map(target=>({target,isIntersecting:true})));
  assert.equal(queuedImages.filter(image=>image.src).length,2,'Bound concurrent image downloads');
  imageObserver.callback([{target:queuedImages[2],isIntersecting:false}]);
  queuedImages[0].listeners.get('load')();assert.equal(queuedImages[2].src,undefined,'Skip images scrolled away before downloading');assert.equal(queuedImages[3].src,'card-3.webp');
  queuedImages[1].listeners.get('error')();assert.equal(queuedImages[4].src,'card-4.webp','A failed image must release its queue slot');
  imageObserver.callback([{target:queuedImages[5],isIntersecting:true}]);stopImages();assert.equal(queuedImages[5].src,undefined);assert.equal(imageObserver.targets.size,0);assert.ok(queuedImages.every(image=>!image.listeners.size),'Rerendering must release observers, listeners and queued downloads');
  api.loadVisibleImages({querySelectorAll:()=>[queuedImages[9]]},{Observer:null});assert.equal(queuedImages[9].src,'card-9.webp','Fallback for browsers without IntersectionObserver');
  const resumedImage={...queuedImages[0],dataset:{},src:'already-loading.webp',listeners:new Map(),classes:new Set(['image-pending']),classList:{add(name){resumedImage.classes.add(name);},remove(name){resumedImage.classes.delete(name);}}};
  const stopResumed=api.loadVisibleImages({querySelectorAll:()=>[resumedImage]},{Observer:ImageObserver});assert.equal(resumedImage.src,'already-loading.webp');assert.equal(imageObserver.targets.size,0,'An existing request must not be queued again');resumedImage.listeners.get('load')();assert.ok(!resumedImage.classes.has('image-pending'),'Reused in-flight images must finish their spinner');stopResumed();
  const productImage={...queuedImages[9],dataset:{src:'product.webp'},listeners:new Map(),ownerSVGElement:{},setAttribute(name,value){this[name]=value;}};
  const stopProduct=api.loadVisibleImages({querySelectorAll:()=>[productImage]},{Observer:ImageObserver});assert.ok(imageObserver.targets.has(productImage.ownerSVGElement),'Observe the SVG crop, not the oversized image inside it');imageObserver.callback([{target:productImage.ownerSVGElement,isIntersecting:true}]);assert.equal(productImage.href,'product.webp');productImage.listeners.get('load')();stopProduct();

  const heartButtons=Array.from({length:3},(_,index)=>({dataset:{favorite:index===2?cards[1].id:cards[0].id},attributes:{},classes:new Set(),setAttribute(name,value){this.attributes[name]=value;},classList:{toggle(name,on){if(on)this.owner.classes.add(name);else this.owner.classes.delete(name);}}}));heartButtons.forEach(button=>button.classList.owner=button);
  const ownedButton={dataset:{owned:cards[0].id},attributes:{},setAttribute(name,value){this.attributes[name]=value;}};
  const favoriteUI=createContext({...api,cardsById:by,catalog,collection:{lists:[{favorites:[cards[0].id]},{kind:'collection',favorites:[cards[0].id]}]},favoriteIds:new Set(),state:{view:'catalog'},libraryStore:{scope:{uid:'test'}},libraryLoading:false,document:{},storageAvailable:true,persist(){},render(){throw Error('Saving a favorite must not rerender the catalog');},$$:selector=>selector==='[data-owned]'?[ownedButton]:heartButtons,$:()=>({open:true}),toast(){}});
  new Script(app.slice(app.indexOf('function collectionRoute('),app.indexOf('function memberLists('))+
    app.slice(app.indexOf('function refreshFavorites('),app.indexOf('function renderFavoriteChoices('))).runInContext(favoriteUI);
  runInContext(`refreshFavorites('Saved',[${JSON.stringify(cards[0].id)}])`,favoriteUI);assert.ok(heartButtons[0].classes.has('is-favorite'));assert.ok(heartButtons[1].classes.has('is-favorite'),'Update the popup and gallery hearts together');assert.equal(heartButtons[2].attributes['aria-pressed'],undefined,'Unrelated card buttons must remain untouched');
  favoriteUI.collection.lists[0].favorites=[];runInContext(`refreshFavorites('Removed',[${JSON.stringify(cards[0].id)}])`,favoriteUI);assert.equal(heartButtons[0].attributes['aria-pressed'],'false');assert.ok(!heartButtons[1].classes.has('is-favorite'));
  assert.equal(ownedButton.attributes['aria-pressed'],'true','Removing a favourite must preserve its ownership flag');
  const nanahara=artists.find(artist=>artist.name==='Sie Nanahara');assert.ok(nanahara.games.pokemon>0&&nanahara.games.onepiece>0);

  assert.equal(api.printedDateLabel('1999'),'1999');assert.equal(api.printedDateLabel('1999-11'),'novembre 1999');assert.equal(api.printedDateLabel('1999-11',true),'11/1999');assert.equal(api.printedDateLabel('1999-11-09',true),'09/11/1999');assert.equal(api.printedDateLabel(null),'N.D.');
  const touchHandlers={};let drawerOpen=false,toggleCalls=0;
  api.bindMobileFilterToggle({addEventListener(type,fn){touchHandlers[type]=fn;}},{toggle:()=>{drawerOpen=!drawerOpen;toggleCalls++;}});
  const touch={isPrimary:true,button:0,pointerType:'touch',pointerId:7,detail:1,preventDefault(){},stopPropagation(){}};
  assert.equal(touchHandlers.pointerdown,undefined,'The drawer must not toggle before the click');
  touchHandlers.click(touch);assert.equal(drawerOpen,true);assert.equal(toggleCalls,1);
  touchHandlers.click(touch);assert.equal(drawerOpen,false);assert.equal(toggleCalls,2);
  touchHandlers.click({...touch,detail:0});assert.equal(drawerOpen,true,'Keyboard activation remains available');
  touchHandlers.click({...touch,detail:0});assert.equal(drawerOpen,false);

  const memory=new Map(),catalogState={...api.defaultCatalogFilters('pokemon'),view:'catalog',game:'pokemon',query:'Alakazam',sets:['pokemon:BASE_SET'],rarities:['Rare'],sort:'name',page:2};
  api.rememberViewFilters(memory,catalogState);catalogState.sets.push('pokemon:JUNGLE');
  const restored=api.restoredViewFilters(memory,'catalog','pokemon');assert.equal(restored.query,'Alakazam');assert.equal(restored.sort,'name');assert.equal(restored.page,undefined);assert.deepEqual(plain(restored.sets),['pokemon:BASE_SET']);assert.deepEqual(plain(restored.rarities),['Rare']);
  assert.equal(api.restoredViewFilters(memory,'catalog','pokemon',['pokemon:BASE_SET']).sort,'recent');
  const differentSet=api.restoredViewFilters(memory,'catalog','pokemon',['pokemon:FOSSIL']);assert.equal(differentSet.query,'');assert.deepEqual(plain(differentSet.rarities),[]);assert.equal(differentSet.page,undefined);assert.deepEqual(plain(differentSet.sets),['pokemon:FOSSIL']);assert.equal(api.restoredViewFilters(memory,'catalog','onepiece').query,'');
  api.rememberViewFilters(memory,{...api.defaultExpansionFilters('onepiece'),view:'expansions',game:'onepiece',expansionQuery:'Starter',expansionCategory:'deck'});assert.equal(api.restoredViewFilters(memory,'expansions','onepiece').expansionCategory,'deck');assert.equal(api.restoredViewFilters(memory,'expansions','onepiece').expansionQuery,'Starter');assert.equal(api.restoredViewFilters(memory,'expansions','pokemon').expansionQuery,'');
  api.rememberViewFilters(memory,{view:'illustrator',game:'onepiece',illustrator:'SHIE NANAHARA',artistCardQuery:'Nami',sort:'price',page:2});assert.equal(api.restoredViewFilters(memory,'illustrator','onepiece',undefined,'Sie Nanahara').artistCardQuery,'Nami');assert.equal(api.restoredViewFilters(memory,'illustrator','onepiece',undefined,'Sie Nanahara').sort,'price');assert.equal(api.restoredViewFilters(memory,'illustrator','pokemon',undefined,'Sie Nanahara').artistCardQuery,'');assert.equal(api.restoredViewFilters(memory,'illustrator','onepiece',undefined,'Kouki Saitou').artistCardQuery,'');
  const topHandlers={},topClasses=new Set();let activations=0,momentumStops=0,positionX,held;
  api.bindBackToTop({offsetWidth:100,getBoundingClientRect:()=>({left:100}),classList:{add:n=>topClasses.add(n),remove:n=>topClasses.delete(n)},addEventListener(type,fn){topHandlers[type]=fn;},setPointerCapture(){}},{activate:()=>activations++,position:x=>positionX=x,stopMomentum:()=>momentumStops++,hold:fn=>{held=fn;return 1;},clearHold:()=>{held=undefined;}});
  const topTouch={...touch,clientX:150};topHandlers.pointerdown(topTouch);assert.equal(momentumStops,1);topHandlers.pointerup(topTouch);assert.equal(activations,1,'A touch must activate without waiting for a native click that scrolling can consume');topHandlers.click(topTouch);assert.equal(activations,1,'The following compatibility click must not activate twice');
  topHandlers.pointerdown(topTouch);topHandlers.pointermove({...topTouch,clientX:180});assert.equal(positionX,180);topHandlers.pointerup(topTouch);topHandlers.click(topTouch);assert.equal(activations,1,'Dragging must not scroll to the top');
  topHandlers.pointerdown(topTouch);held();assert.ok(topClasses.has('dragging'));topHandlers.pointerup(topTouch);topHandlers.click(topTouch);assert.equal(activations,1,'A held drag must not activate');
  topHandlers.pointerdown(topTouch);topHandlers.pointercancel();topHandlers.pointerup(topTouch);assert.equal(activations,1,'A cancelled gesture must not activate');topHandlers.click({...topTouch,detail:0});assert.equal(activations,2,'Keyboard activation remains available');
  const opSets=catalog.sets.filter(set=>set.game==='onepiece'),opCategories=api.expansionCategoryMap(opSets);assert.equal(opCategories.get('onepiece:OP01'),'expansion');assert.equal(opCategories.get('onepiece:EB01'),'extra');assert.equal(opCategories.get('onepiece:DOUBLE_PACKS'),'special');assert.ok(api.filterExpansionSets(opSets,{game:'onepiece',query:'Starter',category:'deck',language:'all'},opCategories).every(set=>set.group==='Mazzi Starter'));

  for(const[alias,target]of Object.entries(catalog.setAliases))assert.ok(catalog.sets.some(s=>s.game+':'+s.id===api.resolveAlias(target,catalog.setAliases)),alias);
  for(const name of ['Nuova','Pokémon','A_B.C,D','Due parole'])assert.ok(api.validListName(name));for(const name of ['','   ','A\tB','A\nB','1234567890123456','A/B'])assert.ok(!api.validListName(name));
  const lib=api.validateLibrary({schemaVersion:2,lists:[{id:'old',name:'Vecchia',favorites:['a'],notes:{a:'n'}},{id:'new',name:'Nuova',favorites:['a'],notes:{a:'m'}}],defaultListId:'old'});
  assert.deepEqual(Array.from(lib.lists,x=>x.id),['new','old','collection']);assert.deepEqual(plain(api.validateLibrary(lib)),plain(lib));
  assert.throws(()=>api.saveFavoriteSelection(lib,'a',[]));assert.throws(()=>api.saveFavoriteSelection(lib,'a',['missing']));
  const cleared=api.clearFavoriteList(lib,'new');assert.equal(cleared.lists[0].favorites.length,0);assert.equal(cleared.lists[1].favorites.length,1);assert.equal(cleared.defaultListId,'old');assert.equal(cleared.lists[0].name,'Nuova');
  const base=by.get('pk-BASE_SET-1');assert.ok(base);assert.equal(api.cardPrintCode(base),'#1/102');
  const exportFile=api.portableList({name:'Test',favorites:[base.id]},cards);assert.equal(exportFile.cards[0].code,'1/102');
  const imported=api.importListContent({lists:[{id:'x',name:'Keep',favorites:[],notes:{}}]},'x',exportFile,cards);assert.equal(imported.lists[0].favorites[0],base.id);assert.equal(imported.lists[0].name,'Keep');
  assert.equal(api.pokemonPrintTypes({finishes:['holo'],editions:[]}),'Holo');assert.equal(api.pokemonPrintTypes({finishes:['normal'],editions:[]}), '');assert.equal(api.pokemonPrintTypes({finishes:['standard','non_holo'],editions:[]}), '');assert.equal(api.pokemonPrintTypes({finishes:['normal','holo','reverse'],editions:['firstEdition']}),'Holo · Reverse holo · 1° edizione');
  for(const imageLanguage of ['en','ja']){
    const rgbMew=api.filterCards(cards,{game:'pokemon',rarities:['RGB Rare'],art:'all',imageLanguages:[imageLanguage]});
    assert.equal(rgbMew.length,3);
    assert.ok(rgbMew.every(card=>card.name==='Mew'&&card.types.includes('Psychic')));
    assert.deepEqual(rgbMew.map(card=>card.printedNumber).sort(),['B/RGB','G/RGB','R/RGB']);
    assert.equal(new Set(rgbMew.map(card=>card.image)).size,3);
  }
  assert.equal(api.filterCards(cards,{game:'pokemon',query:'hidden legends'}).length,0);assert.equal(api.filterCards(cards,{game:'pokemon',query:'Alakazam Ken'}).length,0);
  const fixture={id:'a',game:'pokemon',name:'Pikachu',code:'INTERNAL_SET-1',number:'1',printedNumber:'SWSH001',illustrator:'Atsuko Nishida'};assert.equal(api.filterCards([fixture],{game:'pokemon',query:'SWSH001'}).length,1);assert.equal(api.filterCards([fixture],{game:'pokemon',query:'INTERNAL_SET'}).length,0);
  assert.equal(api.listExportFilename('Lista'),'Lista_TCGArtAtlas.json');
  assert.equal(api.canonicalRarity('Common (C)','pokemon'),'Common');assert.deepEqual(Array.from(api.orderedTraits(['Extra','Energy','Grass','Unknown','Trainer'],'pokemon')),['Grass','Trainer','Energy','Extra','Unknown']);
  const traits=runInContext('({cardTraits,traitNames})',context);assert.equal(traits.traitNames.Unknown,'Non indicato');for(const card of cards)for(const value of traits.cardTraits(card).filter(Boolean))assert.ok(traits.traitNames[value],`Untranslated trait: ${value}`);
  assert.ok(cards.filter(card=>card.game==='pokemon').every(card=>!traits.cardTraits(card).includes('Unknown')),'All currently untyped Pokemon cards have been classified');
  assert.equal(cards.filter(card=>card.game==='pokemon'&&card.types.includes('Extra')).length,5);assert.ok(by.get('pk-jp_vending-sheet-3-20-damage-from-confusion').types.includes('Trainer'));
  assert.equal(api.canonicalRarity('PR','onepiece'),'Promo (P)');
  assert.deepEqual(Array.from(api.orderedRarities(['Promo (P)','L','C'],'onepiece')),['C','L','Promo (P)']);
  const specials=api.filterCards(cards,{game:'onepiece',art:'standard',rarities:['SP CARD']});assert.ok(specials.length>0);assert.ok(specials.every(c=>c.rarity==='SP CARD'));
  assert.ok(!cards.some(c=>c.game==='onepiece'&&['P','PR'].includes(c.rarity)));
  const promoNumbers=cards.filter(c=>c.game==='onepiece'&&/^P-\d+$/.test(c.code)).map(c=>Number(c.code.slice(2)));assert.deepEqual(promoNumbers,[...promoNumbers].sort((a,b)=>a-b));
  const alakazam=cards.filter(c=>c.game==='pokemon'&&/alakazam/i.test(c.name)&&c.releaseDate<'2012-01-01');assert.ok(api.visibleCardResults(alakazam,'all').length<alakazam.length);
  const meganium=['pk-cc_ex-unseen-forces-106','pk-jp_meganium-constructed-starter-deck-003'].map(id=>by.get(id));
  const invincible=['en','ja'].map(lang=>{const c=by.get('op-complete-'+lang+'-ST11-005_p1');return {...c,artVersion:context.ATLAS_VERSIONS[c.id]}});
  assert.equal(invincible[0].artVersion,3);
  assert.equal(invincible[1].artVersion,3);
  for(const prints of [meganium,invincible]){
    assert.equal(api.visibleCardResults([...prints].reverse(),'all').map(c=>c.id).join(),prints[0].id);
    assert.equal(api.visibleCardResults([prints[1]],'all')[0].id,prints[1].id);
    assert.equal(api.cardVariants(prints,prints[0]).length,2);
  }
  const expedition=[by.get('pk-ecard1-1'),by.get('pk-ecard1-33')];
  for(const lang of ['en','ja']){
    const matching=api.filterCards(expedition,{game:'pokemon',imageLanguages:[lang],art:'all'});
    assert.equal(api.visibleCardResults(matching,'standard').length,1);
    assert.equal(api.visibleCardResults(matching,'all').length,1);
  }
  assert.equal(api.cardVariants(cards,base).length,3);assert.notEqual(api.cardArtworkKey(by.get('pk-TEAM_ROCKET-17')),api.cardArtworkKey(by.get('pk-jp_champion-road-066')),'Distinguere le illustrazioni diverse di Rainbow Energy');
  for(const game of ['pokemon','onepiece'])assert.equal(api.groupExpansionSets(catalog.sets.filter(s=>s.game===game)).flatMap(g=>g.sets).length,catalog.sets.filter(s=>s.game===game).length);
  assert.equal(api.expansionTiles(catalog.sets).length,catalog.sets.length);assert.deepEqual(Array.from(api.catalogSetSelections('onepiece','DP03',catalog.sets,catalog.setAliases)),['onepiece:DOUBLE_PACKS']);
  assert.deepEqual(Array.from(api.catalogSetSelections('pokemon',String.fromCharCode(98,97,115,101)+'1',catalog.sets,catalog.setAliases)),['pokemon:BASE_SET']);
  assert.deepEqual(Array.from(by.get('pk-jp_storm-emeralda-095').types),['Colorless']);
  assert.deepEqual(Array.from(by.get('pk-jp_inferno-x-037').types),['Psychic']);
  assert.deepEqual(Array.from(by.get('pk-jp_japanese-black-bolt-065').types),['Metal']);
  const differentGoldArt=[{"a":"pk-jp_mega-symphonia-092","b":"pk-cc_mega-evolution-base-set-187"},{"a":"pk-jp_mega-brave-092","b":"pk-cc_mega-evolution-base-set-188"},{"a":"pk-jp_inferno-x-116","b":"pk-cc_phantasmal-flames-130"},{"a":"pk-jp_nihil-zero-117","b":"pk-cc_perfect-order-124"},{"a":"pk-jp_ninja-spinner-120","b":"pk-cc_chaos-rising-122"},{"a":"pk-jp_abyss-eye-118","b":"pk-cc_pitch-black-120"}];
  for(const pair of differentGoldArt){const a=by.get(pair.a),b=by.get(pair.b);assert.notEqual(api.cardArtworkKey(a),api.cardArtworkKey(b),'Different gold illustrations must remain separate');assert.equal(a.imageVersions.length,1);assert.equal(b.imageVersions.length,1);}
  assert.equal(api.cardArtworkKey(by.get('pk-cc_gym-series-three-028')),api.cardArtworkKey(by.get('pk-jp_mega-brave-017')),'The Gym stamp does not change the Cinderace illustration');
  const world2000=cards.filter(c=>c.setId==='PIKACHU_WORLD_COLLECTION_BASE_SET'),world2010=cards.filter(c=>c.setId==='PIKACHU_WORLD_COLLECTION_HEARTGOLD_SOULSILVER');
  assert.equal(world2000.length,9);assert.equal(world2010.length,19);
  assert.deepEqual([...new Set(world2000.map(c=>c.imageLanguage))].sort(),['de','en','es','fr','it','ko','nl','pt','zh-hant']);
  assert.deepEqual([...new Set(world2010.map(c=>c.imageLanguage))].sort(),['de','en','es','fr','it','ja','ko','pl','pt']);
  assert.equal(api.visibleCardResults(world2000,'all').length,9);assert.equal(api.visibleCardResults(world2010,'all').length,9,'Nine illustrations across both World Collection products');
  for(const card of [...world2000,...world2010]){assert.equal(card.imageVersions.length,1);assert.equal(card.imageVersions[0].language,card.imageLanguage);}
  assert.equal(by.get('pk-jp_pikachu-world-collection-pikachu-en').imageLanguage,'en','Japanese product does not imply Japanese printed language');
  const worldGreen=by.get('pk-jp_pikachu-world-collection-pikachu-v2'),worldBlue=by.get('pk-jp_pikachu-world-collection-pikachu-v1');
  assert.equal(api.cardArtworkKey(worldGreen),api.cardArtworkKey(worldBlue));assert.notEqual(worldGreen.image,worldBlue.image);
  const worldVersions=api.cardPopupVersions(world2010,worldGreen,catalog.sets,catalog.products);
  assert.equal(worldVersions.length,3);assert.ok(worldVersions.every(v=>v.imageVersions.length===1&&v.imageLanguage==='ja'),'Blue and green keep their own Japanese scan');
  assert.ok(world2010.every(c=>c.finishes.length===1&&c.finishes[0]==='holo'));
  assert.ok(world2010.every(c=>c.rarity==='Promo'&&!c.printedNumber));
  for(const productId of ['cc_pikachu-world-collection','jp_pikachu-world-collection'])assert.equal(world2010.filter(c=>c.productVersions[0].productId===productId).length,productId.startsWith('jp_')?10:9);
  for(const correction of [{"cardId":"pk-jp_lucario-starter-set-vstar-001","pairedCardId":"pk-cc_astral-radiance-004"},{"cardId":"pk-cc_pokemon-go-001","pairedCardId":"pk-jp_pokemon-go-001"},{"cardId":"pk-cc_crown-zenith-001","pairedCardId":"pk-jp_paradigm-trigger-001"},{"cardId":"pk-jp_sprigatito-lucario-ex-starter-set-ex-001","pairedCardId":"pk-cc_scarlet-violet-003"},{"cardId":"pk-jp_fuecoco-ampharos-ex-starter-set-ex-001","pairedCardId":"pk-cc_scarlet-violet-030"},{"cardId":"pk-jp_quaxly-mimikyu-ex-starter-set-ex-001","pairedCardId":"pk-cc_scarlet-violet-048"},{"cardId":"pk-jp_ex-starter-set-pikachu-ex-pawmot-001","pairedCardId":"pk-cc_paldea-evolved-063"},{"cardId":"pk-cc_scarlet-violet-151-001","pairedCardId":"pk-jp_pokemon-card-151-001"},{"cardId":"pk-jp_mewtwo-ex-starter-set-terastal-001","pairedCardId":"pk-cc_paradox-rift-058"},{"cardId":"pk-jp_ancient-koraidon-ex-starter-deck-build-set-001","pairedCardId":"pk-cc_temporal-forces-026"},{"cardId":"pk-cc_shrouded-fable-001","pairedCardId":"pk-jp_night-wanderer-001"},{"cardId":"pk-jp_pokemon-card-game-battle-academy-001","pairedCardId":"pk-cc_stellar-crown-004"},{"cardId":"pk-jp_ceruledge-ex-starter-set-tera-type-stellar-001","pairedCardId":"pk-cc_surging-sparks-016"},{"cardId":"pk-jp_sylveon-ex-starter-set-tera-type-stellar-001","pairedCardId":"pk-cc_surging-sparks-040"},{"cardId":"pk-jp_ex-starter-set-steven-s-beldum-metagross-ex-001","pairedCardId":"pk-cc_destined-rivals-083"},{"cardId":"pk-jp_marnie-s-morpeko-grimmsnarl-ex-starter-set-ex-001","pairedCardId":"pk-cc_destined-rivals-130"},{"cardId":"pk-cc_black-bolt-001","pairedCardId":"pk-jp_japanese-black-bolt-001"},{"cardId":"pk-cc_white-flare-001","pairedCardId":"pk-jp_japanese-white-flare-001"},{"cardId":"pk-jp_mega-diancie-ex-starter-set-mega-001","pairedCardId":"pk-cc_phantasmal-flames-037"},{"cardId":"pk-jp_mega-starter-set-mega-gengar-ex-001","pairedCardId":"pk-cc_phantasmal-flames-054"},{"cardId":"pk-jp_sprigatito-meowscarada-ex-starter-set-ex-001","pairedCardId":"pk-cc_delta-reign-008"},{"cardId":"pk-jp_eevee-ex-starter-set-ex-001","pairedCardId":"pk-cc_delta-reign-032"},{"cardId":"pk-jp_zorua-zoroark-ex-starter-set-ex-001","pairedCardId":"pk-cc_delta-reign-061"}]){const card=by.get(correction.cardId),paired=by.get(correction.pairedCardId),signature=c=>c.imageVersions.map(v=>v.language+':'+v.image).sort().join('|');assert.equal(signature(card),signature(paired));const prints=api.cardPopupVersions(cards,card,catalog.sets,catalog.products);for(const source of [card,paired])assert.ok(prints.some(v=>v.productId===source.productVersions[0].productId&&v.imageVersions.length===2),'Preserve languages within each product: '+source.id);}

  assert.equal(api.canonicalRarity('Amazing Rare (A)','pokemon'),'Amazing Rare');assert.ok(cards.some(c=>c.game==='pokemon'&&c.rarity==='Amazing Rare'));
  for(const card of cards.filter(card=>card.game==='pokemon')) { assert.ok(!Object.hasOwn(card,'isAlternative'));assert.notEqual(card.variantLabel,'Standard');assert.ok(!/\s+\([^()]+\)$/.test(card.rarity));for(const rarity of card.rarities||[])assert.ok(!/\s+\([^()]+\)$/.test(rarity)); }
  for(const game of ['pokemon','onepiece']){
    const filters=api.defaultCatalogFilters(game);
    assert.equal(filters.art,'standard');
    assert.equal(filters.imageLanguages.join(','),'en,ja');
  }
  assert.ok(api.filterCards(cards,{game:'onepiece',art:'standard'}).length < api.filterCards(cards,{game:'onepiece',art:'all'}).length);
  const fire=by.get('pk-cc_ex-emerald-102'),fireVersions=api.cardPopupVersions(cards,fire,catalog.sets,catalog.products);assert.equal(fireVersions.length,2);assert.equal(new Set(fireVersions.map(v=>v.productId)).size,2);assert.ok(fireVersions.every(v=>v.imageVersions.length===2));
  const popupGroups=new Map();for(const card of cards){const key=api.cardArtworkKey(card);if(!popupGroups.has(key))popupGroups.set(key,[]);popupGroups.get(key).push(card);}
  let translationPairs=0;
  for(const rows of popupGroups.values()){
    const grouped=api.cardPopupVersions(rows,rows[0],catalog.sets,catalog.products);
    assert.equal(grouped.reduce((count,v)=>count+v.languagePrints.length,0),rows.reduce((count,c)=>count+c.productVersions.length,0),'Keep every printed product');
    for(const version of grouped){
      assert.ok(version.imageVersions.length,version.versionKey);assert.equal(new Set(version.imageVersions.map(i=>i.language)).size,version.imageVersions.length);
      if (version.printGroup?.startsWith('regional:')) {
        assert.equal(version.game,'onepiece');
        assert.ok(version.languagePrints.every(print=>print.code===version.code && print.printGroup===version.printGroup));
        assert.deepEqual(plain(version.imageVersions.map(view=>view.language)).sort(),['en','ja']);
      } else assert.ok(version.languagePrints.every(print=>print.productId===version.productId));
      if(version.imageVersions.length>1)translationPairs++;
      for (const image of version.imageVersions.filter(view=>view.language!==version.imageLanguage)) {
        const peers=grouped.filter(other=>other!==version&&other.id!==version.id&&other.productId===version.productId&&other.image===image.image);
        if (!peers.length) continue;
        const previewKey=print=>api.popupVariantPreviews(grouped,print).find(preview=>preview.versionKey===print.versionKey)?.previewKey;
        assert.ok(version.translationGroup&&peers.every(other=>previewKey(other)===previewKey(version)),
          'Il cambio di lingua deve mantenere la miniatura, anche quando la scansione compare in più espansioni: '+version.versionKey);
      }
    }
  }
  assert.ok(translationPairs>9000);
  assert.deepEqual(plain(api.popupLanguages([{language:'en'},{language:'fr'},{language:'ja'}]).map(v=>v.language)),['en','ja']);
  const artistNames=new Map([['pokemon:BASE_SET','Set Base']]);assert.equal(api.filterCards(cards,{game:'pokemon',illustrator:'Ken Sugimori',query:'Set Base',searchExpansions:true,expansionNames:artistNames}).some(c=>c.setId==='BASE_SET'),true);
  const zoro=by.get('op-OP01-025AA3');assert.deepEqual(plain(zoro.productVersions.map(p=>p.productId)),['OP01','ST10']);
  const zoroVersions=api.cardPopupVersions(cards,zoro,catalog.sets,catalog.products),zoroPreview=api.popupVariantPreviews(zoroVersions,api.selectPopupVersion(zoroVersions,zoro.id,'ST10'));assert.equal(zoroPreview.filter(v=>v.image===zoro.image).length,2);
  const zoroActive=api.selectPopupVersion(zoroVersions,zoro.id,'ST10');assert.deepEqual(plain(api.popupExpansionReferences(zoroVersions,zoroActive,'en').map(v=>v.productId)),['ST10']);assert.deepEqual(plain(api.popupExpansionReferences(zoroVersions,zoroActive,'ja').map(v=>v.productId)),['ST10']);
  const sampleVersion=(key,images)=>({game:'onepiece',versionKey:key,imageVersions:images.map(([language,image])=>({language,image}))});
  const basePreview=sampleVersion('base',[['en','base.webp'],['ja','base_JAP.webp']]),reprintPreview=sampleVersion('reprint',[['en','base.webp']]),differentPreview=sampleVersion('different',[['en','base.webp'],['ja','different_JAP.webp']]);
  assert.equal(api.popupVariantPreviews([basePreview,reprintPreview],reprintPreview).length,2);assert.equal(api.popupVariantPreviews([basePreview,reprintPreview],reprintPreview)[1].versionKey,'reprint');assert.equal(api.popupVariantPreviews([basePreview,differentPreview],basePreview).length,2,'A different scan in any common language remains a distinct version');
  assert.equal(api.popupVariantPreviews([{...basePreview,game:'pokemon'},{...reprintPreview,game:'pokemon'}],basePreview).length,2,'Pokemon print versions must stay intact');
  const prices=JSON.parse(await readFile(path.join(site,'cardmarket-prices.json'),'utf8')),entry=prices.entries[0],pricedCard=by.get(entry.cardId),quote=api.cardmarketQuote(prices,pricedCard,entry.productId,entry.language);assert.ok(quote.price);assert.equal(quote.url,'https://www.cardmarket.com/OnePiece/Products?idProduct='+entry.idProduct+'&language=1');assert.equal(api.cardmarketQuote(prices,basePreview,'OP18','en').matched,false);
  for(const trend of[0,null,undefined,-1]){const unavailable=api.cardmarketQuote({...prices,entries:[{...entry,trend,low:null,avg:null,avg1:null,avg7:null,avg30:null}]},pricedCard,entry.productId,entry.language);assert.equal(unavailable.price,'N.D.');assert.equal(unavailable.url,quote.url,'A verified product keeps its link without prices');}
  for(const idProduct of[0,1.5])assert.equal(api.cardmarketQuote({...prices,entries:[{...entry,idProduct}]},pricedCard,entry.productId,entry.language).matched,false);
  const allMarketCoverage=auditGuide(catalog,prices);
  const coverage=allMarketCoverage.OP18;assert.equal(coverage.mapped,318);assert.equal(coverage.scans,319);assert.equal(coverage.english,161);assert.equal(coverage.japanese,157);assert.deepEqual(coverage.unlisted.map(item=>[item.cardId,item.language]),[['op-don-735288','ja']]);
  const op17Coverage=allMarketCoverage.OP17;assert.equal(op17Coverage.mapped,353);assert.equal(op17Coverage.scans,353);assert.equal(op17Coverage.english,177);assert.equal(op17Coverage.japanese,176);assert.deepEqual(op17Coverage.unlisted,[]);
  for(const[id,language,idProduct,version]of [['op-OP17-062_p1','en',904058,2],['op-OP17-062_p2','en',904059,3],['op-OP17-062_p3','en',904060,4],['op-OP17-062_p1','ja',904885,2],['op-OP17-062_p2','ja',904886,3],['op-OP17-062_p3','ja',904887,4],['op-don-712749','en',904350,1],['op-don-712749','ja',911336,1],['op-OP17-040_p1','en',904023,2],['op-OP17-033_p1JP','ja',904846,2]]){const binding=OP17_BINDINGS.find(row=>row[0]===id&&row[1]===language);assert.deepEqual(binding,[id,language,idProduct,version],'Preservare la variante verificata OP17: '+id+':'+language);}
  assert.ok(!OP17_BINDINGS.some(row=>row[0]==='op-OP17-040_p1'&&row[1]==='ja'),'La Treasure Rare inglese non diventa una stampa giapponese');assert.ok(!OP17_BINDINGS.some(row=>row[0]==='op-OP17-033_p1JP'&&row[1]==='en'));
  for(const [id,set,product]of [['op-optcg-op18-119-saint-shamrock-p1','OP18',923817],['op-optcg-don-card-don-4','OP17',904167]]){
    assert.equal(api.cardmarketQuote(prices,by.get(id),set,'en').idProduct,product);
  }
  const kaido=by.get('op-OP17-062_p1'),kaidoEnglish=api.cardmarketQuote(prices,kaido,'OP17','en'),kaidoJapanese=api.cardmarketQuote(prices,kaido,'OP17','ja');assert.equal(kaidoEnglish.url,'https://www.cardmarket.com/OnePiece/Products?idProduct=904058&language=1');assert.equal(kaidoJapanese.url,'https://www.cardmarket.com/OnePiece/Products?idProduct=904885&language=7');assert.equal(api.cardmarketQuote(prices,kaido,'OP18','en').matched,false);
  assert.equal(marketCode({name:'Monkey.D.Luffy (EB04-061)'}),'EB04-061');assert.equal(marketCode({name:'Buggy (P-084)'}),'P-084');assert.equal(marketCode({name:'Don!! (OP17 Rocks Pirates)'}),'DON!!');
  const gunko=by.get('op-OP18-060'),japaneseQuote=api.cardmarketQuote(prices,gunko,'OP18','ja');assert.equal(japaneseQuote.url,'https://www.cardmarket.com/OnePiece/Products?idProduct=926965&language=7');assert.notEqual(japaneseQuote.url,api.cardmarketQuote(prices,gunko,'OP18','en').url);
  const futureJapanese={...prices,entries:[{cardId:gunko.id,productId:'OP18',language:'ja',idProduct:926965,trend:12.34,low:3}]};assert.equal(api.cardmarketQuote(futureJapanese,gunko,'OP18','ja').price,'€ 3,00');futureJapanese.entries[0].trend=null;assert.equal(api.cardmarketQuote(futureJapanese,gunko,'OP18','ja').price,'€ 3,00','Use the same product minimum when its Trend is missing');assert.equal(languageReport(catalog,futureJapanese).available[0].low,3);
  const sourceProducts={version:1,createdAt:prices.catalogCreatedAt,products:curatedBindings().map(({cardId,productId,language,idProduct})=>({idProduct,idCategory:1621,idExpansion:marketEdition(SET_MARKETS[productId],language,idProduct,cardId),name:by.get(cardId).code==='DON!!'?'Don!! ('+productId+' Luffy)':'Test ('+by.get(cardId).code+')'}))};sourceProducts.products.find(p=>p.idProduct===923826).name='Don!! (OP18)';const refreshed=buildGuide(catalog,sourceProducts,{version:1,createdAt:prices.createdAt,priceGuides:[{idProduct:926965,trend:12.34,low:3},{idProduct:904885,trend:null,low:9.99}]});assert.equal(refreshed.entries.find(row=>row.idProduct===926965).trend,12.34);assert.equal(refreshed.entries.find(row=>row.idProduct===923739).trend,null);assert.equal(refreshed.entries.find(row=>row.idProduct===904885).trend,null,'Un minimo giapponese OP17 non sostituisce il Trend');assert.equal(api.cardmarketQuote(refreshed,kaido,'OP17','ja').price,'€ 9,99');sourceProducts.products[0].idExpansion=1;assert.throws(()=>buildGuide(catalog,sourceProducts,{version:1,createdAt:prices.createdAt,priceGuides:[]}),/non conferma/);
  assert.ok(Object.keys(allMarketCoverage).length>=65);assert.ok(prices.entries.filter(row=>(/^OP\d{2}$/.test(row.productId)&&!['OP17','OP18'].includes(row.productId))||row.productId==='ST35').length>=5196,'Preservare le associazioni già curate per OP01–OP16 e ST35, inclusi Koala, i Dash Pack e i DON giapponesi');
  assert.equal(prices.entries.find(row=>row.cardId==='op-OP13-081'&&row.productId==='ST35'&&row.language==='en')?.idProduct,900561,'Il codice errato nel titolo CM non deve nascondere Koala ST35');
  for(const [cardId,cm,ja,image] of [['op-TCG632381',827103,817376,'OP11_021_A02.webp'],['op-TCG632383',827105,817378,'OP11_022_A01.webp']]){
    const card=catalog.cards.find(c=>c.id===cardId);
    assert.ok(card.image.endsWith('/'+image));
    assert.ok(card.imageVersions.some(v=>v.language==='ja'));
    for(const idProduct of [cm,ja])assert.deepEqual(prices.entries.filter(r=>r.idProduct===idProduct).map(r=>r.cardId),[cardId]);
  }
  for(const [set,id,language,marketId]of [['OP07','op-OP07-026_p1','en',775461],['OP06','op-OP06-021','en',760342],['OP06','op-OP06-021_p1','en',760340],['P','op-complete-en-P-107','en',858539],['OP05','op-OP01-016AA8','ja',733268],['OP05','op-ST01-012_p2','ja',733464],['OP05','op-ST01-012_p3','ja',733465],['OP05','op-TCG530122','en',747877],['OP05','op-TCG527026','en',747878],['OP03','op-OP03-018','en',719387],['OP03','op-OP03-018AA','en',719388],['OP03','op-OP03-047AA','en',719380],['OP02','op-OP02-036AA','en',700881],['OP02','op-OP02-072AA','en',700953],['OP01','op-TCG454665','en',690958],['OP01','op-TCG454666','en',690959],['ST35','op-OP13-008','en',900558],['ST35','op-OP13-008','ja',910963],['ST35','op-ST35-003','en',900565],['ST35','op-ST35-005','en',900567]])assert.equal(prices.entries.find(row=>row.cardId===id&&row.productId===set&&row.language===language)?.idProduct,marketId,'Non confondere artwork, firme, manga o ristampe: '+id+':'+set+':'+language);
  assert.notEqual(api.cardmarketQuote(prices,by.get('op-OP13-008'),'OP13','en').url,api.cardmarketQuote(prices,by.get('op-OP13-008'),'ST35','en').url);
  for(const [set,id,language,marketId] of [['OP16','op-OP16-011_p1','en',890538],['OP16','op-OP16-108_p1','ja',890504],['OP14','op-OP14-080_p1','en',865498],['OP13','op-OP13-084_p1','en',857293],['OP13','op-OP13-084_p2','en',857294],['OP13','op-OP09-004_p5','en',857356],['OP13','op-OP09-004_p6','en',857357],['OP12','op-OP09-093_p4','en',843037],['OP12','op-reference-081cd748c3f8','ja',830373],['OP11','op-OP05-119_p7','ja',817345],['OP11','op-OP05-119_p8','ja',817346],['OP08','op-don-OP08','en',788072]])assert.equal(prices.entries.find(row=>row.cardId===id&&row.productId===set&&row.language===language)?.idProduct,marketId,'Preservare la finitura verificata: '+id+':'+language);
  for(const invalid of [0,null,undefined,-1,NaN]){const data={...prices,entries:[{...entry,trend:invalid,low:invalid,avg:invalid,avg1:invalid,avg7:invalid,avg30:invalid}]};assert.equal(api.cardmarketQuote(data,pricedCard,entry.productId,entry.language).price,'N.D.');}
  const minimum=api.cardmarketQuote({...prices,entries:[{...entry,trend:null,low:1.23}]},pricedCard,entry.productId,entry.language);assert.equal(minimum.price,'€ 1,23');assert.equal(minimum.metric,'low');assert.equal(minimum.url,quote.url);
  const firstPrice=api.cardmarketQuote({...prices,entries:[{...entry,trend:4.56,low:1.23}]},pricedCard,entry.productId,entry.language);assert.equal(firstPrice.price,'€ 1,23');assert.equal(firstPrice.metric,'low');
  for(const id of ['op-complete-ja-P-008','op-complete-en-P-008'])assert.deepEqual(by.get(id).releaseDates,{ja:'2022-08-04',en:'2022-08-04'});
  assert.equal(by.get('op-complete-ja-P-028_p1').releaseDates.ja,'2023-03-02');assert.equal(by.get('op-complete-ja-P-017_p2').releaseDates.ja,'2024-03-01');assert.ok(by.get('op-complete-ja-P-017_p2').releaseDateDayDefault);
  assert.ok(!by.get('op-complete-ja-P-073').releaseDates?.ja,'L’apertura di una candidatura non è la distribuzione della carta');
  const pricePanel={isConnected:true,innerHTML:''},priceContext=createContext({URL,pricesWithHistory:async()=>prices,trendChart:runInContext('trendChart',context),cardmarketQuote:api.cardmarketQuote,esc:v=>String(v),shortDateLabel:v=>v,languageName:v=>v,icon:()=>'<svg></svg>'});
  new Script(app.slice(app.indexOf('async function renderCardmarketPrice('),app.indexOf('function toast('))).runInContext(priceContext);
  const renderPrices=runInContext('renderCardmarketPrice',priceContext);await renderPrices(pricePanel,[{...pricedCard,productId:entry.productId},{...pricedCard,productId:'MISSING'}],entry.language);assert.equal((pricePanel.innerHTML.match(/class="price-reference"/g)||[]).length,2);assert.match(pricePanel.innerHTML,/<a [^>]+href="https:\/\/www\.cardmarket\.com\//);assert.match(pricePanel.innerHTML,/minCondition=2/);assert.match(pricePanel.innerHTML,/<span>—<\/span>/);
  priceContext.pricesWithHistory=async()=>{throw Error('offline');};await renderPrices(pricePanel,[{},{}],'en');assert.equal((pricePanel.innerHTML.match(/<a /g)||[]).length,2,'Keep CardMarket search links when the list cannot load');
  const law=by.get('op-ST02-009'),versions=api.cardPopupVersions(cards,law,catalog.sets,catalog.products);assert.equal(versions.length,4);
  const family=api.selectPopupVersion(versions,law.id,'FAMILY_DECK_JP'),starter=api.selectPopupVersion(versions,law.id,'ST02');assert.equal(family.product.releaseDate,'2023-04-29');assert.equal(family.imageVersions.length,1);assert.equal(family.imageVersions[0].language,'ja');assert.equal(starter.product.releaseDate,'2022-12-02');assert.notEqual(family.setId,starter.setId);
  const wc=catalog.sets.find(s=>s.id==='WORLD_CHAMPIONSHIPS_2007');assert.ok(wc?.productCount>1);const wcProducts=catalog.products.filter(p=>p.setId===wc.id&&p.game==='pokemon');assert.equal(wcProducts.length,wc.productCount);
  const dialog={querySelector:s=>nodes[s],hidden:true,innerHTML:'',dataset:{},scrollTop:0,classList:{toggle(){}},addEventListener(){}};const nodes={'#card-dialog':dialog,'.variant-list':{scrollTop:0},'.history-plot':{},'.detail-info-content':{scrollTop:0,style:{removeProperty(){}}},'.detail-body':{scrollTop:0},'.variant-thumb.selected':{focus(){}},'.detail-close':{focus(){}}};
  const popupState={sets:['onepiece:LEARNING_DECKS']};
  const popup=createContext({Intl,URL});
  new Script(app).runInContext(popup);
  Object.assign(popup,{
    document:{activeElement:{closest:()=>true}},loadVisibleImages:()=>()=>{},
    patchPopupContent:(d,m)=>{d.innerHTML=m;return false;}
  });
  const dialogApi=runInContext('createCardDialog',popup)({
    getCatalog:()=>({catalog,cardsById:by,results:[law]}),state:popupState,
    savedPrint:()=>null,onClose(){},reviewDrafts:new Map(),$:s=>nodes[s],esc:v=>String(v??''),
    icon:()=>'',languageName:l=>l,dateLabel:d=>d,shortDateLabel:d=>d,favoriteMarkup:()=>'',renderCardmarketPrice(){}
  });
  const {openCard}=dialogApi;
  openCard('op-ST02-009');assert.equal(dialogApi.currentCardProductId,'FAMILY_DECK_JP');
  nodes['.detail-info-content'].scrollTop=220;nodes['.variant-list'].scrollTop=130;dialog.scrollTop=19;openCard('op-ST02-009','variant','ST02');assert.equal(nodes['.detail-info-content'].scrollTop,220);assert.equal(nodes['.variant-list'].scrollTop,130);assert.equal(dialog.scrollTop,19);assert.equal(dialogApi.currentCardProductId,'ST02');assert.match(dialog.innerHTML,/2022-07-08/);dialogApi.selectPopupLanguage('en');assert.match(dialog.innerHTML,/2022-12-02/);
  popupState.sets=[];openCard('pk-BASE_SET-1');assert.ok(dialog.innerHTML.indexOf('mobile-print')<dialog.innerHTML.indexOf('print-types-row'));assert.ok(!dialog.innerHTML.includes('print-versions'));assert.ok(!dialog.innerHTML.includes('data-toggle-variants'));assert.ok(dialog.innerHTML.indexOf('card-observation-form')<dialog.innerHTML.indexOf('detail-variants'));
  openCard('pk-cc_sm-trainer-kit-alolan-ninetales-4');assert.ok(!dialog.innerHTML.includes('print-types-row'),'Normal cards must not show a print-type label or an empty row');

  popupState.sets=['pokemon:cc_ex-emerald'];openCard('pk-cc_ex-emerald-102','card','cc_ex-emerald','en');assert.equal(dialogApi.currentCardId,'pk-cc_ex-emerald-102');
  nodes['.detail-info-content'].scrollTop=170;openCard('pk-jp_magma-vs-aqua-two-ambitions-fire-energy','language','jp_magma-vs-aqua-two-ambitions','ja');assert.equal(dialogApi.currentCardId,'pk-jp_magma-vs-aqua-two-ambitions-fire-energy');assert.equal(dialogApi.currentCardProductId,'jp_magma-vs-aqua-two-ambitions');assert.equal(nodes['.detail-info-content'].scrollTop,170);assert.match(dialog.innerHTML,/data-language="ja"/);assert.ok(!dialog.innerHTML.includes('class="variants"'),'Translations must not become duplicate thumbnails');
  openCard('op-OP01-025AA3','card','ST10','en');assert.match(dialog.innerHTML,/data-image-language="en"/);assert.match(dialog.innerHTML,/data-image-language="ja"/);
  openCard('op-OP17-062','card','OP17','ja');openCard('op-OP17-062_p1','variant','OP17');assert.match(dialog.innerHTML,/data-language="ja"/,'La lingua scelta segue le varianti dello stesso popup');
  openCard('op-ST02-009','card','ST02');assert.match(dialog.innerHTML,/data-language="en"/,'Una nuova carta riparte dalla lingua predefinita');
  const reviews=globalThis.TCG_REVIEW_NOTES;
  const payload={id:'d28337cb-03c3-478b-b4e4-0ddcbe3f41bc',cardId:law.id,setId:family.setId,productId:'FAMILY_DECK_JP',language:'ja',text:'Controlla questa stampa'};
  const note=reviews.createObservation(catalog,payload);
  assert.equal(note.schemaVersion,2);assert.equal(note.productId,'FAMILY_DECK_JP');assert.equal(note.language,'ja');assert.ok(note.image.startsWith('cards/onepiece/'));assert.equal(note.versionKey,law.id+':FAMILY_DECK_JP');
  for(const change of [{language:'en'},{productId:'missing'},{setId:'missing'},{text:''}])assert.throws(()=>reviews.createObservation(catalog,{...payload,...change}));
  const remoteNotes=new Map(),noteAuth={currentUser:{uid:'unit-user'}};let noteWrites=0;
  const noteSdk={doc:(_db,collection,id)=>collection+'/'+id,serverTimestamp:()=> 'SERVER_TIME',runTransaction:async(_db,callback)=>callback({get:async ref=>({exists:()=>remoteNotes.has(ref),data:()=>remoteNotes.get(ref)}),set:(ref,data)=>{noteWrites++;remoteNotes.set(ref,data);}})};
  await reviews.saveObservation(noteSdk,{},noteAuth,note);await reviews.saveObservation(noteSdk,{},noteAuth,note);assert.equal(noteWrites,1,'Retry must not duplicate a submission');
  const stored=remoteNotes.get('cardObservations/'+note.id);assert.equal(stored.authorUid,'unit-user');assert.equal(stored.productId,'FAMILY_DECK_JP');assert.equal(stored.createdAt,'SERVER_TIME');
  await assert.rejects(()=>reviews.saveObservation(noteSdk,{},noteAuth,{...note,text:'Changed'}));
  noteAuth.currentUser={uid:'another-user'};await assert.rejects(()=>reviews.saveObservation(noteSdk,{},noteAuth,note));
  noteAuth.currentUser=null;await assert.rejects(()=>reviews.saveObservation(noteSdk,{},noteAuth,note));
  noteAuth.currentUser={uid:'unit-user'};const changingSdk={...noteSdk,runTransaction:async(_db,callback)=>callback({get:async()=>{noteAuth.currentUser={uid:'another-user'};return {exists:()=>false};},set:()=>{throw Error('Must not write after account change');}})};await assert.rejects(()=>reviews.saveObservation(changingSdk,{},noteAuth,note));
  assert.match(reviews.errorMessage({code:'unavailable'}),/Connessione/);
  console.log('Test funzionali superati: set unificati, dettagli delle stampe, inventari importati, tipi, ricerca, tocchi dei filtri, migrazioni preferiti, popup multilingua, prezzi e segnalazioni Firestore.');
}

if (process.argv.includes('--check')) await check();
else if (process.argv.includes('--test')) await test();
else {
  const portIndex = process.argv.indexOf('--port');
  const port = Number(portIndex >= 0 ? process.argv[portIndex + 1] : process.env.PORT || 5300);
  const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2':'font/woff2', '.wasm':'application/wasm' };
  const server = http.createServer(async (request, response) => {
    if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405, { Allow: 'GET, HEAD' }); response.end(); return; }
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (pathname.includes('\0') || pathname.includes('\\')) throw new Error('Invalid path');
      const target = path.resolve(site, '.' + (pathname === '/' ? '/index.html' : pathname));
      if (!target.startsWith(site + path.sep) || !(await stat(target)).isFile()) throw new Error('Not found');
      const data = await readFile(target);
      response.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      response.end(request.method === 'HEAD' ? undefined : data);
    } catch { response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('Risorsa non trovata'); }
  });
  server.on('error', error => { console.error(error.message); process.exitCode = 1; });
  server.listen(port, '127.0.0.1', () => console.log(`TCG Art Atlas: http://127.0.0.1:${port}\nCtrl+C per terminare.`));
}
