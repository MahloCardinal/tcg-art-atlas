import {series} from './series-data.mjs';import {parseHTML} from 'linkedom';import fs from 'node:fs';
fs.mkdirSync('temp/meta',{recursive:true});let q=series.filter(s=>!/^PR_|^PE_/.test(s.k)&&(!s.k||['EB06','ST37','ST38','PCC_BS7'].includes(s.k)));
for(let s of q){let f='temp/meta/'+s.slug+'.json';if(fs.existsSync(f))continue;let r=await fetch('https://optcg.app'+s.url);if(!r.ok){console.log(r.status);break}
let data={};for(let a of parseHTML(await r.text()).document.querySelectorAll('a.tile'))data[a.href]={colors:a.dataset.d,type:a.dataset.t,rarity:a.dataset.r};fs.writeFileSync(f,JSON.stringify(data));await new Promise(r=>setTimeout(r,3200))}


