import {loadCatalog} from './catalog.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createContext,Script,runInContext} from 'node:vm';
import {pokemonMissing,reviewHtml,groupReviewEntries} from './cardmarket-review.mjs';
import {candidateInput} from './cardmarket-pokemon-candidates.mjs';
import {comparisonInput} from './cardmarket-pokemon-images.mjs';
import {provenanceCandidates,applyProvenances} from './cardmarket-pokemon-provenances.mjs';
import {POKEMON_MARKETS,pokemonBindings,pokemonNameKey,pokemonCardNameKey,pokemonSourceEvidence,pokemonSupplementSets,referenceSets,auditPokemonMappings,buildPokemonGuide,auditPokemonGuide} from './cardmarket-pokemon.mjs';

const catalog=await loadCatalog();
const guide=JSON.parse(await readFile(new URL('../public/cardmarket-pokemon-prices.json',import.meta.url),'utf8'));
import {appSource as quoteSource} from './app-source.mjs';
const bindings=pokemonBindings(),byId=new Map(catalog.cards.map(card=>[card.id,card]));
test('Le promo DP francesi restano nel catalogo generale e hanno offerte in francese',()=>{
  const context=createContext({Intl,URL});new Script(quoteSource).runInContext(context);
  const {filterCards,defaultCatalogFilters,cardmarketQuote}=runInContext('({filterCards,defaultCatalogFilters,cardmarketQuote})',context);
  const prints=[42,54,55].map(n=>byId.get('pk-cc_dp-black-star-promos-dp'+n));
  const all={...defaultCatalogFilters('pokemon'),game:'pokemon',art:'all'};
  assert.deepEqual(filterCards(prints,all).map(c=>c.number),['DP42','DP54','DP55']);
  assert.deepEqual(filterCards(prints,{...all,imageLanguages:['en']}).map(c=>c.number),['DP42']);
  assert.equal(filterCards(prints,{...all,imageLanguages:['ja']}).length,0);
  for(const [i,c] of prints.entries()){
    const quote=cardmarketQuote(guide,c,'cc_dp-black-star-promos',c.imageLanguage);
    assert.equal(new URL(quote.url).searchParams.get('idProduct'),String([275527,689956,689957][i]));
    assert.equal(new URL(quote.url).searchParams.get('language'),i?'2':'1');
  }
});

test('Il timbro Prize Pack distingue la scansione dalla normale Energia Erba 2022',async()=>{
  const usd=JSON.parse(await readFile(new URL('./pokemon-usd-bindings.json',import.meta.url),'utf8'));
  const prize=byId.get('pk-cc_play-pokemon-prize-pack-series-two-grass-energy');
  assert.notEqual(prize.image,byId.get('pk-cc_2022-energies-grass-energy').image);
  assert.deepEqual(usd[prize.id],[492719,22880,'Normal']);
});

test('Le stampe inglesi secondarie usano il proprio numero e prodotto Cardmarket',()=>{
  const english=new Map(bindings.filter(b=>b.language==='en').map(b=>[b.cardId,b]));
  const rows=bindings.filter(b=>b.language==='en'&&POKEMON_MARKETS[b.productId].regionalEnglish?.[b.cardId]);
  assert.ok(rows.length>=1100);
  for(const row of rows){
    const view=byId.get(row.cardId).imageVersions.find(v=>v.language==='en');
    assert.equal(row.image,view.image);
    assert.equal(row.number,view.printedNumber.split('/')[0].replace(/^0+(?=\d)/,''));
  }
  assert.equal(english.get('pk-jp_to-have-seen-the-battle-rainbow-059').idProduct,311415);
  assert.equal(english.get('pk-jp_storm-emeralda-080').idProduct,922655);
  assert.equal(english.get('pk-jp_incandescent-arcana-001').number,'6');
});
const products={version:1,createdAt:'2026-12-03T14:00:00+0100',products:bindings.map(binding=>({idProduct:binding.idProduct,idCategory:51,idExpansion:binding.idExpansion,name:binding.catalogName}))};

test('Le edizioni inglesi e le provenienze giapponesi hanno associazioni esplicite',()=>{
  const report=auditPokemonMappings(catalog,products);assert.equal(report.products,538);assert.ok(report.mapped>=57576);
  assert.equal(Object.values(POKEMON_MARKETS).filter(m=>m.editions.en).length,175);
  for(const [productId,count]of [['BASE_SET',102],['JUNGLE',64],['FOSSIL',62],['BASE_SET_2',130],['TEAM_ROCKET',83],['gym1',132],['gym2',132],['neo1',111],['neo2',75],['neo3',66],['neo4',113],['ecard1',165],['cc_aquapolis',186],['cc_skyridge',182],['cc_ex-ruby-sapphire',112]]){
    assert.equal(bindings.filter(b=>b.productId===productId&&b.language==='en').length,count,productId);
  }
  assert.equal(auditPokemonGuide(catalog,guide).mapped,report.mapped);assert.ok(bindings.filter(b=>b.language==='ja').length>=33773);
  const magneton=bindings.filter(b=>b.cardId==='pk-jp_super-electric-breaker-112');
  assert.equal(magneton.find(b=>b.language==='en')?.idProduct,796935);
  assert.equal(magneton.find(b=>b.language==='ja')?.idProduct,793576);
});

test('Le ristampe giapponesi rispettano le eccezioni alla sequenza degli ID Cardmarket',()=>{
  const ja=new Map(guide.entries.filter(e=>e.language==='ja').map(e=>[e.cardId,e.idProduct]));
  for(const [print,product] of [
    ['terastal-festival-ex-190',803304],['terastal-festival-ex-191',803303],
    ['terastal-festival-ex-192',803305],['mega-dream-ex-016',861494],
    ['mega-dream-ex-249',861492],['shiny-treasure-ex-345',747699],
    ['tag-all-stars-187',544681],['tag-all-stars-188',544686],
    ['the-best-of-xy-172',561980],['vmax-climax-226',587024]
  ])assert.equal(ja.get('pk-jp_'+print),product,print);
});

test('Le otto edizioni giapponesi hanno prodotti distinti anche per omonimi e segrete',()=>{
  const editions=new Map([
    ['vstar-universe',5198],['shiny-star-v',3580],['great-detective-pikachu',3826],
    ['25th-anniversary-collection',4345],['dragon-selection',4203],['pokekyun-collection',4094],
    ['mythical-legendary-dream-shine-collection',4069],['premium-champion-pack-ex-m-break',4074]
  ].map(([set,id])=>['jp_'+set,id]));
  const prices=new Map(guide.entries.filter(e=>e.language==='ja').map(e=>[e.productId+':'+e.cardId,e]));
  const seen=new Set();
  for(const card of catalog.cards){
    if(card.imageLanguage!=='ja')continue;
    for(const {productId} of card.productVersions){
      if(!editions.has(productId))continue;
      const row=prices.get(productId+':'+card.id)??prices.get(card.regionalSourceProduct+':'+card.regionalSourceId);
      assert.equal(row?.idExpansion,editions.get(productId),card.id);
      assert.ok(!seen.has(row.idProduct),card.id);
      seen.add(row.idProduct);
    }
  }
  assert.ok(seen.size>=880);
  for(const [set,num,id] of [
    ['vstar-universe','202',687766],['vstar-universe','203',687764],['vstar-universe','204',687765],
    ['shiny-star-v','087',521340],['shiny-star-v','088',521335],
    ['mythical-legendary-dream-shine-collection','016',560390],
    ['mythical-legendary-dream-shine-collection','017',560391],
    ['25th-anniversary-collection','030',580164]
  ])assert.equal(prices.get('jp_'+set+':pk-jp_'+set+'-'+num)?.idProduct,id);
});

test('M6a distingue i tre Mew RGB anche se il listino riporta lo stesso nome',()=>{
  const rows=guide.entries.filter(e=>e.productId==='jp_30th-celebration'&&e.language==='ja');
  assert.equal(rows.length,176);
  for(const [color,id] of [['R',909512],['G',909513],['B',909514]]){
    const row=rows.find(e=>e.idProduct===id);
    assert.equal(byId.get(row?.cardId)?.printedNumber,color+'/RGB');
  }
});

test('Le promo verificate distinguono numero giapponese, timbro di Lega e STAFF',()=>{
  const exact=(id,language)=>bindings.find(b=>b.cardId===id&&b.language===language);
  for(const [id,language,product]of [
    ['pk-cc_furious-fists-13-v-crosshatch-holo-arena-cup-stamp','en',449348],
    ['pk-cc_furious-fists-13-v-crosshatch-holo-state-championships-stamp','en',449343],
    ['pk-cc_burning-shadows-41-v-reverse-holo-3rd-place-league-challenge-stamp','en',450213],
    ['pk-cc_ultra-prism-153a-v-reverse-holo-2nd-place-league-challenge-stamp','en',449878],
    ['pk-cc_ex-team-magma-vs-team-aqua-96','ja',571021],
    ['pk-cc_ex-hidden-legends-102','ja',571013],
    ['pk-cc_black-white-104','ja',875551],
    ['pk-cc_black-white-81-v-crosshatch-holo-play-pokemon-stamp','en',371575],
    ['pk-cc_black-white-105-v-crosshatch-holo-play-pokemon-stamp','en',449593],
    ['pk-cc_noble-victories-87-v-crosshatch-holo-play-pokemon-stamp','en',371589],
    ['pk-cc_lost-thunder-172-v-reverse-holo-league-cup-stamp','en',407379],
    ['pk-cc_scarlet-violet-054','ja',692946],
    ...[227,228,229,230,231,233,235].map(number=>['pk-jp_tag-all-stars-no-'+number,'ja',574326+number-227])
  ])assert.equal(exact(id,language)?.idProduct,product,id);
  assert.equal(exact('pk-cc_noble-victories-11-v-crosshatch-holo-staff-regional-championships-stamp','en'),undefined);
  assert.equal(exact('pk-cc_lost-thunder-172-v-reverse-holo-staff-league-cup-stamp','en'),undefined);
});

test('Celebratory Fanfare e le varianti di Start Deck 100 conservano le singole stampe giapponesi',()=>{
  const promo=bindings.filter(b=>b.language==='ja'&&b.catalogName==='Celebratory Fanfare'&&[3214,5212].includes(b.idExpansion));
  assert.deepEqual(Object.fromEntries(promo.map(b=>[byId.get(b.cardId).printedNumber,b.idProduct])),{
    '254/S-P':573615,'306/S-P':669627,'110/SV-P':724964,'174/SV-P':781842
  });
  assert.ok(promo.every(b=>byId.get(b.cardId).name===b.catalogName));
  const deck=bindings.filter(b=>b.productId==='cc_brilliant-stars'&&b.language==='ja'&&b.idExpansion===4388);
  assert.equal(deck.length,43);
  assert.equal(deck.find(b=>b.marketNumber==='174').idProduct,587884);
  assert.equal(deck.find(b=>b.marketNumber==='416').idProduct,588126);
  assert.ok(deck.every(b=>b.image.endsWith('/'+b.marketNumber+'_JAP.webp')));
});

test('La ricerca di riserva Pokémon usa il numeratore, senza denominatore',()=>{
  const context=createContext({Intl,URL});new Script(quoteSource).runInContext(context);
  const quote=runInContext('cardmarketQuote',context)({entries:[]},{game:'pokemon',id:'heracross',name:'Heracross',number:'11',printedNumber:'11/90'},'und','en');
  assert.equal(new URL(quote.url).searchParams.get('searchString'),'Heracross 11');
  const rows=pokemonMissing({cards:[{id:'heracross',name:'Heracross',number:'11',printedNumber:'11/90',image:'card.webp',imageLanguage:'en'}]},{entries:[]},{demo:{unlisted:[{cardId:'heracross',language:'en',reason:'Da verificare'}]}});
  assert.equal(new URL(rows[0].search).searchParams.get('searchString'),'Heracross 11');
});


test('Promo, prodotti speciali e mazzi conservano formato, numerazione e finiture verificati',()=>{
  const ids=['cc_stellar-crown','cc_surging-sparks','cc_prismatic-evolutions','cc_journey-together','cc_destined-rivals','cc_black-bolt','cc_white-flare','cc_mega-evolution-base-set','cc_phantasmal-flames','cc_ascended-heroes','cc_perfect-order','cc_chaos-rising','cc_pitch-black','cc_30th-celebration','cc_delta-reign','cc_wizards-black-star-promos','cc_southern-islands','lc','cc_best-of-game','cc_nintendo-black-star-promos','cc_poke-card-creator-pack','cc_dp-black-star-promos','cc_dp-trainer-kit-lucario','cc_dp-trainer-kit-manaphy','cc_pokemon-rumble','cc_hgss-black-star-promos','cc_hs-trainer-kit-gyarados','cc_hs-trainer-kit-raichu','cc_bw-black-star-promos','cc_bw-trainer-kit-excadrill','cc_bw-trainer-kit-zoroark',...Array.from({length:9},(_,i)=>'cc_pop-series-'+(i+1))];
  assert.equal(ids.length,40);
  for(const id of ids){const rows=bindings.filter(b=>b.productId===id&&b.language==='en');assert.ok(rows.length,id);assert.ok(rows.every(b=>b.imageVerification?.source.includes('/'+b.idProduct+'/')));}
  const en=id=>bindings.find(b=>b.cardId===id&&b.language==='en');
  for(const [number,id]of [['s1',362871],['s2',362872],['s3',362873],['s4',362874]])assert.equal(en('pk-lc-'+number).idProduct,id,'Box Topper Oversized '+number);
  assert.equal(en('pk-cc_bw-black-star-promos-bw32').idProduct,279936);
  assert.equal(en('pk-cc_dp-trainer-kit-lucario-1').idProduct,278009);
  assert.equal(en('pk-cc_bw-trainer-kit-excadrill-1').idProduct,280123);assert.equal(en('pk-cc_bw-trainer-kit-excadrill-1').marketNumber,'1E');
  assert.equal(en('pk-cc_bw-trainer-kit-excadrill-17').idProduct,280096);assert.equal(en('pk-cc_bw-trainer-kit-excadrill-17').marketNumber,'17E');
  const energy=en('pk-cc_30th-celebration-009-basic-grass-energy');assert.equal(energy.idProduct,909307);assert.equal(energy.idExpansion,6324);assert.equal(energy.sourceName,'Mega Evolution Energies');
  assert.equal(en('pk-cc_delta-reign-094').idProduct,918923);assert.equal(en('pk-cc_delta-reign-095').idProduct,918924,'Le due metà non condividono il prodotto CM');
  for(const field of ['localNumber','reason']){const markets=structuredClone(POKEMON_MARKETS),row=markets['cc_delta-reign'].bindings.find(b=>b.cardId==='pk-cc_delta-reign-094');row.nameAlias[field]='';assert.throws(()=>auditPokemonMappings(catalog,products,markets));}
  for(const [a,b]of [['Growing Grass Energy','Growing [G] Energy'],['Rocky Fighting Energy','Rocky [F] Energy'],['Voltaic Lightning Energy','Voltaic [L] Energy']])assert.equal(pokemonNameKey(a),pokemonNameKey(b));
  assert.notEqual(pokemonNameKey('Growing Grass Energy'),pokemonNameKey('Basic Grass Energy'));
  for(const [image,id]of [['MEGA_BRAVE_JP/092_JAP.webp',840387],['MEGA_SYMPHONIA_JP/092_JAP.webp',840651],['FUECOCO_AMPHAROS_EX_STARTER_SET_EX_JP/004_JAP.webp',692922]]){
    const rows=bindings.filter(b=>b.language==='ja'&&b.image==='cards/pokemon/'+image);assert.ok(rows.length);assert.ok(rows.every(b=>b.idProduct===id),'Non scegliere una Special Illustration o una holo dal solo punteggio visivo');
  }
});

test('Le nuove raccolte promo e giapponesi distinguono jumbo, energie ripetute e artwork alternativi',()=>{
  const lookup=(id,language='en')=>bindings.find(b=>b.cardId===id&&b.language===language);
  for(const [id,product]of [
    ['pk-cc_swsh-black-star-promos-swsh005',427101],
    ['pk-cc_sm-black-star-promos-sm195',368856],
    ['pk-cc_sm-black-star-promos-sm196',370782],
    ['pk-cc_generations-82',288419],
    ['pk-cc_mega-evolution-basic-energy-003',851010],
    ['pk-cc_pokemon-tcg-classic-charizard-034',745726],
    ['pk-cc_ex-trainer-kit-2-minun-12',277196],
    ['pk-cc_ex-trainer-kit-2-plusle-11',277185],
    ['pk-cc_xy-trainer-kit-noivern-12',281615],
    ['pk-cc_xy-trainer-kit-sylveon-10',281611]
  ])assert.equal(lookup(id)?.idProduct,product,id);
  assert.equal(lookup('pk-cc_xy-trainer-kit-sylveon-10').marketNumber,'10S');
  assert.equal(lookup('pk-cc_ex-trainer-kit-2-minun-12').marketNumber,'M12');
  assert.equal(lookup('pk-cc_ex-trainer-kit-2-plusle-11').marketNumber,'P11');
  const pichu=['009','010','011'].map(number=>lookup('pk-jp_movie-commemoration-random-pack-'+number,'ja'));
  assert.deepEqual(pichu.map(b=>b.idProduct),[566347,566348,566349]);
  assert.ok(pichu.every(b=>b.idExpansion===4276&&b.nameAlias?.marketName===b.catalogName&&b.imageVerification));
  assert.equal(lookup('pk-jp_shining-legends-075','ja').idProduct,560233);
  assert.equal(lookup('pk-jp_shining-legends-080','ja').idProduct,560238);
  assert.equal(lookup('pk-jp_dragon-storm-063','ja').idProduct,559397);
  const vending=POKEMON_MARKETS['jp_vending-sheet-1'];
  assert.equal(vending.bindings.find(b=>b.cardId==='pk-jp_vending-sheet-1-no-004').idProduct,548556,'Il simbolo di rarità distingue la Vending originale dalla copia Fixed');
});

test('Paradox Rift–Shrouded Fable distingue timbri, jumbo, full art, dorate e reverse giapponesi',()=>{
  const lookup=(product,number,language='en')=>bindings.find(b=>b.productId===product&&b.number===number&&b.language===language&&!b.cardId.includes('-v-'));
  for(const [product,count]of [['cc_paradox-rift',266],['cc_paldean-fates',214],['cc_temporal-forces',218],['cc_twilight-masquerade',226],['cc_shrouded-fable',4]]){
    const market=POKEMON_MARKETS[product],main=market.bindings.filter(b=>b.language==='en'&&!b.cardId.includes('-v-'));
    assert.equal(main.length,count,product);assert.ok(main.every(b=>b.imageVerification?.source.includes('/'+b.idProduct+'/')));
  }
  assert.equal(lookup('cc_twilight-masquerade','68').idProduct,769242,'Luxray normale non usa la scheda Oversized 901089');
  assert.equal(lookup('cc_twilight-masquerade','24').idProduct,769198,'Il normale non usa la ristampa GameStop');
  assert.equal(lookup('cc_paradox-rift','144').idProduct,740682,'Porygon-Z normale non usa il Cosmos Holo dei blister');
  const exact=id=>bindings.find(b=>b.cardId===id&&b.language==='en');
  assert.equal(exact('pk-cc_paradox-rift-028-v-reverse-holo-ebgames-stamp').idProduct,782654);
  assert.equal(exact('pk-cc_paradox-rift-028-v-reverse-holo-gamestop-stamp').idProduct,743159);
  assert.equal(exact('pk-cc_temporal-forces-051-v-cosmos-holo-pokemon-day-2026-stamp').idProduct,870424);
  assert.equal(exact('pk-cc_temporal-forces-123-v-jumbo-temporal-forces-stamp').idProduct,764114,'Il formato jumbo viene associato solo alla variante jumbo');
  assert.ok(!exact('pk-cc_paradox-rift-163-v-non-holo-great-ball-league-stamp'),'Nessun prezzo normale per il timbro non verificato');
  const jp=bindings.filter(b=>b.language==='ja');
  const full=jp.find(b=>b.image==='cards/pokemon/WILD_FORCE_JP/086_JAP.webp'),gold=jp.find(b=>b.image==='cards/pokemon/WILD_FORCE_JP/099_JAP.webp');
  assert.equal(full.idProduct,752867);assert.equal(gold.idProduct,752880);assert.notEqual(full.idProduct,gold.idProduct);
  const xatu=jp.find(b=>b.image==='cards/pokemon/MEWTWO_EX_STARTER_SET_TERASTAL_JP/005_JAP.webp');
  assert.equal(xatu.idProduct,734223);assert.notEqual(xatu.idProduct,734224,'La texture fotografica non deve scegliere la reverse');
  assert.equal(lookup('cc_paradox-rift','72','ja').idProduct,xatu.idProduct);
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

test('Le trenta espansioni successive coprono tutte le carte principali senza riusare i candidati errati',()=>{
  const markets=Object.entries(POKEMON_MARKETS).filter(([id,market])=>market.imageSet&&[].concat(market.editions.en||[]).some(edition=>edition>=1540&&edition<=1569));
  assert.equal(markets.length,30);
  const lookup=(product,number)=>bindings.find(b=>b.productId===product&&b.language==='en'&&b.number===number&&!b.cardId.includes('-v-'));
  for(const [product,market]of markets){
    for(const card of catalog.cards.filter(c=>c.game==='pokemon'&&!c.id.includes('-v-')&&c.productVersions.some(p=>p.productId===product&&p.languages.includes('en')))){
      assert.ok(market.bindings.some(b=>b.cardId===card.id&&b.language==='en'),card.id);
    }
    assert.ok(market.bindings.filter(b=>b.language==='en').every(b=>b.imageVerification?.source.includes('/'+b.idProduct+'/')));
  }
  assert.equal(lookup('cc_ex-sandstorm','1').idProduct,275778);
  assert.equal(lookup('cc_ex-dragon','15').idProduct,275892);
  assert.equal(lookup('cc_ex-dragon','19').idProduct,275896);
  assert.equal(lookup('cc_ex-team-magma-vs-team-aqua','24').idProduct,276001);
  assert.equal(lookup('cc_rising-rivals','1').idProduct,278575);
  assert.ok(!bindings.some(b=>b.idProduct===362910),'Multi Energy Oversized non sostituisce la carta Winner standard');
  assert.ok(POKEMON_MARKETS['cc_ex-sandstorm'].unlisted.some(b=>b.cardId.includes('winner-stamp')));
  const unown=bindings.filter(b=>b.productId==='cc_ex-unseen-forces'&&b.language==='en'&&/^[a-z]$/i.test(b.number));
  assert.equal(unown.length,26);assert.equal(new Set(unown.map(b=>b.idProduct)).size,26);
  for(const b of unown)assert.equal(pokemonCardNameKey(byId.get(b.cardId)),pokemonNameKey(b.catalogName));
});

test('Nomi, forme Unown e provenienze giapponesi conservano le differenze della carta',()=>{
  for(const [local,market]of [['Charizard ☆ δ','Charizard Gold Star δ Delta Species'],['Alakazam E4','Alakazam [4] Lv.56'],['Prof. Oak’s Research','Professor Oak’s Research'],['δ Rainbow Energy','Rainbow Energy δ Delta Species']])assert.equal(pokemonNameKey(local),pokemonNameKey(market));
  assert.notEqual(pokemonNameKey('Charizard'),pokemonNameKey('Charizard ☆'));
  assert.notEqual(pokemonNameKey('Unown [!]'),pokemonNameKey('Unown [?]'));
  assert.equal(pokemonCardNameKey({name:'Unown',printedNumber:'a/28'}),pokemonNameKey('Unown [A]'));
  const sandstorm=bindings.filter(b=>b.productId==='cc_ex-sandstorm'),en=sandstorm.find(b=>b.number==='1'&&b.language==='en'),ja=sandstorm.find(b=>b.number==='1'&&b.language==='ja');
  assert.equal(ja.idExpansion,5873);assert.notEqual(ja.idProduct,en.idProduct);
  assert.ok(bindings.some(b=>b.productId==='jp_miracle-of-the-desert'&&b.idProduct===ja.idProduct));
  for(const b of bindings.filter(b=>b.language==='ja'&&b.imageVerification?.artDistance!=null))assert.ok(!/NO_RARITY/.test(b.image));
  const markets=structuredClone(POKEMON_MARKETS);markets['cc_ex-sandstorm'].bindings[0].imageVerification.source='https://example.com/wrong.jpg';
  assert.throws(()=>auditPokemonMappings(catalog,products,markets),/Riscontro immagine/);
});

test('La preparazione diagnostica sceglie i nuovi set richiesti e distingue le forme nelle scansioni',()=>{
  const index=[{id:'ex2',name:'Sandstorm'},{id:'ex3',name:'Dragon'}];
  assert.equal(referenceSets(catalog,index,['cc_ex-sandstorm'])[0].reference.id,'ex2');
  assert.throws(()=>referenceSets(catalog,index,['non-esiste']),/sconosciuto/);
  assert.throws(()=>referenceSets(catalog,[...index,index[0]],['cc_ex-sandstorm']),/ambiguo/);
  const card={id:'unown-a',game:'pokemon',name:'Unown',printedNumber:'A/28',image:'cards/a.webp',imageLanguage:'en',productVersions:[{productId:'uf',languages:['en']}]};
  const input=comparisonInput({cards:[card]},[{productId:'uf',idExpansion:1}],[{productId:'uf',idExpansion:1,idProduct:7,name:'Unown [A]'}]);
  assert.equal(input.cards.length,1);assert.equal(input.cards[0].nameKey,input.references[0].nameKey);
  assert.ok(!('selected' in input.cards[0]),'I riferimenti non diventano associazioni durante la preparazione');
});

test('Call of Legends–Forbidden Light aggiunge trenta set e distingue finiture e ristampe',()=>{
  const recent=Object.entries(POKEMON_MARKETS).filter(([id,m])=>m.editions.en&&catalog.products.find(p=>p.id===id).setId===id&&catalog.products.find(p=>p.id===id).releaseDate>='2011-01-01'&&catalog.products.find(p=>p.id===id).releaseDate<'2018-06-01');
  assert.equal(recent.length,30);
  const lookup=(product,number)=>bindings.find(b=>b.productId===product&&b.language==='en'&&b.number===number&&!b.cardId.includes('-v-'));
  assert.ok(lookup('cc_call-of-legends','1'));assert.ok(lookup('cc_forbidden-light','146'));
  assert.equal(lookup('cc_furious-fists','5').idProduct,281669);
  assert.equal(lookup('cc_furious-fists','112').idProduct,281776);
  assert.equal(lookup('cc_evolutions','53').idProduct,293407);
  assert.equal(bindings.find(b=>b.cardId==='pk-cc_xy-base-set-17-vivillon-high-plains-orange'&&b.language==='en').idProduct,700737);
  for(const [id,m]of recent){
    for(const c of catalog.cards.filter(c=>c.game==='pokemon'&&!c.id.includes('-v-')&&c.productVersions.some(p=>p.productId===id&&p.languages.includes('en')))){
      assert.ok(m.bindings.some(b=>b.cardId===c.id&&b.language==='en')||id==='cc_sun-moon'&&!String(c.printedNumber||c.number||'').split('/')[0]&&m.unlisted.some(b=>b.cardId===c.id&&b.language==='en'),c.id);
    }
  }
  for(const id of [295212,295269,312219,363652,407019])assert.ok(!bindings.some(b=>b.idProduct===id),'Non usare ristampe WCD o Oversized: '+id);
  for(const [local,market]of [['Unit Energy GRW','Unit Energy [GRW]'],['Unit Energy LPM','Unit Energy [LPM]'],['Blend Energy GRPD','Blend Energy GFPD'],['Battle Compressor','Battle Compressor Team Flare Gear'],['Head Ringer','Head Ringer Team Flare Hyper Gear']])assert.equal(pokemonNameKey(local),pokemonNameKey(market));
  assert.notEqual(pokemonNameKey('Unit Energy [GRW]'),pokemonNameKey('Unit Energy [LPM]'));
});

test('Le nuove scansioni giapponesi conservano Gold Rare, parole delle Mega EX e forme Vivillon',()=>{
  const lookup=id=>bindings.find(b=>b.cardId===id&&b.language==='ja');
  assert.equal(lookup('pk-jp_ex-battle-boost-095').idProduct,567489);
  assert.equal(lookup('pk-jp_wild-blaze-090-v-unlimited-holo').idProduct,564393);
  assert.equal(lookup('pk-jp_collection-x-008-vivillon-v1').idProduct,700771);
  assert.equal(lookup('pk-jp_collection-x-008-vivillon-v2').idProduct,564498);
  assert.equal(lookup('pk-jp_black-collection-055').idProduct,570045);
  assert.ok(!lookup('pk-jp_white-collection-055-v-unlimited-holo-15th-anniversary-stamp'));
  assert.ok(!lookup('pk-jp_darkness-that-consumes-light-064'));
  assert.ok(POKEMON_MARKETS['jp_darkness-that-consumes-light'].unlisted.some(b=>b.cardId==='pk-jp_darkness-that-consumes-light-064'&&b.reason.includes('Psico')));
});

test('Celestial Storm–151 copre altri trenta set, sottoserie e numerazioni corrette',()=>{
  const lastDate=catalog.products.find(p=>p.id==='cc_scarlet-violet-151').releaseDate;
  const sets=Object.entries(POKEMON_MARKETS).filter(([id,m])=>m.editions.en&&!/^(PROMOS|ENERGIES|COLLABORATIONS)_/.test(catalog.products.find(p=>p.id===id).setId)&&catalog.products.find(p=>p.id===id).releaseDate>='2018-08-01'&&catalog.products.find(p=>p.id===id).releaseDate<=lastDate);
  assert.equal(sets.length,30);
  for(const[id,m]of sets)for(const card of catalog.cards.filter(c=>c.game==='pokemon'&&!c.id.includes('-v-')&&c.productVersions.some(p=>p.productId===id&&p.languages.includes('en')))){
    const region=card.regionalSourceId&&bindings.find(b=>b.cardId===card.regionalSourceId&&b.productId===card.regionalSourceProduct&&b.image===card.image&&b.language==='en');
    assert.ok(region||m.bindings.some(b=>b.cardId===card.id&&b.language==='en')||(card.checklistId||card.regionalSourceId||card.name.includes('Unnumbered'))&&m.unlisted.some(b=>b.cardId===card.id&&b.language==='en'),card.id);
  }
  const lookup=id=>bindings.find(b=>b.cardId===id&&b.language==='en');
  assert.equal(lookup('pk-cc_celestial-storm-177a').idProduct,450883);
  assert.equal(lookup('pk-cc_celestial-storm-63').idProduct,361309);
  assert.equal(lookup('pk-cc_lost-thunder-5').idProduct,365573);assert.equal(lookup('pk-cc_lost-thunder-6').idProduct,365574);
  assert.equal(lookup('pk-cc_unbroken-bonds-81').idProduct,372373);
  assert.equal(lookup('pk-cc_sword-shield-178').idProduct,436984);
  assert.ok(bindings.some(b=>b.language==='en'&&b.productId==='cc_hidden-fates'&&/^SV/i.test(b.number)));
  assert.ok(bindings.some(b=>b.language==='en'&&b.productId==='cc_brilliant-stars'&&/^TG/i.test(b.number)));
  assert.ok(!bindings.some(b=>b.idProduct===465979),'Rayquaza Oversized non sostituisce la carta standard');
  for(const[a,b]of [['Fairy Charm Grass','Fairy Charm [G]'],['Horror Psychic Energy','Horror [P] Energy'],['Nidoran ♀','Nidoran &female;'],["Professor's Research","Professor's Research - Professor Magnolia"]])assert.equal(pokemonNameKey(a),pokemonNameKey(b));
  assert.notEqual(pokemonNameKey('Fairy Charm Grass'),pokemonNameKey('Fairy Charm Dragon'));
  assert.deepEqual(pokemonSupplementSets([{id:'main',name:'Hidden Fates'},{id:'sv',name:'Hidden Fates Shiny Vault'},{id:'other',name:'Shining Fates'}],'Hidden Fates').map(s=>s.id),['sv']);
});

test('Il report accorpa la stessa scansione mantenendo tutti gli ID e i link dei candidati',()=>{
  const rows=[{game:'pokemon',cardId:'a',productId:'en_set',language:'ja',name:'Carta',image:'cards/same.webp',status:'unverified',reason:'Più schede',candidateProductIds:[2,1]},
    {game:'pokemon',cardId:'b',productId:'ja_set',language:'ja',name:'Carta',image:'cards/same.webp',status:'unverified',reason:'Più schede',candidateProductIds:[1,2]},
    {game:'pokemon',cardId:'c',productId:'ja_set',language:'ja',name:'Carta',image:'cards/same.webp',status:'no_price',reason:'Senza prezzo',idProduct:2}];
  const groups=groupReviewEntries(rows);assert.equal(groups.length,1);assert.equal(groups[0].references.length,2);
  const html=reviewHtml({products:[]},rows);assert.equal((html.match(/<article /g)||[]).length,1);assert.match(html,/a · en_set · ja/);assert.match(html,/b · ja_set · ja/);assert.match(html,/idProduct=1&amp;language=7/);
});

test('La preparazione dei casi aperti usa solo i candidati registrati e la lingua richiesta',()=>{
  const card={id:'a',name:'Carta',image:'cards/pokemon/DECK_JP/001.webp',imageLanguage:'ja'},table={markets:{deck:{unlisted:[{cardId:'a',language:'ja',candidateProductIds:[7]}]}},japaneseProvenances:{DECK_JP:{imageSet:'DECK'}}};
  const official={products:[{idProduct:7,idCategory:51,idExpansion:100,name:'Carta'},{idProduct:8,idCategory:51,idExpansion:100,name:'Carta'}]};
  const input=candidateInput({cards:[card]},table,official,{}, {language:'ja',folders:['DECK_JP']});assert.equal(input.cards.length,1);assert.deepEqual(input.references.map(r=>r.idProduct),[7]);assert.match(input.references[0].image,/\/DECK\/7\/7\.jpg$/);
  assert.equal(candidateInput({cards:[card]},table,official,{}, {language:'en'}).cards.length,0);
});

test('Il documento locale distingue prodotti senza prezzo e associazioni ancora da confermare',()=>{
  const base=byId.get('pk-BASE_SET-1'),markets={BASE_SET:{unlisted:[{cardId:base.id,language:'ja',reason:'Da controllare'}]}};
  const entries=pokemonMissing(catalog,{entries:[{cardId:base.id,productId:'BASE_SET',language:'en',idProduct:660227,trend:null}]},markets);
  assert.equal(entries.length,2);assert.equal(entries[0].status,'unlisted');assert.equal(entries[1].status,'no_price');
  const search=new URL(entries[0].search);assert.equal(search.searchParams.get('language'),'7');assert.equal(search.searchParams.get('searchString'),base.name);
  const html=reviewHtml(catalog,[...entries,{...entries[1],game:'onepiece',idProduct:123456}]);
  assert.match(html,/Ricerca CardMarket/);
  assert.match(html,/1 casi tra immagini e prezzi · 1 riferimenti di prezzo da risolvere/);
  assert.doesNotMatch(html,/senza quotazione|data-status=.quote/i);
  assert.doesNotMatch(html,/no_price|idProduct=660227|idProduct=123456/);
  assert.match(reviewHtml(catalog,[{...entries[0],name:'<script>test</script>'}]),/&lt;script&gt;test&lt;\/script&gt;/);
  assert.ok(!html.includes('fetch('),'Il documento si apre offline senza scaricare dati del progetto');
});

test('Gift Box, starter e Deck Kit usano le rispettive schede CardMarket giapponesi',()=>{
  const lookup=(id,language='ja')=>bindings.find(b=>b.cardId===id&&b.language===language);
  const shiftry=lookup('pk-cc_ex-sandstorm-22');
  assert.equal(shiftry.idProduct,784103);assert.equal(shiftry.idExpansion,5865);assert.equal(shiftry.sourceName,'Gift Box Latios ex');
  assert.notEqual(shiftry.idProduct,lookup('pk-cc_ex-sandstorm-22','en').idProduct);
  assert.equal(lookup('pk-jp_gift-box-latias-011').idProduct,784129);
  for(const [folder,file,id]of [['SALAMENCE_CONSTRUCTED_STARTER_DECK_JP','008',784290],['SALAMENCE_CONSTRUCTED_STARTER_DECK_JP','009',784291],['AQUA_DECK_KIT_JP','011',784147],['MAGMA_DECK_KIT_JP','017',784186],['SILVER_DECK_KIT_JP','013',783270],['BLACK_DECK_KIT_JP','011',783248]]){
    const b=bindings.find(b=>b.language==='ja'&&b.image===`cards/pokemon/${folder}/${file}_JAP.webp`);
    assert.equal(b.idProduct,id);assert.equal(b.marketNumber,file);assert.equal(b.sourceVerification.matchedBy,'curated-product');
    assert.ok(b.imageVerification.source.endsWith(`/${id}/${id}.jpg`));
  }
  assert.ok(bindings.some(b=>b.idExpansion===4252&&b.sourceName==='Ultra Sun & Ultra Moon Deck Build Boxes'));
  assert.ok(pokemonSourceEvidence('https://www.cardmarket.com/en/Pokemon/Products/Singles?idExpansion=5865',5865));
  assert.ok(!pokemonSourceEvidence('https://www.cardmarket.com/en/Pokemon/Products/Singles?idExpansion=5866',5865));
  const changed=structuredClone(POKEMON_MARKETS),b=changed['cc_ex-sandstorm'].bindings.find(b=>b.idProduct===784103);
  b.sourceVerification.source='https://www.cardmarket.com/en/Pokemon/Products/Singles?idExpansion=5866';
  assert.throws(()=>auditPokemonMappings(catalog,products,changed),/Riscontro provenienza/);
});

test('L’associazione per provenienza distingue nomi univoci, metacarte, doppioni e stampe speciali',()=>{
  const source='https://www.cardmarket.com/en/Pokemon/Products/Singles?idExpansion=100';
  const make=(id,name,image=id)=>({id,game:'pokemon',name,printedNumber:'1',productVersions:[{productId:'en_set',languages:['en','ja']}],imageVersions:[{image:'cards/en/'+id+'.webp',language:'en'},{image:'cards/pokemon/DECK_JP/'+image+'.webp',language:'ja'}]});
  const c={products:[],cards:[make('unique','Unique'),make('meta','Choice'),make('duplicate','Twin'),make('special','Unique','001_STAMP'),make('missing','Absent'),make('alias','Translated Name','unique')]};
  const t={markets:{en_set:{editions:{en:200},bindings:[{cardId:'meta',language:'en',idProduct:9}]}},japaneseProvenances:{DECK_JP:{checkedAt:'2026-12-04',editions:[{idExpansion:100,name:'Deck',source}]}}};
  const p={products:[{idProduct:1,idCategory:51,idExpansion:100,idMetacard:1,name:'Unique'},{idProduct:2,idCategory:51,idExpansion:300,name:'Unique'},
    {idProduct:3,idCategory:51,idExpansion:100,idMetacard:3,name:'Choice'},{idProduct:4,idCategory:51,idExpansion:100,idMetacard:4,name:'Choice'},
    {idProduct:5,idCategory:51,idExpansion:100,idMetacard:5,name:'Twin'},{idProduct:6,idCategory:51,idExpansion:100,idMetacard:5,name:'Twin'},
    {idProduct:9,idCategory:51,idExpansion:200,idMetacard:4,name:'Choice'}]};
  const rows=provenanceCandidates(c,p,t),byId=new Map(rows.map(r=>[r.cardId,r]));
  assert.equal(byId.get('unique').idProduct,1);assert.equal(byId.get('meta').idProduct,4);assert.equal(byId.get('meta').matchedBy,'source-and-metacard');
  assert.equal(byId.get('duplicate').idProduct,undefined);assert.deepEqual(byId.get('duplicate').candidates,[5,6]);
  assert.equal(byId.get('special').idProduct,undefined);assert.equal(byId.get('missing').candidates.length,0);
  assert.equal(byId.get('alias').idProduct,1);assert.equal(byId.get('alias').matchedBy,'same-source-and-image');
  const applied=applyProvenances(c,p,t);assert.equal(applied.resolved,3);assert.equal(applied.pending,3);
  assert.equal(applied.table.markets.en_set.unlisted.filter(r=>r.language==='en').length,5);
  assert.equal(applied.table.markets.en_set.unlisted.filter(r=>r.language==='ja').length,3);
  assert.equal(applyProvenances(c,p,applied.table).resolved,0);assert.deepEqual(applyProvenances(c,p,applied.table).table,applied.table);
  const bad=structuredClone(t);bad.japaneseProvenances.DECK_JP.editions[0].source=source+'0';
  assert.throws(()=>provenanceCandidates(c,p,bad),/Provenienza curata/);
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
  const context=createContext({Intl,URL});new Script(quoteSource).runInContext(context);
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
  const search=new URL(quote(null,base,'BASE_SET','ja').url);assert.equal(search.searchParams.get('searchString'),'Alakazam 1');
});

test('La cache scarica un solo listino per gioco, rifiuta giochi errati e permette di riprovare dopo un errore',async()=>{
  const source=quoteSource,calls=[];
  const context=createContext({fetch:async url=>{calls.push(url);return{ok:true,json:async()=>({game:url.includes('pokemon')?'pokemon':'onepiece',entries:[]})};}});new Script(source).runInContext(context);
  const load=runInContext('loadCardmarketPrices',context);const first=load('pokemon');assert.equal(load('pokemon'),first);await Promise.all([first,load('onepiece')]);
  assert.deepEqual(calls,['./cardmarket-pokemon-prices.json','./cardmarket-prices.json']);await assert.rejects(load('invalid'),/non supportato/);
  const retryContext=createContext({fetch:async()=>({ok:true,json:async()=>({game:'onepiece',entries:[]})})});new Script(source).runInContext(retryContext);
  const retry=runInContext('loadCardmarketPrices',retryContext);await assert.rejects(retry('pokemon'),/errato/);
  retryContext.fetch=async()=>({ok:true,json:async()=>({game:'pokemon',entries:[]})});assert.equal((await retry('pokemon')).game,'pokemon');
});


test('Vending, numeri Intro Pack e full art giapponesi conservano la stampa verificata',()=>{
  const lookup=(id,language='ja')=>bindings.find(b=>b.cardId===id&&b.language===language);
  assert.equal(lookup('pk-jp_vending-sheet-1-no-004').idProduct,548556);
  assert.equal(lookup('pk-jp_vending-sheet-1-no-004').imageVerification.marketRarity,'Uncommon');
  assert.ok(!bindings.some(b=>[925712,925767].includes(b.idProduct)),'Le copie Fixed senza simbolo non sostituiscono le Vending con rarità');
  assert.equal(lookup('pk-jp_vending-sheet-3-no-064-kadabra-v2').idProduct,549021);
  for(const [number,id]of [[1,654284],[11,832354],[14,832355],[16,832357],[26,832363]]){
    const b=lookup('pk-jp_intro-pack-neo-chikorita-'+number);assert.equal(b.idProduct,id);assert.equal(b.marketNumber,String(number));
  }
  assert.equal(lookup('pk-jp_night-unison-065').idProduct,558252);
  assert.equal(lookup('pk-cc_unbroken-bonds-219').idProduct,558252);
  assert.equal(lookup('pk-cc_sv-black-star-promos-019','en').idProduct,715467);
  assert.equal(lookup('pk-cc_sv-black-star-promos-019','en').imageVerification.marketRarity,'Promo');
  const metal=lookup('pk-cc_sun-moon-171','en');
  assert.equal(metal.number,'');
  assert.equal(metal.idExpansion,6697);
  assert.equal(metal.idProduct,295674,'Metal Energy usa la stampa base senza numero del 2017');
  assert.equal(lookup('pk-cc_team-up-grass-energy-2019-unnumbered','en').idProduct,370180);
  assert.equal(lookup('pk-cc_brilliant-stars-grass-energy-2022-unnumbered','en').idProduct,609088);
  assert.equal(lookup('pk-cc_plasma-storm-95').idProduct,568020);
  assert.equal(lookup('pk-cc_plasma-storm-95').idExpansion,4190);
});

test('Le checklist inglesi recuperate hanno numeri distinti e prodotti TCGplayer dedicati',async()=>{
  const usd=JSON.parse(await readFile(new URL('./pokemon-usd-bindings.json',import.meta.url),'utf8'));
  for(const [product,count] of Object.entries({'cc_pokemon-go':88,'cc_shining-legends':81,'cc_scarlet-violet-151':207,'cc_paldean-fates':245,'cc_shrouded-fable':99,'cc_prismatic-evolutions':180,'cc_black-bolt':172,'cc_white-flare':173})){
    const prints=catalog.cards.filter(c=>c.game==='pokemon'&&c.imageLanguage==='en'&&c.productVersions[0].productId===product&&!c.id.includes('-v-'));
    assert.equal(new Set(prints.map(c=>c.number)).size,count,product);
    const products=prints.map(c=>usd[c.id]?.[0]);
    assert.ok(products.every(Number.isInteger),product);
    assert.equal(new Set(products).size,count,product);
  }
  assert.equal(usd['pk-cc_shining-legends-77a'][0],198529);
  assert.equal(usd['pk-cc_pokemon-go-002'][0],274434);
});
