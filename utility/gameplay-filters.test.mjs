import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {parseHTML} from 'linkedom';
import {appSource} from './app-source.mjs';
import '../public/onepiece-game.js';

const core=readFileSync(new URL('../public/catalog-core.js',import.meta.url),'utf8');
test('Filtri di gioco inclusivi, doppio attributo, zero, Leader e blocco della stampa',()=>{
 assert.equal(ATLAS_GAME.rules['OP04-016'].cost,'0');
 const game={rules:{
  a:{type:'CHARACTER',cost:'0',power:'5 000',attribute:'Slash/Strike',counter:'+1000',block:'1'},
  b:{type:'LEADER',cost:'4',power:5000},c:{type:'EVENT',cost:'2'}
 },prints:{promo:'X'}};
 const {matchesPlayFilters:matches,hasCatalogFilters:active}=runInNewContext(core+'\n;({matchesPlayFilters,hasCatalogFilters})',{ATLAS_GAME:game});
 const card={code:'a',id:'promo'};
 assert.ok(matches(card,{costs:['0','5'],powerMin:'5000',powerMax:'5000',attributes:['Strike'],counters:['1000'],blocks:['X']}));
 assert.ok(matches(card,{attributes:['Wisdom','Slash']}));
 assert.ok(!matches(card,{costs:['1','2']}));
 assert.ok(!matches(card,{blocks:['1']}));
 assert.ok(!matches({code:'b'},{costs:['0','5']}));
 assert.ok(!matches({code:'c'},{powerMax:'0'}));
 assert.ok(matches({code:'c'},{counters:['none']}));
 assert.ok(active({game:'onepiece',powerMax:'0'}));
});
test('Salva si attiva solo se cambia almeno una spunta, anche togliendo l’ultima',()=>{
 const {document}=parseHTML('<form id="favorite-form"><div id="favorite-list-choices"><input value="a"><input value="b"></div><button type="submit"></button></form>');
 const previous=['collection'];
 const sync=runInNewContext(appSource.slice(appSource.indexOf('function syncFavoriteSave()'),appSource.indexOf('function renderFavoriteChoices('))+'\nsyncFavoriteSave',{pendingFavoriteId:'card',memberLists:()=>previous,$:s=>document.querySelector(s),$$:s=>[...document.querySelectorAll(s)]});
 const button=document.querySelector('button'),inputs=document.querySelectorAll('input');
 inputs.forEach(input=>input.checked=false);
 sync();assert.ok(button.disabled);
 inputs[0].checked=true;sync();assert.ok(!button.disabled);
 previous.push('a');sync();assert.ok(button.disabled);
 inputs[0].checked=false;sync();assert.ok(!button.disabled);
});
test('Le parentesi degli attributi Bandai non vengono interpretate come tag HTML',()=>{
 assert.match(ATLAS_GAME.rules['ST32-001'].text,/＜Slash＞/);
 assert.match(ATLAS_GAME.rules['ST32-001'].fr[0],/＜Tranche＞/);
});

test('One Piece conserve les effets et déclenchements français',()=>{
 for(const card of [...Object.values(ATLAS_GAME.rules),...Object.values(ATLAS_GAME.byCard)]){
  for(const [i,key] of ['text','trigger'].entries()){
   if(card[key] && card[key]!=='-')assert.ok(card.fr?.[i]?.trim() && card.fr[i]!=='~',card[key]);
  }
 }
 const x=ATLAS_GAME.rules['OP11-020'];
 assert.match(x.text,/\[Main\].*2000/);
 assert.match(x.trigger,/4000/);
});

test('Swallow Bond en Avant e filtri One Piece usano i dati di gioco corretti',()=>{
 const api=runInNewContext(core+'\n;({categoryNames,matchesPlayFilters,canonicalRarity})',{ATLAS_GAME:globalThis.ATLAS_GAME});
 assert.equal(api.categoryNames.CHARACTER,'Character');
 assert.equal(api.categoryNames.EVENT,'Event');
 const card={id:'op-OP15-096',code:'OP15-096'};
 assert.ok(api.matchesPlayFilters(card,{blocks:['4']}));
 assert.ok(!api.matchesPlayFilters(card,{blocks:['none']}));
 assert.equal(api.canonicalRarity('Holo Rare','pokemon'),'Holofoil Rare');
 assert.equal(api.canonicalRarity('ACE SPEC Rare','pokemon'),'Ace Spec Rare');
});

test('Le sigle Super Rare e Ultra Rare condividono il filtro Pokémon senza alterare One Piece',()=>{
 const api=runInNewContext(core+'\n;({canonicalRarity,orderedRarities,pokemonRarityRows,filterCards})');
 const names=['Super Rare','Ultra Rare','Super Rare (SR)','Ultra Rare (UR)'];
 assert.deepEqual([...api.orderedRarities(names,'pokemon')],['Ultra Rare']);
 assert.equal(api.canonicalRarity('SR','onepiece'),'SR');
 const rare=api.pokemonRarityRows.find(([v])=>v==='Rare');
 assert.deepEqual([...rare.slice(3)],['Trainer Rare']);
 assert.ok(api.pokemonRarityRows.some(([v])=>v==='Holofoil Rare'));
 const rows=api.pokemonRarityRows.flatMap(([label,,, ...children])=>[label,...children]);
 assert.equal(new Set(rows).size,rows.length);
 const cards=names.map((rarity,i)=>({name:'Test',id:String(i),game:'pokemon',code:String(i),rarity}));
 assert.equal(api.filterCards(cards,{game:'pokemon',rarities:['Ultra Rare']}).length,4);
});

test('Fixed identifica solo le rarità mancanti Pokémon e lascia invariati i DON!!',()=>{
 const api=runInNewContext(core+'\n;({cardRarities,canonicalRarity,pokemonRarityRows})');
 for(const rarity of ['Unknown','Unknow','Fixed',undefined]){
   assert.deepEqual([...api.cardRarities({game:'pokemon',rarity})],['Fixed']);
 }
 assert.equal(api.canonicalRarity('Unknown','onepiece'),'Unknown');
 assert.equal(api.pokemonRarityRows.find(([v])=>v==='Fixed')[1],'■');
 assert.equal(api.cardRarities({game:'onepiece',category:'DON!!'}).length,0);
});

test('Allenatori Pokémon: codici alfanumerici, sottoserie e testi per singola stampa',async()=>{
  await import('../public/pokemon-trainers.js');
  const {records,index}=globalThis.ATLAS_TRAINERS;
  const trainer=id=>records[index['pk-cc_'+id]];
  assert.equal(trainer('xy-black-star-promos-xy203').name,'Gym Badge');
  assert.match(trainer('xy-black-star-promos-xy203').textFr,/pièce/);
  assert.equal(trainer('crown-zenith-gg57').name,'Adaman');
  assert.equal(trainer('lost-origin-tg23').name,"Adventurer's Discovery");
  assert.equal(trainer('guardians-rising-121a').name,'Choice Band');
  for(let n=81;n<=90;n++){
    const row=trainer('hidden-fates-sv'+n);
    assert.ok(row.nameIt && row.nameFr && row.textIt && row.textFr);
  }
  assert.notEqual(trainer('hidden-fates-sv87').textIt,trainer('hidden-fates-sv88').textIt);
});

test('Gym Heroes e Gym Challenge hanno tutte le traduzioni degli Allenatori',async()=>{
  await import('../public/pokemon-trainers.js');
  const {records,index}=globalThis.ATLAS_TRAINERS;
  for(const [prefix,count] of [['pk-gym1-',35],['pk-gym2-',31]]){
    const cards=Object.keys(index).filter(id=>id.startsWith(prefix));
    assert.equal(cards.length,count);
    for(const id of cards)for(const field of ['nameIt','nameFr','textIt','textFr'])
      assert.ok(records[index[id]][field]?.trim(),id+' '+field);
  }
});

test('Allenatori Pokémon con effetto inglese hanno anche italiano e francese e conservano le differenze tra ristampe',async()=>{
  await import('../public/pokemon-trainers.js');
  const {records,index}=globalThis.ATLAS_TRAINERS;
  for(const [id,i] of Object.entries(index)){
    const record=records[i];
    if(!record.text)continue;
    for(const field of ['textIt','textFr'])assert.ok(record[field]?.trim(),id+' '+field);
  }
  const italian=id=>records[index['pk-'+id]].textIt;
  for(const key of ['cc_sword-shield-173','jp_fighting-starter-set-v-021'])
    assert.equal(records[index['pk-'+key]].nameIt,'Poké Bimbo');
  assert.equal(records[index['pk-cc_shining-fates-070']].nameIt,'Poké Bimba');
  assert.match(italian('cc_30th-celebration-128'),/mano\. Cerca/);
  assert.equal(records[index['pk-cc_heartgold-soulsilver-100']].nameIt,'Sistema d’Allenamento del Prof. Elm');
  for(const id of ['ex-ruby-sapphire-89','ex-emerald-82','ex-emerald-82-v-holo-professor-program-stamp','ex-power-keepers-80'])
    assert.equal(records[index['pk-cc_'+id]].nameIt,'Prof. Birch');
  assert.equal(records[index['pk-ecard1-148']].nameIt,"Metodo d'addestramento del Professor Elm");
  assert.equal(records[index['pk-cc_ex-unseen-forces-89']].nameIt,"Sistema d'Allenamento del Prof. Elm");
  assert.equal(records[index['pk-TEAM_ROCKET-78']].nameIt,'Gas stupidifero');
  assert.match(italian('neo1-83'),/almeno due hanno lo stesso nome/);
  assert.match(italian('cc_ex-hidden-legends-92'),/più di sette carte/);
  assert.match(italian('cc_ex-power-keepers-83'),/almeno sette carte/);
  assert.match(italian('cc_ex-sandstorm-90'),/anziché come carta Allenatore/);
  assert.match(italian('cc_ex-legend-maker-78'),/oltre che come carta Allenatore/);
  assert.match(italian('cc_legends-awakened-138'),/se viene messo KO conta come Pokémon messo KO/);
  const fossils=records.filter(x=>x.name==='Mysterious Fossil');
  assert.ok(fossils.some(x=>x.textIt?.includes('addormentato, confuso')));
  assert.ok(fossils.some(x=>x.textIt?.includes('condizioni speciali') && x.textFr?.includes('États Spéciaux')));
});

test('Mega storico, Mega ex moderno e stadi ordinari',()=>{
  const types=[['MEGA','EX'],['Stage 1','Mega','ex'],['Basic','ex'],['Baby'],['Stage 2','MEGA','ex']];
  const cards=types.map((_,i)=>({id:String(i),game:'pokemon',name:'Test',setId:'test'}));
  const PK_INDEX=cards.map(({id})=>[0,id]);
  const PK_RULES=[types.map(subtypes=>({hp:'100',subtypes}))];
  const api=runInNewContext(core+'\n;({filterCards,hasCatalogFilters,defaultCatalogFilters})',{PK_INDEX,PK_RULES});
  const ids=(stages,mechanics)=>Array.from(api.filterCards(cards,{game:'pokemon',stages,mechanics}),c=>c.id);
  assert.deepEqual(ids(['MEGA']),['0']);
  assert.deepEqual(ids([],['Mega']),['0','1','4']);
  assert.deepEqual(ids(['Stage 1'],['Mega ex']),['1']);
  assert.deepEqual(ids([],['ex']),['1','2','4']);
  assert.deepEqual(ids([],['EX']),['0']);
  assert.deepEqual(ids(['Baby','Basic']),['2','3']);
  assert.ok(api.hasCatalogFilters({game:'pokemon',mechanics:['V']}));
  assert.ok(!api.hasCatalogFilters(api.defaultCatalogFilters('pokemon')));
});

test('Le altre meccaniche Pokémon si possono combinare e ordinare',()=>{
  const tags=['Rapid Strike','SP','Single Strike','Ultra Beast','Team Plasma','Ancient','Future','Fusion Strike','Prism Star','Alolan','Eternamax'];
  const cards=tags.map((tag,i)=>({id:String(i),game:'pokemon',setId:'set',name:tag}));
  const PK_INDEX=cards.map(({id})=>[0,id]);
  const PK_RULES=[tags.map(tag=>({hp:'90',subtypes:['Basic',tag]}))];
  const api=runInNewContext(core+'\n;({filterCards,orderByFacets})',{PK_INDEX,PK_RULES});
  for(const tag of tags)assert.deepEqual(Array.from(api.filterCards(cards,{game:'pokemon',mechanics:[tag]}),c=>c.name),[tag]);
  const values=['Future','SP','Prism Star'];
  const filtered=api.filterCards(cards,{game:'pokemon',mechanics:values,stages:['Basic']});
  assert.deepEqual(Array.from(api.orderByFacets(filtered,[{key:'mechanics',values}]),c=>c.name),values);
});
