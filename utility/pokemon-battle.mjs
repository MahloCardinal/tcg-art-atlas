// Rebuild the small lookup used by the gallery and detail view without loading
// the full rules or translation files in the browser.
import {writeFile} from 'node:fs/promises';
import {loadCatalog} from './catalog.mjs';
import '../public/pokemon-game.js';
import '../public/pokemon-trainers.js';

const cards=(await loadCatalog()).cards.filter(c=>c.game==='pokemon');
for(const part of new Set(Object.values(PK_INDEX).map(([n])=>n))){
  await import('../public/pokemon-game-'+part+'.js');
}
function canonical(value){
  if(Array.isArray(value))return value.map(canonical);
  if(!value||typeof value!=='object')return value;
  return Object.fromEntries(Object.keys(value).sort()
    .filter(k=>!/(?:It|Fr)$/.test(k)&&k!=='convertedEnergyCost')
    .map(k=>[k,canonical(value[k])]));
}
function profile(card){
  const ref=PK_INDEX[card.id];
  if(ref)return PK_RULES[ref[0]][ref[1]];
  const trainer=ATLAS_TRAINERS.records[ATLAS_TRAINERS.index[card.id]];
  if(trainer?.text)return trainer;
  if(card.category==='Energy' && /^(?:Basic )?(Grass|Fire|Water|Lightning|Psychic|Fighting|Darkness|Metal|Fairy) Energy$/i.test(card.name)){
    // Older Darkness and Metal Energy prints can be special Energy.
    if(/^(Darkness|Metal)/i.test(card.name)&&card.releaseDate<'2007')return null;
    return 'basic';
  }
  return null;
}
const artworks=new Map(),groups=new Map(),overrides={};
for(const card of cards){
  const key='pokemon:'+(card.artworkGroup||card.code);
  const rules=profile(card);
  const name=card.name.trim().toLowerCase().replaceAll('’',"'").replace(/\s+/g,' ');
  const signature=rules?JSON.stringify([card.category,name,canonical(rules)]):null;
  if(!artworks.has(key))artworks.set(key,new Map());
  const signatures=artworks.get(key);
  if(!signatures.has(signature))signatures.set(signature,[]);
  signatures.get(signature).push(card.id);
}
// Some illustrations are reused on cards with changed attacks. Keep the
// dominant profile under the original key, listing exceptions by print ID.
for(const [key,profiles] of artworks){
  // A Japanese Trainer can have a translated title but no rules transcript.
  // Retain a verified artwork pair only if its gameplay is unambiguous.
  if(profiles.has(null)&&profiles.size===2)profiles.delete(null);
  const ordered=[...profiles].sort((a,b)=>b[1].length-a[1].length||String(a[0]).localeCompare(String(b[0]),'en'));
  ordered.forEach(([signature,ids],i)=>{
    const member=i?key+'#'+i:key;
    if(i)for(const id of ids)overrides[id]=member;
    if(!signature)return;
    if(!groups.has(signature))groups.set(signature,[]);
    groups.get(signature).push(member);
  });
}
const joined=[...groups.values()].filter(g=>g.length>1).map(g=>g.sort()).sort();
await writeFile(new URL('../public/pokemon-effects.js',import.meta.url),
  'globalThis.PK_EFFECT_GROUPS='+JSON.stringify(joined)+';\n'+
  'globalThis.PK_EFFECT_OVERRIDES='+JSON.stringify(overrides)+';\n');
console.log({groups:joined.length,splitPrints:Object.keys(overrides).length});
