import fs from 'node:fs';import {parseHTML} from 'linkedom';import {series} from './series-data.mjs';import {loadCatalog} from '../catalog.mjs';
let d=await loadCatalog(),links=JSON.parse(fs.readFileSync('scripts/optcg/linked.json')),queue=links.filter(([s,id,c])=>c.startsWith('op-optcg-')&&!/^pr-|^pe-/.test(s)).sort((a,b)=>score(b)-score(a));function score([slug]){return /east-blue|baroque-works|desert-princess|best-selection-vol-7|p-promo/.test(slug)?3:/championship|pack|anniversary|promo/.test(slug)?2:1}
fs.mkdirSync('temp/spec',{recursive:true});let stopped=false;async function worker(){while(!stopped&&queue.length){let [s,id,c]=queue.shift();let f='temp/spec/'+id+'.json';if(fs.existsSync(f))continue;if(!/^[a-z0-9_-]+$/i.test(id))throw Error(id);
try{let r=await fetch('https://optcg.app/cards/'+id+'/',{signal:AbortSignal.timeout(15000)});if(!r.ok){console.log(r.status);if([429,403].includes(r.status))stopped=true;continue}
let doc=parseHTML(await r.text()).document;let t=Object.fromEntries([...doc.querySelectorAll('table.specs tr')].map(tr=>[tr.querySelector('th').textContent,tr.querySelector('td').textContent]));if(t.Number)fs.writeFileSync(f,JSON.stringify(t))}catch(e){console.log(id,e.message)}
await new Promise(r=>setTimeout(r,1050))}}
await worker()

