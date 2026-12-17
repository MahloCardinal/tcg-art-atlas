require('../public/onepiece-game.js');
for(let i=0;i<16;i++)require('../public/pokemon-game-'+i+'.js');
const op=[...Object.values(ATLAS_GAME.rules),...Object.values(ATLAS_GAME.byCard||{})],pk=Object.values(PK_RULES).flatMap(Object.values);
const totals={};
function add(k,en,it,fr){
 if(!en||en==='-')return;
 const t=totals[k]??={en:0,it:0,fr:0};t.en++;if(it)t.it++;if(fr)t.fr++;
}
for(const r of op)for(const [i,k] of ['text','trigger'].entries())add('OP '+k,r[k],r.it?.[i],r.fr?.[i]);
for(const r of pk){
 for(const [i,s] of (r.rules||[]).entries())add('PK rules',s,r.rulesIt?.[i],r.rulesFr?.[i]);
 for(const k of ['abilities','attacks','ancientTrait'])for(const m of [r[k]].flat().filter(Boolean))for(const f of ['name','text'])add(k+' '+f,m[f],m[f+'It'],m[f+'Fr']);
}
console.table(totals);
