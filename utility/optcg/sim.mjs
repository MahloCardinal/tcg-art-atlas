import fs from 'node:fs';import sharp from 'sharp';import {loadCatalog} from '../catalog.mjs';import {series} from './series-data.mjs';
let d=await loadCatalog(),op=d.cards.filter(c=>c.game==='onepiece'),by=new Map(),existing={};
for(let c of op){if(!by.has(c.code))by.set(c.code,[]);by.get(c.code).push(c)}
let imgs=new Set();for(let s of series)for(let c of s.cards)if(fs.existsSync('temp/scans/'+c.id+'.jpg')&&!/^PR_|^PE_/.test(s.k)){
 imgs.add('temp/scans/'+c.id+'.jpg');for(let x of by.get(c.code)||[])for(let v of x.imageVersions||[x])imgs.add('public/'+v.image)}
let queue=[...imgs];async function worker(){while(queue.length){let f=queue.pop();try{existing[f]=await sharp(f).resize(17,24,{fit:'fill'}).removeAlpha().raw().toBuffer()}catch{console.log('error',f)}}}
await Promise.all(Array.from({length:6},worker));
function diff(a,b){if(!a||!b)return 200;let dist=0,n=0;for(let i=0;i<17*24*3;i++){let y=Math.floor(i/51);if(y===1||y>=10&&y<14||y>19)continue;dist+=Math.abs(a[i]-b[i]);n++}return Math.round(dist/n*10)/10}
let out={};for(let s of series)for(let c of s.cards){let scan=existing['temp/scans/'+c.id+'.jpg'];if(!scan)continue;
let rows=[];for(let x of by.get(c.code)||[])for(let v of x.imageVersions||[x])rows.push([diff(scan,existing['public/'+v.image]),x.id,v.language||x.imageLanguage,v.image]);
out[c.id]=rows.sort((a,b)=>a[0]-b[0]).slice(0,20)}
fs.writeFileSync('temp/sim.json',JSON.stringify(out));console.log('done',Object.keys(out).length)


