import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadCatalog} from './catalog.mjs';
import '../public/pokemon-game.js';
import '../public/pokemon-effects.js';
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
