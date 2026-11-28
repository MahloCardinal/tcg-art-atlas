import http from 'node:http';
import path from 'node:path';
import {readFile,readdir,stat,mkdir,writeFile,open} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {Script,createContext,runInContext} from 'node:vm';
import assert from 'node:assert/strict';
import {handleObservationRequest,saveObservation} from './review-notes.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const site=path.join(root,'public');
const prefix='globalThis.TCG_ART_ATLAS_CATALOG=';
async function readCatalog(){const s=(await readFile(path.join(site,'catalog.js'),'utf8')).trim();assert.ok(s.startsWith(prefix)&&s.endsWith(';'));return JSON.parse(s.slice(prefix.length,-1));}
async function check(){
  const catalog=await readCatalog();const app=await readFile(path.join(site,'app.js'),'utf8');new Script(app,{filename:'app.js'});
  const ids=new Set(),images=new Set(['logos/pokemon_logo.webp','logos/onepiece_logo.webp','logos/tcg_art_atlas_logo.webp']);
  const sets=new Map(catalog.sets.map(s=>[s.game+':'+s.id,s]));assert.equal(sets.size,catalog.sets.length);
  const products=new Map(catalog.products.map(p=>[p.game+':'+p.id,p]));assert.equal(products.size,catalog.products.length);
  const obsolete=/\bbase[1-9]\d*\b/i;assert.ok(!obsolete.test(JSON.stringify(catalog)),'Identificatore espansione obsoleto nel catalogo');
  for(const product of products.values())assert.ok(sets.has(product.game+':'+product.setId),'Prodotto senza set unificato');
  const artistAliases=new Map(Object.entries(catalog.illustratorAliases||{}).map(([alias,name])=>[alias.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),name]));
  for(const card of catalog.cards){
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
    const seen=new Set();
    for(const version of card.productVersions){
      assert.ok(!seen.has(version.productId));seen.add(version.productId);const product=products.get(card.game+':'+version.productId);assert.ok(product);
      assert.equal(product.setId,version.setId);assert.ok((card.setIds||[card.setId]).includes(version.setId));
      assert.ok(version.languages.length&&version.languages.every(lang=>views.some(v=>v.language===lang)));
    }
  }
  for(const set of sets.values()){
    assert.match(set.folder,/^[A-Z0-9]+(?:_[A-Z0-9]+)*$/);if(set.image)images.add(set.image);if(set.symbol)images.add(set.symbol);
    if(set.productCount)assert.equal([...products.values()].filter(p=>p.game===set.game&&p.setId===set.id).length,set.productCount);
  }
  let bytes=0;const queue=[...images];let cursor=0;
  await Promise.all(Array.from({length:12},async()=>{while(cursor<queue.length){const image=queue[cursor++],handle=await open(path.join(site,image),'r');try{const header=Buffer.alloc(12);await handle.read(header,0,12,0);const info=await handle.stat();assert.equal(header.toString('ascii',0,4),'RIFF',image);assert.equal(header.toString('ascii',8,12),'WEBP',image);assert.equal(header.readUInt32LE(4)+8,info.size,image);bytes+=info.size;}finally{await handle.close();}}}));
  async function files(relative=''){let result=[];for(const item of await readdir(path.join(site,relative),{withFileTypes:true})){const name=relative?relative+'/'+item.name:item.name;if(item.isDirectory()){assert.ok(!relative||name.startsWith('cards/'),'Annidamento eccessivo');result.push(...await files(name));}else result.push(name);}return result;}
  for(const file of await files())if(file.endsWith('.webp'))assert.ok(images.has(file),'Immagine inutilizzata: '+file);
  const sources=JSON.parse(gunzipSync(await readFile(path.join(root,'scripts/catalog-sources.json.gz'))));assert.equal(sources.schemaVersion,1);assert.ok(!obsolete.test(JSON.stringify(sources)));
  assert.ok((await stat(path.join(root,'scripts/catalog-sources.json.gz'))).size<3_000_000,'Indice fonti troppo grande');
  const notes=JSON.parse(await readFile(path.join(root,'CARD_NOTES.json'),'utf8'));assert.equal(notes.schemaVersion,1);assert.ok(Array.isArray(notes.entries));
  console.log(`Verifica completata: ${catalog.cards.length} stampe, ${catalog.sets.length} set unificati, ${catalog.products.length} prodotti, ${images.size} immagini (${(bytes/1048576).toFixed(2)} MB).`);
  return{catalog,app,sources};
}
async function test(){
  const{catalog,app,sources}=await check();const context=createContext({URL,Intl,TCG_ART_ATLAS_CATALOG:catalog});new Script(app).runInContext(context);
  const api=runInContext('({canonicalIllustrator,indexIllustrators,filterIllustrators,bindMobileFilterToggle,catalogSortOptions,defaultCatalogSort,filterCards,cardArtworkKey,cardVariants,visibleCardResults,cardPopupVersions,selectPopupVersion,cardProductImages,cardDisplaySet,canonicalRarity,orderedTraits,orderedRarities,resolveAlias,legacyIdHash,portableList,importListContent,validateLibrary,emptyLibrary,loadCollection,assignFavoriteLists,saveFavoriteSelection,clearFavoriteList,migrateFavoriteIds,validListName,cardPrintCode,pokemonPrintTypes,catalogSetSelections,expansionTiles,groupExpansionSets,filterExpansionSets,expansionCategoryMap,formatSetName,setFullLabel,popupReleaseDateRows,printedDateLabel,cardRarities,factValue,pageNumber,listExportFilename,STORAGE_KEY})',context);
  const cards=catalog.cards,by=new Map(cards.map(c=>[c.id,c])),plain=value=>JSON.parse(JSON.stringify(value));
  assert.deepEqual(plain(api.catalogSortOptions('pokemon')).map(([value])=>value),['name','name-desc','recent','oldest']);assert.equal(api.defaultCatalogSort('pokemon'),'recent');assert.equal(api.defaultCatalogSort('onepiece'),'index');assert.equal(api.defaultCatalogSort('onepiece',['onepiece:P']),'index-desc');assert.ok(api.catalogSortOptions('onepiece').some(([value])=>value==='index-desc'));
  const otherProducts=api.groupExpansionSets(catalog.sets.filter(set=>set.game==='onepiece')).find(group=>group.name==='Altri prodotti');assert.ok(otherProducts.sets.some(set=>set.id==='DOUBLE_PACKS'));assert.ok(!api.groupExpansionSets(catalog.sets.filter(set=>set.game==='onepiece')).some(group=>group.name==='Double Pack'));

  for(const [alias,name]of Object.entries(catalog.illustratorAliases)){assert.equal(api.canonicalIllustrator(alias),name);assert.equal(api.canonicalIllustrator(name),name);assert.ok(cards.some(card=>card.illustrator===name));}
  const artists=api.indexIllustrators(cards);assert.equal(api.filterIllustrators(artists,'Big Mama Tagawa CR CG').length,1);assert.equal(api.filterIllustrators(artists,'SHIE').length,1);assert.equal(api.filterIllustrators(artists,'SHIE')[0].name,'SIE NANAHARA');
  const bigMama='"Big Mama" Tagawa & CR CG gangs',oldBigMama='"Big Mama" Tagawa, CR CG gangs';assert.equal(api.filterCards(cards,{game:'pokemon',illustrator:oldBigMama}).length,9);assert.equal(api.filterCards(cards,{game:'pokemon',illustrator:bigMama}).length,9);assert.ok(artists.some(artist=>artist.name==='"Big Mama" Tagawa'));assert.ok(artists.some(artist=>artist.name==='CR CG gangs'));
  const nanahara=artists.find(artist=>artist.name==='SIE NANAHARA');assert.ok(nanahara.games.pokemon>0&&nanahara.games.onepiece>0);

  const artworkImports=Object.values(sources.batches).filter(batch=>batch.artworkOnly),newArtworkIds=new Set(artworkImports.flatMap(batch=>batch.addedCardIds));
  const previousArtworks=new Set(cards.filter(card=>!newArtworkIds.has(card.id)).map(api.cardArtworkKey));
  assert.ok(newArtworkIds.size<=10000,'Il lotto di nuove illustrazioni supera il limite richiesto');
  const addedArtworks=new Set();
  for(const id of newArtworkIds){const card=by.get(id);assert.ok(card,id);assert.equal(card.imageVersions.length,1);assert.equal(card.isAlternative,false);assert.ok(!card.imageUnavailable);const key=api.cardArtworkKey(card);assert.ok(!previousArtworks.has(key),'Nuova carta con illustrazione già presente: '+id);assert.ok(!addedArtworks.has(key),'Illustrazione ripetuta nel lotto: '+id);addedArtworks.add(key);}
  assert.equal(artworkImports.reduce((count,batch)=>count+batch.newScans,0),newArtworkIds.size,'Una sola scansione nativa per nuova illustrazione');
  assert.equal(api.printedDateLabel('1999'),'1999');assert.equal(api.printedDateLabel('1999-11'),'novembre 1999');assert.equal(api.printedDateLabel('1999-11',true),'11/1999');assert.equal(api.printedDateLabel('1999-11-09',true),'09/11/1999');assert.equal(api.printedDateLabel(null),'N.D.');
  const touchHandlers={},captures=[];let drawerOpen=false,toggleCalls=0;
  api.bindMobileFilterToggle({addEventListener(type,fn){touchHandlers[type]=fn;},setPointerCapture(id){captures.push(id);}},{isMobile:()=>true,isOpen:()=>drawerOpen,toggle:()=>{drawerOpen=!drawerOpen;toggleCalls++;}});
  const touch={isPrimary:true,button:0,pointerType:'touch',pointerId:7,detail:1,preventDefault(){},stopPropagation(){}};
  touchHandlers.pointerdown(touch);assert.equal(drawerOpen,true,'Opening must happen before release, even when click is consumed by scrolling');assert.deepEqual(captures,[7]);
  touchHandlers.click(touch);assert.equal(drawerOpen,true);assert.equal(toggleCalls,1,'Opening click must not toggle twice');
  touchHandlers.pointerdown(touch);assert.equal(drawerOpen,true,'Closing must leave the button in place until click');touchHandlers.click(touch);assert.equal(drawerOpen,false);
  touchHandlers.pointerdown(touch);touchHandlers.pointerdown(touch);touchHandlers.click(touch);assert.equal(drawerOpen,false,'Next tap closes even if the opening click was not emitted');
  touchHandlers.click({...touch,detail:0});assert.equal(drawerOpen,true,'Keyboard activation remains available');touchHandlers.click({...touch,detail:0});assert.equal(drawerOpen,false);
  touchHandlers.pointerdown({...touch,pointerType:'mouse'});assert.equal(drawerOpen,false);touchHandlers.click(touch);assert.equal(drawerOpen,true);touchHandlers.click(touch);assert.equal(drawerOpen,false);
  touchHandlers.pointerdown(touch);touchHandlers.pointercancel();touchHandlers.click({...touch,detail:0});assert.equal(drawerOpen,false);

  for(const[alias,target]of Object.entries(catalog.aliases))assert.ok(by.has(api.resolveAlias(target,catalog.aliases)),alias);
  for(const[alias,target]of Object.entries(catalog.setAliases))assert.ok(catalog.sets.some(s=>s.game+':'+s.id===api.resolveAlias(target,catalog.setAliases)),alias);
  for(const name of ['Nuova','Pokémon','A_B.C,D'])assert.ok(api.validListName(name));for(const name of ['','Due parole','1234567890123456','A/B'])assert.ok(!api.validListName(name));
  const lib=api.validateLibrary({schemaVersion:2,lists:[{id:'old',name:'Vecchia',favorites:['a'],notes:{a:'n'}},{id:'new',name:'Nuova',favorites:['a'],notes:{a:'m'}}],defaultListId:'old'});
  assert.deepEqual(Array.from(lib.lists,x=>x.id),['new','old']);assert.deepEqual(plain(api.validateLibrary(lib)),plain(lib));
  assert.throws(()=>api.saveFavoriteSelection(lib,'a',[]));assert.throws(()=>api.saveFavoriteSelection(lib,'a',['missing']));
  const cleared=api.clearFavoriteList(lib,'new');assert.equal(cleared.lists[0].favorites.length,0);assert.equal(cleared.lists[1].favorites.length,1);assert.equal(cleared.defaultListId,'old');assert.equal(cleared.lists[0].name,'Nuova');
  const base=by.get('pk-BASE_SET-1');assert.ok(base);assert.equal(api.cardPrintCode(base),'#1/102');
  const oldId='pk-'+String.fromCharCode(98,97,115,101)+'1-1';assert.equal(api.resolveAlias(oldId,catalog.aliases),base.id);
  const migrated=api.migrateFavoriteIds({lists:[{id:'x',name:'Test',favorites:[oldId,base.id],notes:{[oldId]:'keep'}}]},catalog.aliases);assert.deepEqual(Array.from(migrated.lists[0].favorites),[base.id]);assert.equal(migrated.lists[0].notes[base.id],'keep');
  const exportFile=api.portableList({name:'Test',favorites:[base.id]},cards,catalog.aliases);assert.equal(exportFile.cards[0].code,'1/102');
  const imported=api.importListContent({lists:[{id:'x',name:'Keep',favorites:[],notes:{}}]},'x',exportFile,cards,catalog.aliases);assert.equal(imported.lists[0].favorites[0],base.id);assert.equal(imported.lists[0].name,'Keep');
  const oldCode=String.fromCharCode(98,97,115,101)+'1-1';assert.equal(api.importListContent({lists:[{id:'x',favorites:[],notes:{}}]},'x',{name:'Old',cards:[{code:oldCode,variant:oldId}]},cards,catalog.aliases).lists[0].favorites[0],base.id);
  assert.equal(api.pokemonPrintTypes({finishes:['holo'],editions:[]}),'Holo');assert.equal(api.pokemonPrintTypes({finishes:['normal'],editions:[]}), '');assert.equal(api.pokemonPrintTypes({finishes:['standard','non_holo'],editions:[]}), '');assert.equal(api.pokemonPrintTypes({finishes:['normal','holo','reverse'],editions:['firstEdition']}),'Holo / Reverse holo / 1° edizione');
  const rgbMew=api.filterCards(cards,{game:'pokemon',rarities:['RGB Rare'],art:'all'});assert.equal(rgbMew.length,3);assert.ok(rgbMew.every(card=>card.name==='Mew'&&card.types.includes('Psychic')));assert.deepEqual(rgbMew.map(card=>card.printedNumber).sort(),['B/RGB','G/RGB','R/RGB']);assert.equal(new Set(rgbMew.map(card=>card.image)).size,3);
  assert.equal(api.filterCards(cards,{game:'pokemon',query:'hidden legends'}).length,0);assert.ok(api.filterCards(cards,{game:'pokemon',query:'Alakazam Ken'}).length);
  const fixture={id:'a',game:'pokemon',name:'Pikachu',code:'INTERNAL_SET-1',number:'1',printedNumber:'SWSH001',illustrator:'Atsuko Nishida'};assert.equal(api.filterCards([fixture],{game:'pokemon',query:'SWSH001'}).length,1);assert.equal(api.filterCards([fixture],{game:'pokemon',query:'INTERNAL_SET'}).length,0);
  assert.equal(api.pageNumber('999',5,1),5);assert.equal(api.pageNumber('bad',5,2),2);assert.equal(api.listExportFilename('Lista'),'Lista_TCGArtAtlas.json');
  assert.equal(api.canonicalRarity('Common (C)','pokemon'),'Common');assert.deepEqual(Array.from(api.orderedTraits(['Energy','Grass','Unknown','Trainer'],'pokemon')),['Grass','Trainer','Energy','Unknown']);
  assert.equal(api.canonicalRarity('PR','onepiece'),'Promo (P)');
  assert.deepEqual(Array.from(api.orderedRarities(['Promo (P)','L','C'],'onepiece')),['C','L','Promo (P)']);
  const specials=api.filterCards(cards,{game:'onepiece',art:'standard',rarities:['SP CARD']});assert.ok(specials.length>0);assert.ok(specials.every(c=>c.rarity==='SP CARD'));
  assert.ok(!cards.some(c=>c.game==='onepiece'&&['P','PR'].includes(c.rarity)));
  const promoNumbers=cards.filter(c=>c.game==='onepiece'&&/^P-\d+$/.test(c.code)).map(c=>Number(c.code.slice(2)));assert.deepEqual(promoNumbers,[...promoNumbers].sort((a,b)=>a-b));
  const alakazam=cards.filter(c=>!newArtworkIds.has(c.id)&&c.game==='pokemon'&&/alakazam/i.test(c.name)&&c.releaseDate<'2012-01-01');assert.equal(alakazam.length,27);assert.equal(api.visibleCardResults(alakazam,'all').length,9);
  assert.equal(api.cardVariants(cards,base).length,3);assert.notEqual(api.cardArtworkKey(by.get('pk-TEAM_ROCKET-17')),api.cardArtworkKey(by.get('pk-jp_champion-road-066')),'Distinguere le illustrazioni diverse di Rainbow Energy');
  for(const game of ['pokemon','onepiece'])assert.equal(api.groupExpansionSets(catalog.sets.filter(s=>s.game===game)).flatMap(g=>g.sets).length,catalog.sets.filter(s=>s.game===game).length);
  assert.equal(api.expansionTiles(catalog.sets).length,catalog.sets.length);assert.deepEqual(Array.from(api.catalogSetSelections('onepiece','DP03',catalog.sets,catalog.setAliases)),['onepiece:DOUBLE_PACKS']);
  assert.deepEqual(Array.from(api.catalogSetSelections('pokemon',String.fromCharCode(98,97,115,101)+'1',catalog.sets,catalog.setAliases)),['pokemon:BASE_SET']);
  const batch=sources.batches['2022-2023-next-twenty'];assert.equal(batch.coverage.length,20);assert.equal(batch.artworkRecords,3150);assert.equal(batch.addedCardIds.length,3130);
  const remaining=sources.batches['2023-2026-remaining-expansions'];assert.equal(remaining.coverage.length,35);assert.equal(remaining.artworkRecords,5107);assert.equal(remaining.addedCardIds.length,5072);
  assert.ok(catalog.sets.filter(s=>s.game==='pokemon'&&s.category==='expansion').every(s=>!sources.sets['pokemon:'+s.id][1]),'An expansion must not remain a one-card preview');
  assert.equal(remaining.previewCounterpartCorrections.length,15);
  assert.deepEqual(Array.from(by.get('pk-jp_storm-emeralda-095').types),['Colorless']);
  assert.deepEqual(Array.from(by.get('pk-jp_inferno-x-037').types),['Psychic']);
  assert.deepEqual(Array.from(by.get('pk-jp_japanese-black-bolt-065').types),['Metal']);
  for(const id of ['jp_japanese-black-bolt','jp_japanese-white-flare'])assert.ok(sources.sourceSets[sources.sets['pokemon:'+id][0]].startsWith('japanese/'+id.replace('jp_japanese-','')));
  const differentGoldArt=sources.rejectedPairs.filter(pair=>pair.excludeCounterpart);assert.equal(differentGoldArt.length,6);
  for(const pair of differentGoldArt){const a=by.get(pair.a),b=by.get(pair.b);assert.notEqual(api.cardArtworkKey(a),api.cardArtworkKey(b),'Different gold illustrations must remain separate');assert.equal(a.imageVersions.length,1);assert.equal(b.imageVersions.length,1);}
  assert.equal(api.cardArtworkKey(by.get('pk-cc_gym-series-three-028')),api.cardArtworkKey(by.get('pk-jp_mega-brave-017')),'The Gym stamp does not change the Cinderace illustration');
  for(const imported of Object.values(sources.batches))for(const set of imported.coverage){
    if(imported.artworkOnly){assert.ok(set.selectedCardIds.every(id=>imported.addedCardIds.includes(id)));for(const id of set.selectedCardIds){assert.ok(by.has(id),id);assert.equal(by.get(id).productVersions[0].productId,set.productId);}}
    else {const members=cards.filter(c=>c.game==='pokemon'&&c.setId===set.setId&&!newArtworkIds.has(c.id));assert.equal(members.filter(c=>!c.isAlternative).length,set.sourceCount,set.setId);for(const id of set.standardCardIds)assert.ok(by.has(id),id);}
  }

  const world2000=cards.filter(c=>c.setId==='PIKACHU_WORLD_COLLECTION_BASE_SET'),world2010=cards.filter(c=>c.setId==='PIKACHU_WORLD_COLLECTION_HEARTGOLD_SOULSILVER');
  assert.equal(world2000.length,9);assert.equal(world2010.length,19);
  assert.deepEqual([...new Set(world2000.map(c=>c.imageLanguage))].sort(),['de','en','es','fr','it','ko','nl','pt','zh-hant']);
  assert.deepEqual([...new Set(world2010.map(c=>c.imageLanguage))].sort(),['de','en','es','fr','it','ja','ko','pl','pt']);
  assert.equal(api.visibleCardResults(world2000,'all').length,9);assert.equal(api.visibleCardResults(world2010,'all').length,9,'World Collection languages have nine different illustrations');
  for(const card of [...world2000,...world2010]){assert.equal(card.imageVersions.length,1);assert.equal(card.imageVersions[0].language,card.imageLanguage);}
  assert.equal(by.get('pk-jp_pikachu-world-collection-pikachu-en').imageLanguage,'en','Japanese product does not imply Japanese printed language');
  const worldGreen=by.get('pk-jp_pikachu-world-collection-pikachu-v2'),worldBlue=by.get('pk-jp_pikachu-world-collection-pikachu-v1');
  assert.equal(api.cardArtworkKey(worldGreen),api.cardArtworkKey(worldBlue));assert.notEqual(worldGreen.image,worldBlue.image);
  const worldVersions=api.cardPopupVersions(world2010,worldGreen,catalog.sets,catalog.products);
  assert.equal(worldVersions.length,3);assert.ok(worldVersions.every(v=>v.imageVersions.length===1&&v.imageLanguage==='ja'),'Blue and green keep their own Japanese scan');
  assert.ok(world2010.every(c=>c.finishes.length===1&&c.finishes[0]==='holo'));
  assert.ok(world2010.every(c=>c.rarity==='Promo'&&!c.printedNumber));
  for(const productId of ['cc_pikachu-world-collection','jp_pikachu-world-collection'])assert.equal(world2010.filter(c=>c.productVersions[0].productId===productId).length,productId.startsWith('jp_')?10:9);
  assert.equal(batch.previewCounterpartCorrections.length,8);
  for(const correction of batch.previewCounterpartCorrections){const card=by.get(correction.cardId),paired=by.get(correction.pairedCardId),signature=c=>c.imageVersions.map(v=>v.language+':'+v.image).sort().join('|');assert.equal(signature(card),signature(paired));assert.ok(api.cardPopupVersions(cards,card,catalog.sets,catalog.products).some(v=>v.languagePrints.some(p=>p.id===card.id)&&v.languagePrints.some(p=>p.id===paired.id)),'An exact preview counterpart must not remain a duplicate translation thumbnail');}

  assert.equal(api.canonicalRarity('Amazing Rare','pokemon'),'Amazing Rare (A)');assert.ok(!cards.some(c=>c.game==='pokemon'&&c.rarity==='Amazing Rare'));
  const fire=by.get('pk-cc_ex-emerald-102'),fireVersions=api.cardPopupVersions(cards,fire,catalog.sets,catalog.products);assert.equal(fireVersions.length,1);assert.equal(fireVersions[0].imageVersions.length,2);assert.equal(fireVersions[0].languagePrints.length,2);
  const popupGroups=new Map();for(const card of cards){const key=api.cardArtworkKey(card);if(!popupGroups.has(key))popupGroups.set(key,[]);popupGroups.get(key).push(card);}
  let translationPairs=0;
  for(const rows of popupGroups.values()){
    const grouped=api.cardPopupVersions(rows,rows[0],catalog.sets,catalog.products);
    assert.equal(grouped.reduce((count,v)=>count+v.languagePrints.length,0),rows.reduce((count,c)=>count+c.productVersions.length,0),'Keep every printed product');
    for(const version of grouped){
      assert.ok(version.imageVersions.length,version.versionKey);assert.equal(new Set(version.imageVersions.map(i=>i.language)).size,version.imageVersions.length);
      if(version.languagePrints.length>1)translationPairs++;
      for(const image of version.imageVersions)if(image.language!==version.imageLanguage)assert.ok(!grouped.some(other=>other!==version&&other.image===image.image&&other.image!==version.image),'Language must not select a different version thumbnail: '+version.versionKey);
    }
  }
  assert.ok(translationPairs>9000);
  const law=by.get('op-ST02-009'),versions=api.cardPopupVersions(cards,law,catalog.sets,catalog.products);assert.equal(versions.length,4);
  const family=api.selectPopupVersion(versions,law.id,'FAMILY_DECK_JP'),starter=api.selectPopupVersion(versions,law.id,'ST02');assert.equal(family.product.releaseDate,'2023-04-29');assert.equal(family.imageVersions.length,1);assert.equal(family.imageVersions[0].language,'ja');assert.equal(starter.product.releaseDate,'2022-12-02');assert.notEqual(family.setId,starter.setId);
  const wc=catalog.sets.find(s=>s.id==='WORLD_CHAMPIONSHIPS_2007');assert.ok(wc?.productCount>1);const wcProducts=catalog.products.filter(p=>p.setId===wc.id&&p.game==='pokemon');assert.equal(wcProducts.length,wc.productCount);
  const dialog={open:false,innerHTML:'',dataset:{},scrollTop:0,classList:{toggle(){}},showModal(){this.open=true;}};const nodes={'#card-dialog':dialog,'.variant-list':{scrollLeft:0},'.detail-info-content':{scrollTop:0},'.detail-body':{scrollTop:0},'.variant-thumb.selected':{focus(){}},'.detail-close':{focus(){}}};
  const popup=createContext({...api,catalog,state:{sets:['onepiece:LEARNING_DECKS']},results:[law],currentCardId:undefined,currentCardSetId:undefined,currentCardProductId:undefined,filteredCardIds:[],filteredCardIndex:0,imageLanguages:new Map(),$:s=>nodes[s],document:{activeElement:{closest:()=>true}},esc:v=>String(v??''),icon:()=>'',numbersLabel:c=>api.cardPrintCode(c),languageName:l=>l,dateLabel:d=>d,shortDateLabel:d=>d,favoriteMarkup:()=>'',reviewDrafts:new Map()});
  new Script(app.slice(app.indexOf('function openCard('),app.indexOf('function stepCard('))).runInContext(popup);runInContext("openCard('op-ST02-009')",popup);assert.equal(runInContext('currentCardProductId',popup),'FAMILY_DECK_JP');
  nodes['.detail-info-content'].scrollTop=220;nodes['.variant-list'].scrollLeft=130;dialog.scrollTop=19;runInContext("openCard('op-ST02-009','variant','ST02')",popup);assert.equal(nodes['.detail-info-content'].scrollTop,220);assert.equal(nodes['.variant-list'].scrollLeft,130);assert.equal(dialog.scrollTop,19);assert.equal(runInContext('currentCardProductId',popup),'ST02');assert.match(dialog.innerHTML,/2022-12-02/);
  popup.state.sets=[];runInContext("openCard('pk-BASE_SET-1')",popup);assert.ok(dialog.innerHTML.indexOf('language-row')<dialog.innerHTML.indexOf('print-types-row'));assert.ok(!dialog.innerHTML.includes('print-versions'));
  runInContext("openCard('pk-cc_sm-trainer-kit-alolan-ninetales-4')",popup);assert.ok(!dialog.innerHTML.includes('print-types-row'),'Normal cards must not show a print-type label or an empty row');

  popup.state.sets=['pokemon:cc_ex-emerald'];runInContext("openCard('pk-cc_ex-emerald-102','card','cc_ex-emerald','en')",popup);assert.equal(runInContext('currentCardId',popup),'pk-cc_ex-emerald-102');
  nodes['.detail-info-content'].scrollTop=170;runInContext("openCard('pk-jp_magma-vs-aqua-two-ambitions-fire-energy','language','jp_magma-vs-aqua-two-ambitions','ja')",popup);assert.equal(runInContext('currentCardId',popup),'pk-jp_magma-vs-aqua-two-ambitions-fire-energy');assert.equal(runInContext('currentCardProductId',popup),'jp_magma-vs-aqua-two-ambitions');assert.equal(nodes['.detail-info-content'].scrollTop,170);assert.match(dialog.innerHTML,/data-language="ja"/);assert.ok(!dialog.innerHTML.includes('class="variants"'),'Translations must not become duplicate thumbnails');
  const noteRoot=path.join(root,'temp','review-notes-tests');await mkdir(noteRoot,{recursive:true});await writeFile(path.join(noteRoot,'CARD_NOTES.json'),'{"schemaVersion":1,"entries":[]}');
  const payload={cardId:law.id,setId:family.setId,productId:'FAMILY_DECK_JP',language:'ja',text:'Controlla questa stampa'};const note=await saveObservation(noteRoot,catalog,payload);await saveObservation(noteRoot,catalog,{...payload,id:note.id});await Promise.all(['a','b'].map(text=>saveObservation(noteRoot,catalog,{...payload,text})));
  const notes=JSON.parse(await readFile(path.join(noteRoot,'CARD_NOTES.json'),'utf8'));assert.equal(notes.entries.length,3);assert.equal(note.cardSnapshot.releaseDate,'2023-04-29');assert.equal(note.cardSnapshot.productId,'FAMILY_DECK_JP');assert.equal(note.cardSnapshot.setName,'Family Deck Set');

  const translatedFire=by.get('pk-jp_magma-vs-aqua-two-ambitions-fire-energy');const fireNote=await saveObservation(noteRoot,catalog,{cardId:translatedFire.id,setId:translatedFire.setId,productId:translatedFire.setId,language:'ja',text:'Verifica della stampa giapponese'});assert.equal(fireNote.cardSnapshot.code,translatedFire.code);assert.equal(fireNote.cardSnapshot.productId,translatedFire.setId);assert.equal(fireNote.cardSnapshot.imageLanguage,'ja');
  for(const change of [{language:'en'},{productId:'missing'},{setId:'missing'},{text:''}])await assert.rejects(()=>saveObservation(noteRoot,catalog,{...payload,...change}));
  const server=http.createServer((req,res)=>handleObservationRequest(req,res,noteRoot,async()=>catalog));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));try{const origin='http://127.0.0.1:'+server.address().port;const post=(from)=>fetch(origin+'/api/card-observations',{method:'POST',headers:{Origin:from,'Content-Type':'application/json'},body:JSON.stringify(payload)});assert.equal((await post('https://unrelated.example')).status,403);assert.equal((await post(origin)).status,201);}finally{await new Promise(resolve=>server.close(resolve));}
  console.log('Test funzionali superati: set unificati, dettagli delle stampe, inventari importati, tipi, ricerca, tocchi dei filtri, migrazioni preferiti, popup multilingua e note atomiche.');
}

if (process.argv.includes('--check')) await check();
else if (process.argv.includes('--test')) await test();
else {
  const portIndex = process.argv.indexOf('--port');
  const port = Number(portIndex >= 0 ? process.argv[portIndex + 1] : process.env.PORT || 5300);
  const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png' };
  const server = http.createServer(async (request, response) => {
    if (request.url?.split('?')[0]==='/api/card-observations') return handleObservationRequest(request,response,root,readCatalog);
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
