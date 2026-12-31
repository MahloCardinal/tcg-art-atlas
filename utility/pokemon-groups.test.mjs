import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {loadCatalog} from './catalog.mjs';
import '../public/pokemon-game.js';
test('Le checklist giapponesi conservano tutti i numeri, incluse le segrete e le parti V-UNION',async()=>{
 const totals={
  'mega-dream-ex':250,
  'shiny-treasure-ex':360,
  'terastal-festival-ex':237,
  'vstar-universe':262,
  'mythical-legendary-dream-shine-collection':38,
  'pokekyun-collection':32,
  '25th-anniversary-collection':30,
  'shiny-star-v':330,
  'vmax-climax':285,
  'great-detective-pikachu':25,
  'gx-ultra-shiny':250,
  'tag-all-stars':226,
  'the-best-of-xy':188,
  'legendary-shine-collection':27,
  'premium-champion-pack-ex-m-break':131,
  'dragon-selection':20,
  'ex-battle-boost':99,
  'expansion-pack-20th-anniversary':103,
  'world-champions-pack':108,
 };
 const {cards}=await loadCatalog();
 const prints=Map.groupBy(cards.filter(c=>c.game==='pokemon'&&c.imageLanguage==='ja'),c=>c.productVersions[0].productId);
 for(const [set,total] of Object.entries(totals)){
  const rows=prints.get('jp_'+set)||[];
  const byNumber=new Map(rows.map(c=>[Number(c.number),c.image]));
  for(let n=1;n<=total;n++)assert.ok(byNumber.get(n),set+' #'+n);
 }
 for(const [set,first] of [['25th-anniversary-collection',25],['vmax-climax',56],['vmax-climax',226]]){
  const parts=prints.get('jp_'+set).filter(c=>+c.number>=first&&+c.number<first+4);
  assert.equal(parts.length,4);
  if(process.env.GITHUB_ACTIONS==='true'){
   // Il checkout incrementale omette le scansioni invariate. Ogni blob Git identifica il contenuto del file.
   const paths=parts.map(c=>'public/'+c.image);
   const blobs=execFileSync('git',['ls-tree','-r','--format=%(objectname)','HEAD','--',...paths],
    {cwd:new URL('../',import.meta.url),encoding:'utf8'}).trim().split(/\r?\n/);
   assert.equal(new Set(blobs).size,4,set+' #'+first+': parti mancanti o identiche nel commit');
  }else{
   const bytes=await Promise.all(parts.map(c=>readFile(new URL('../public/'+c.image,import.meta.url))));
   assert.ok(bytes.every((buf,i)=>bytes.slice(0,i).every(other=>!buf.equals(other))));
  }
 }
});
test('30th Celebration M6a include le 165 carte numerate, i tre Mew e le otto Energie',async()=>{
 const {cards}=await loadCatalog();
 const prints=cards.filter(c=>c.productVersions?.some(v=>v.productId==='jp_30th-celebration'));
 assert.equal(prints.length,176);
 assert.ok(prints.every(c=>c.imageLanguage==='ja'));
 assert.equal(new Set(prints.map(c=>c.image)).size,176);
 const byNumber=new Map(prints.map(c=>[c.number,c]));
 for(let i=1;i<=165;i++){
  const number=String(i).padStart(3,'0');
  assert.equal(byNumber.get(number)?.printedNumber,number+'/103');
 }
 for(const color of ['R','G','B'])assert.equal(byNumber.get(color)?.rarity,'RGB Rare');
 assert.equal(prints.filter(c=>c.category==='Energy').length,8);
});
test('Le promo e i mazzi giapponesi conservano danni e costi della stampa',async()=>{
 const rule=async id=>{
  const [part,key]=PK_INDEX[id];
  await import('../public/pokemon-game-'+part+'.js');
  return PK_RULES[part][key];
 };
 const deck='pk-jp_everyone-s-exciting-battle-';
 for(let i=1;i<=40;i++)assert.ok(PK_INDEX[deck+String(i).padStart(3,'0')]);
 assert.equal((await rule(deck+'001')).attacks[0].damage,'30');
 assert.equal((await rule(deck+'007')).attacks[1].damage,'100');
 assert.deepEqual((await rule(deck+'024')).attacks[1].cost,['Psychic','Psychic','Colorless']);
 const lugia=await rule('pk-jp_p-promos-047');
 assert.equal(lugia.attacks[0].damage,'30+');
 assert.match(lugia.attacks[0].text,/30 damage plus 20/);
 assert.equal((await rule('pk-jp_play-promos-007')).attacks[1].damage,'30');
 assert.deepEqual(PK_INDEX['pk-jp_inferno-x-049'],PK_INDEX['pk-cc_me-black-star-promos-021']);
 assert.equal((await rule('pk-cc_sv-black-star-promos-no-500')).attacks[0].damage,'100×');
 for(const [number,weakness] of [['043','Water'],['045','Metal'],['046','Lightning']]){
  assert.equal((await rule('pk-jp-web1-'+number)).weaknesses[0].type,weakness);
 }
 assert.equal((await rule('pk-jp-web1-039')).attacks[0].damage,'10×');
});
test('Le schede VS e Vending rispettano i valori della stampa giapponese',async()=>{
 const rule=async id=>{
  const [part,key]=PK_INDEX[id];
  await import('../public/pokemon-game-'+part+'.js');
  return PK_RULES[part][key];
 };
 const agility=(await rule('pk-jp-VS1-005')).attacks[1];
 assert.equal(agility.damage,'20');
 assert.equal(agility.cost.length,3);
 assert.deepEqual((await rule('pk-jp-VS1-084')).types,['Metal']);
 for(const name of ['064-kadabra','093-haunter']){
  const key='pk-jp_vending-sheet-3-no-'+name+'-v';
  const first=await rule(key+'1'),second=await rule(key+'2');
  assert.deepEqual([first.hp,second.hp],['60','70']);
  assert.notEqual(first.attacks[0].name,second.attacks[0].name);
 }
});
test('Le traduzioni con fonte restano associate alla stampa e alla mossa originali',async()=>{
 const refs=JSON.parse(await readFile(new URL('./pokemon-sourced.json',import.meta.url),'utf8'));
 for(const part of new Set(Object.values(PK_INDEX).map(ref=>ref[0])))await import('../public/pokemon-game-'+part+'.js');
 const records=Object.assign({},...Object.values(PK_RULES));
 for(const [id,entries] of Object.entries(refs)){
  const card=records[id];
  assert.ok(card,id);
  const moves=[...card.attacks||[],...card.abilities||[],card.ancientTrait].filter(Boolean);
  for(const [name,ref] of Object.entries(entries)){
   const matching=moves.filter(m=>m.name===name&&(m.text||'')===ref.text);
   assert.equal(matching.length,1,id+' '+name);
   for(const [field,pair] of Object.entries(ref)){
    if(field==='text')continue;
    const [value,url]=pair;
    assert.match(field,/^(name|text)(It|Fr)$/);
    assert.equal(new URL(url).protocol,'https:');
    assert.ok(value&&!/(?:gx|ex|v)_atk|Traduction adaptée depuis|\[\[|\{\{|pour chaque ,/i.test(value),id+' '+name+' '+field);
    assert.equal(matching[0][field],value,id+' '+name+' '+field);
   }
  }
 }
});
test('Le formule adattate hanno mosse di riferimento e cedono il posto alle traduzioni documentate',async()=>{
 const refs=JSON.parse(await readFile(new URL('./pokemon-formulas.json',import.meta.url),'utf8'));
 const sources=JSON.parse(await readFile(new URL('./pokemon-sourced.json',import.meta.url),'utf8'));
 for(const part of new Set(Object.values(PK_INDEX).map(ref=>ref[0])))await import('../public/pokemon-game-'+part+'.js');
 const records=Object.assign({},...Object.values(PK_RULES));
 const moves=id=>[...records[id].attacks||[],...records[id].abilities||[],records[id].ancientTrait].filter(Boolean);
 for(const [id,entries] of Object.entries(refs)){
  for(const [name,{text,...fields}] of Object.entries(entries)){
   const matching=moves(id).filter(m=>m.name===name&&(m.text||'')===text);
   assert.equal(matching.length,1,id+' '+name);
   for(const [field,[value,origins]] of Object.entries(fields)){
    assert.match(field,/^(name|text)(It|Fr)$/);
    assert.ok(value&&origins.length);
    for(const [ref,move] of origins)assert.ok(moves(ref).some(m=>m.name===move&&m[field]),ref+' '+move+' '+field);
    assert.equal(matching[0][field],sources[id]?.[name]?.[field]?.[0]??value,id+' '+name+' '+field);
   }
  }
 }
});
test('Le ristampe verificate condividono la scheda originale, mantenendo la propria immagine',async()=>{
 const refs=JSON.parse(await readFile(new URL('./pokemon-supplement.json',import.meta.url),'utf8'));
 const {cards}=await loadCatalog();
 const catalog=new Map(cards.map(c=>[c.id,c]));
 const links=Object.entries(refs).filter(([,r])=>r.ruleRef);
 assert.ok(links.length>=64);
 for(const [id,{ruleRef,source}] of links){
  assert.equal(catalog.get(id)?.image,source,id);
  const suffix=id.startsWith('pk-jp_corocoro-comics-') && catalog.get(id).name.endsWith(' (Snap)') ? ' (Snap)' : ({
   'pk-cc_pikachu-world-collection-2000-24':' (Birthday Pikachu)',
   'pk-jp_how-i-became-a-pokemon-card-s-pikachu-birthday-pikachu':' (Birthday Pikachu)',
   'pk-cc_xy-base-set-17-vivillon-high-plains-orange':' (High Plains (Orange))'
  })[id]??'';
  const name=catalog.get(ruleRef).name;
  const expected=id.startsWith('pk-jp_') ? name.replace(/^Unown \[([A-Z])\]$/,'Unown $1') : name;
  assert.equal(catalog.get(id).name,expected+suffix,id);
  assert.equal(PK_INDEX[id]?.[1],ruleRef,id);
  assert.deepEqual(PK_INDEX[id],PK_INDEX[ruleRef],id);
 }
});
test('Le promo giapponesi conservano effetti e statistiche della stampa',async()=>{
 const rule=async id=>{
  const [part,key]=PK_INDEX[id];
  await import('../public/pokemon-game-'+part+'.js');
  return PK_RULES[part][key];
 };
 const zorua=await rule('pk-jp_legend-promos-no-500');
 assert.match(zorua.attacks[0].text,/in play/);
 assert.equal(await rule('pk-jp_legend-promos-no-510'),zorua);
 assert.equal((await rule('pk-jp_platinum-promos-009')).weaknesses[0].value,'+10');
 const fury=(await rule('pk-jp_platinum-promos-032')).attacks[1];
 assert.equal(fury.damage,'20×');
 assert.match(fury.text,/20 damage/);
 const smoochum=await rule('pk-jp_corocoro-comics-no-238');
 assert.deepEqual(smoochum.types,['Water']);
 assert.equal(smoochum.attacks[0].name,'Blown Kiss');
 const doduo=await rule('pk-jp-PMCG6-no-084-imakuni-s-doduo');
 assert.equal(doduo.resistances[0].value,'-30');
 assert.equal((await rule('pk-cc_evolutions-112')).resistances[0].value,'-20');
 const flying=await rule('pk-jp_miscellaneous-promos-flying-pikachu-55ad60');
 assert.equal(flying.attacks[0].damage,'20');
 assert.equal((await rule('pk-cc_wizards-black-star-promos-25')).attacks[0].damage,'10');
 const heatran=await rule('pk-jp_mega-evolution-promos-169');
 assert.deepEqual(heatran.attacks[0].cost,['Metal','Metal','Metal']);
 assert.equal(heatran.abilities[0].name,'High Density Armor');
});
test('Le schede conservano le traduzioni e i due attacchi di Drilbur 8',async()=>{
 for(const part of new Set(Object.values(PK_INDEX).map(ref=>ref[0])))await import('../public/pokemon-game-'+part+'.js');
 const [part,id]=PK_INDEX['pk-cc_mcdonald-s-collection-2012-8'];
 const attacks=PK_RULES[part][id].attacks;
 assert.deepEqual(attacks.map(m=>[m.name,m.cost,m.damage]),[['Hone Claws',['Colorless'],''],['Scratch',['Fighting'],'10']]);
 const records=Object.values(PK_RULES).flatMap(Object.values);
 const moves=records.flatMap(r=>[...r.attacks||[],...r.abilities||[],r.ancientTrait].filter(Boolean));
 for(const lang of ['It','Fr']){
  assert.ok(moves.filter(m=>m['name'+lang]).length>30000);
  assert.ok(moves.filter(m=>m['text'+lang]).length>21000);
  for(const r of records)if(r.rules?.length)assert.equal(r['rules'+lang]?.filter(Boolean).length,r.rules.length);
 }
});
test('Ogni stampa Pokémon ha una scheda di gioco raggiungibile, anche senza alternative',async()=>{
 const {cards}=await loadCatalog();
 const pokemon=cards.filter(c=>c.game==='pokemon'&&c.category==='Pokemon');
 assert.equal(Object.keys(PK_INDEX).length,pokemon.length);
 for(const part of new Set(Object.values(PK_INDEX).map(([p])=>p)))await import('../public/pokemon-game-'+part+'.js');
 for(const {id} of pokemon){
  assert.ok(PK_INDEX[id],id);
  const [part,key]=PK_INDEX[id];
  assert.ok(PK_RULES[part][key],id);
 }
});
test('Blissey di Aquapolis e le quattro stampe giapponesi hanno attacchi e abilità tradotti',async()=>{
 const ids=['pk-cc_aquapolis-6','pk-cc_aquapolis-h6',...Object.keys(PK_INDEX).filter(k=>/^pk-jp_the-town-on-no-map-06[56]/.test(k))];
 assert.equal(ids.length,6);
 for(const id of ids){
  const [part,key]=PK_INDEX[id];
  await import('../public/pokemon-game-'+part+'.js');
  const r=PK_RULES[part][key];
  assert.equal(r.attacks[0].name,'Smash Bomber');
  assert.equal(r.abilities[0].name,'Happy Healing');
  for(const move of [...r.attacks,...r.abilities])for(const field of ['nameIt','nameFr','textIt','textFr'])assert.ok(move[field],id+' '+field);
 }
});
