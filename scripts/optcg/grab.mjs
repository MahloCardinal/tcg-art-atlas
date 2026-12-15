import {series} from './series-data.mjs';import fs from 'node:fs';import {loadCatalog} from '../catalog.mjs';
let d=await loadCatalog(),p=d.cards.filter(c=>c.game==='onepiece'),q=[],second=[],last=[];
for(let s of series){let counts=new Map();for(let c of s.cards)counts.set(c.code,(counts.get(c.code)||0)+1);
for(let c of s.cards){
if(!/^[a-z0-9_-]+$/i.test(c.id)||!c.image?.startsWith('https://cdn.optcg.app/')){console.log('invalid',c.id);continue}
let target=s.k, cards=p.filter(x=>x.code===c.code&&x.productVersions.some(v=>v.productId===target&&v.languages.includes('en')));
if(['EB06','ST37','ST38','PCC_BS7'].includes(target)||!p.some(x=>x.code===c.code)||c.code==='OP18-119')q.push(c);
else if(!target)second.push(c);else if(/^(PR_|PE_)/.test(target))last.push(c);else if((counts.get(c.code)>new Set(cards.map(x=>x.imageVersions?.find(y=>y.language==='en')?.image||x.image)).size)&&c.code!=='DON!!')second.push(c);
}}
fs.mkdirSync('temp/scans',{recursive:true});q.push(...second,...last);console.log('queue',q.length);let stop=false;
async function worker(){while(!stop&&q.length){let c=q.shift(),file='temp/scans/'+c.id+'.jpg';if(fs.existsSync(file))continue;
try{let r=await fetch(c.image,{signal:AbortSignal.timeout(18000)});if(!r.ok){console.log(c.id,r.status);if(r.status===429||r.status===403)stop=true;continue}let b=Buffer.from(await r.arrayBuffer());if(b.length>4000)fs.writeFileSync(file,b)}catch(e){console.log(c.id,e.message)}
await new Promise(r=>setTimeout(r,150))}}await Promise.all([worker(),worker(),worker(),worker()])

