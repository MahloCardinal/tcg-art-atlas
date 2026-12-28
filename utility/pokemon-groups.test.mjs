import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadCatalog} from './catalog.mjs';
import '../public/pokemon-game.js';
import '../public/pokemon-effects.js';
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
test('Le ristampe verificate condividono la scheda originale, mantenendo la propria immagine',async()=>{
 const refs=JSON.parse(await readFile(new URL('./pokemon-supplement.json',import.meta.url),'utf8'));
 const {cards}=await loadCatalog();
 const catalog=new Map(cards.map(c=>[c.id,c]));
 const links=Object.entries(refs).filter(([,r])=>r.ruleRef);
 assert.ok(links.length>=64);
 for(const [id,{ruleRef,source}] of links){
  assert.equal(catalog.get(id)?.image,source,id);
  const suffix=({
   'pk-cc_pikachu-world-collection-2000-24':' (Birthday Pikachu)',
   'pk-cc_xy-base-set-17-vivillon-high-plains-orange':' (High Plains (Orange))'
  })[id]??'';
  assert.equal(catalog.get(id).name,catalog.get(ruleRef).name+suffix,id);
  assert.equal(PK_INDEX[id]?.[1],ruleRef,id);
  assert.deepEqual(PK_INDEX[id],PK_INDEX[ruleRef],id);
 }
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
test('Tutte le alternative Pokémon ereditano la scheda disponibile nel gruppo',async()=>{
 const aliases=new Map(PK_EFFECT_GROUPS.flatMap(g=>g.map(k=>[k,g[0]])));
 const {cards}=await loadCatalog();
 const groups=Map.groupBy(cards.filter(c=>c.game==='pokemon'&&c.category==='Pokemon'),c=>{
  const k='pokemon:'+(c.artworkGroup||c.code);
  return aliases.get(k)||k;
 });
 for(const group of groups.values()){
  if(!group.some(c=>PK_INDEX[c.id]))continue;
  for(const c of group)assert.ok(PK_INDEX[c.id],c.id);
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
