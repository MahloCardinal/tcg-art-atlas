import {loadCatalog} from './catalog.mjs';
import {writeFileSync} from 'node:fs';
const {cards}=await loadCatalog();
const versions={};
for(const prints of Object.values(Object.groupBy(cards.filter(c=>c.game==='onepiece'),c=>c.category==='DON!!'?c.artworkGroup||c.id:c.code))){
  const parent=new Map(),seen=new Map();
  function root(id){while(parent.has(id))id=parent.get(id);return id}
  for(const c of prints){
    const keys=[c.image,...(c.imageVersions||[]).map(v=>v.image),...(c.productVersions||[]).flatMap(p=>[p.printGroup,p.translationGroup])].filter(Boolean);
    if(!c.isAlternative)keys.push('standard');
    for(const key of keys){
      if(!seen.has(key))seen.set(key,c.id);
      const a=root(c.id),b=root(seen.get(key));
      if(a!==b)parent.set(a,b);
    }
  }
  const numbers=new Map();
  let n=1;
  for(const c of prints.sort((a,b)=>Number(a.isAlternative)-Number(b.isAlternative)||(a.releaseDate||'9999').localeCompare(b.releaseDate||'9999')||a.id.localeCompare(b.id))){
    const key=root(c.id);
    if(!numbers.has(key))numbers.set(key,c.isAlternative?++n:1);
    versions[c.id]=numbers.get(key);
  }
}
writeFileSync('public/onepiece-versions.js','globalThis.ATLAS_VERSIONS='+JSON.stringify(versions)+';\n');
console.log(Object.entries(versions).filter(([id])=>/OP07-029|OP10-032/.test(id)));
