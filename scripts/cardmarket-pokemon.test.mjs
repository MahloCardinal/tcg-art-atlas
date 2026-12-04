import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createContext,Script,runInContext} from 'node:vm';
import {POKEMON_MARKETS,pokemonBindings,pokemonNameKey,auditPokemonMappings,buildPokemonGuide,auditPokemonGuide} from './cardmarket-pokemon.mjs';

const raw=(await readFile(new URL('../public/catalog.js',import.meta.url),'utf8')).trim();
const catalog=JSON.parse(raw.slice('globalThis.TCG_ART_ATLAS_CATALOG='.length,-1));
const guide=JSON.parse(await readFile(new URL('../public/cardmarket-pokemon-prices.json',import.meta.url),'utf8'));
const bindings=pokemonBindings(),byId=new Map(catalog.cards.map(card=>[card.id,card]));
const products={version:1,createdAt:'2026-12-03T14:00:00+0100',products:bindings.map(binding=>({idProduct:binding.idProduct,idCategory:51,idExpansion:binding.idExpansion,name:binding.catalogName}))};

test('Quindici espansioni inglesi e le provenienze giapponesi hanno associazioni esplicite',()=>{
  const report=auditPokemonMappings(catalog,products);assert.equal(report.products,39);assert.equal(report.mapped,4967);
  for(const [productId,count]of [['BASE_SET',102],['JUNGLE',64],['FOSSIL',62],['BASE_SET_2',130],['TEAM_ROCKET',83],['gym1',132],['gym2',132],['neo1',111],['neo2',75],['neo3',66],['neo4',113],['ecard1',165],['cc_aquapolis',186],['cc_skyridge',182],['cc_ex-ruby-sapphire',112]]){
    assert.equal(bindings.filter(b=>b.productId===productId&&b.language==='en').length,count,productId);
  }
  assert.equal(auditPokemonGuide(catalog,guide).mapped,4967);assert.equal(bindings.filter(b=>b.language==='ja').length,3252);
  for(const [id,market]of Object.entries(POKEMON_MARKETS))if(id!=='cc_ex-ruby-sapphire'&&id!=='jp_adv-expansion-pack')assert.equal(market.unlisted.length,0,id);
});

test('Set Base, shadowless, guance gialle, Machamp e ristampe mantengono i rispettivi prodotti',()=>{
  const lookup=(productId,number)=>bindings.find(row=>row.productId===productId&&row.number===number&&row.language==='en');
  assert.equal(lookup('BASE_SET','1').idProduct,660227);assert.equal(lookup('BASE_SET','1').printing,'shadowless');
  assert.equal(lookup('BASE_SET','58').idProduct,660169);assert.equal(lookup('BASE_SET','8').idProduct,273703);
  assert.equal(lookup('BASE_SET_2','1').idProduct,273924);
  for(const set of ['JUNGLE','FOSSIL'])assert.notEqual(lookup(set,'1').idProduct,lookup(set,set==='JUNGLE'?'17':'16').idProduct,'Holo e non holo hanno numeri e prodotti distinti');
  assert.equal(pokemonNameKey('Impostor Professor Oak'),pokemonNameKey('Imposter Professor Oak'));
  assert.equal(pokemonNameKey('Nidoran [M] [Horn Hazard]'),pokemonNameKey('Nidoran♂'));assert.notEqual(pokemonNameKey('Nidoran♀'),pokemonNameKey('Nidoran♂'));
  assert.equal(pokemonNameKey('Unown [A]'),pokemonNameKey('Unown A'));assert.notEqual(pokemonNameKey('Unown [A]'),pokemonNameKey('Unown [B]'));
  assert.equal(pokemonNameKey('Alph Lithograph α'),pokemonNameKey('Alph Lithograph alpha'));
});

test('Le finiture Winner e il formato jumbo non sostituiscono le carte normali',()=>{
  const lookup=id=>bindings.find(b=>b.cardId===id&&b.language==='en');
  for(const [number,normal,winner]of [[85,275733,280582],[93,275741,280579],[94,275742,280580]]){
    assert.equal(lookup('pk-cc_ex-ruby-sapphire-'+number).idProduct,normal);
    assert.equal(bindings.find(b=>b.cardId.startsWith('pk-cc_ex-ruby-sapphire-'+number+'-v-')&&b.cardId.includes('winner-stamp')&&b.language==='en').idProduct,winner);
  }
  for(const id of [547251,547256,547261,362884,362890,362896,362901,362902,362903,362904,362906,362908,901915,911406])assert.ok(!bindings.some(b=>b.idProduct===id));
  for(const number of [83,92,93,94])assert.ok(!lookup('pk-cc_ex-ruby-sapphire-'+number+'-v-no-e-reader-non-holo'));
});

test('La stessa scansione giapponese conserva il suo prodotto nelle diverse numerazioni locali',()=>{
  const base=bindings.find(b=>b.cardId==='pk-BASE_SET-1'&&b.language==='ja');assert.equal(base.idProduct,557700);assert.equal(base.idExpansion,4169);
  const shared=bindings.filter(b=>b.idProduct===584693);assert.equal(shared.length,3);assert.ok(shared.every(b=>b.language==='ja'&&b.image==='cards/pokemon/JUNGLE_JP/009_JAP.webp'));
  assert.ok(shared.some(b=>b.cardId==='pk-jp-PMCG2-no-036'));assert.ok(shared.some(b=>b.number==='17'));
  const markets=structuredClone(POKEMON_MARKETS),other=markets.BASE_SET.bindings.find(b=>b.language==='ja'&&b.idProduct!==base.idProduct);other.idProduct=base.idProduct;other.catalogName=base.catalogName;
  assert.throws(()=>auditPokemonMappings(catalog,products,markets));
  for(const id of ['BASE_SET_2','lc'])for(const card of catalog.cards.filter(c=>c.game==='pokemon'&&c.productVersions.some(p=>p.productId===id)))assert.ok(card.productVersions.filter(p=>p.productId===id).every(p=>!p.languages.includes('ja')));
});

test('Il controllo rifiuta lingua, numero, immagine, prodotto ed espansione Pokémon non verificati',()=>{
  for(const [field,value]of [['number','2'],['image','cards/pokemon/BASE/002.webp'],['language','ja'],['idProduct',273924]]){
    const markets=structuredClone(POKEMON_MARKETS);markets.BASE_SET.bindings[0][field]=value;
    assert.throws(()=>auditPokemonMappings(catalog,products,markets),undefined,field);
  }
  for(const [field,value]of [['idCategory',1621],['idExpansion',1527],['name','Blastoise']]){
    const changed=structuredClone(products);changed.products[0][field]=value;assert.throws(()=>auditPokemonMappings(catalog,changed),/non conferma/);
  }
  const markets=structuredClone(POKEMON_MARKETS);markets.BASE_SET.bindings.pop();assert.throws(()=>auditPokemonMappings(catalog,products,markets),/senza associazione/);
});

test('Il refresh Pokémon usa soltanto i valori ufficiali del prodotto e non le finiture o altre lingue',()=>{
  const id=bindings[0].idProduct,prices={version:1,createdAt:'2026-12-03T02:00:00+0100',priceGuides:[{idProduct:id,idCategory:51,trend:7,low:3,avg1:2,'trend-holo':900},{idProduct:1,idCategory:52,trend:500}]};
  const updated=buildPokemonGuide(catalog,products,prices),entry=updated.entries.find(row=>row.idProduct===id);
  assert.equal(entry.trend,7);assert.equal(entry.low,3);assert.equal(entry.avg1,2);assert.ok(updated.entries.filter(row=>row.idProduct!==id).every(row=>row.trend===null));
  assert.ok(updated.entries.some(row=>row.language==='ja'));assert.equal(entry['trend-holo'],undefined);
  assert.ok(updated.entries.filter(row=>row.language==='ja').every(row=>row.trend===null),'Un prezzo inglese non viene copiato al prodotto giapponese');
  const japanese=bindings.find(b=>b.language==='ja'),jaPrices={...prices,priceGuides:[{idProduct:japanese.idProduct,idCategory:51,trend:9}]};
  const jaUpdated=buildPokemonGuide(catalog,products,jaPrices);assert.ok(jaUpdated.entries.filter(row=>row.idProduct===japanese.idProduct).every(row=>row.language==='ja'&&row.trend===9));
  prices.priceGuides[0].trend=0;prices.priceGuides[0].low=-1;assert.equal(buildPokemonGuide(catalog,products,prices).entries.find(row=>row.idProduct===id).trend,null);
  const duplicate=structuredClone(prices);duplicate.priceGuides.push(duplicate.priceGuides[0]);assert.throws(()=>buildPokemonGuide(catalog,products,duplicate),/duplicata/);
  assert.throws(()=>buildPokemonGuide(catalog,products,{...prices,createdAt:'invalid'}),/data/);
  const tampered=structuredClone(guide);tampered.entries.find(e=>e.language==='ja').sourceName='Base Set';assert.throws(()=>auditPokemonGuide(catalog,tampered),/Listino diverso/);
});

test('Il frontend conserva prezzi separati per gioco, espansione e lingua anche con artwork condivisi',async()=>{
  const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),context=createContext({Intl,URL});new Script(source).runInContext(context);
  const quote=runInContext('cardmarketQuote',context),base=byId.get('pk-BASE_SET-1'),second=byId.get('pk-BASE_SET_2-1');
  assert.equal(quote(guide,base,'BASE_SET','en').url,'https://www.cardmarket.com/Pokemon/Products?idProduct=660227&language=1');
  assert.equal(quote(guide,second,'BASE_SET_2','en').url,'https://www.cardmarket.com/Pokemon/Products?idProduct=273924&language=1');
  assert.equal(quote(guide,base,'BASE_SET_2','en').matched,false);assert.equal(quote(guide,base,'BASE_SET','ja').url,'https://www.cardmarket.com/Pokemon/Products?idProduct=557700&language=7');
  assert.equal(quote(guide,base,'BASE_SET','ja').sourceName,'Expansion Pack');
  assert.equal(quote(guide,second,'BASE_SET_2','ja').matched,false);
  const popup=runInContext('cardPopupVersions',context)(catalog.cards,base,catalog.sets,catalog.products);
  assert.deepEqual(Array.from(popup.find(v=>v.productId==='BASE_SET').imageVersions,v=>v.language),['en','ja']);
  for(const productId of ['BASE_SET_2','lc'])assert.deepEqual(Array.from(popup.find(v=>v.productId===productId).imageVersions,v=>v.language),['en']);
  assert.equal(quote({...guide,game:'onepiece'},base,'BASE_SET','en').matched,false);
  const search=new URL(quote(null,base,'BASE_SET','ja').url);assert.equal(search.searchParams.get('searchString'),'Alakazam 1/102');
});

test('La cache scarica un solo listino per gioco, rifiuta giochi errati e permette di riprovare dopo un errore',async()=>{
  const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),calls=[];
  const context=createContext({fetch:async url=>{calls.push(url);return{ok:true,json:async()=>({game:url.includes('pokemon')?'pokemon':'onepiece',entries:[]})};}});new Script(source).runInContext(context);
  const load=runInContext('loadCardmarketPrices',context);const first=load('pokemon');assert.equal(load('pokemon'),first);await Promise.all([first,load('onepiece')]);
  assert.deepEqual(calls,['./cardmarket-pokemon-prices.json','./cardmarket-prices.json']);await assert.rejects(load('invalid'),/non supportato/);
  const retryContext=createContext({fetch:async()=>({ok:true,json:async()=>({game:'onepiece',entries:[]})})});new Script(source).runInContext(retryContext);
  const retry=runInContext('loadCardmarketPrices',retryContext);await assert.rejects(retry('pokemon'),/errato/);
  retryContext.fetch=async()=>({ok:true,json:async()=>({game:'pokemon',entries:[]})});assert.equal((await retry('pokemon')).game,'pokemon');
});
