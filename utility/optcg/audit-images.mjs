import fs from 'node:fs';
import sharp from 'sharp';
import {loadCatalog} from '../catalog.mjs';

const cards=(await loadCatalog()).cards.filter(c=>c.image?.startsWith('cards/onepiece/OPTCG/'));
const rows=[];
for(const c of cards){
  const file=process.argv.includes('--preview')?'temp/op-clean/output/'+c.image.split('/').pop():'public/'+c.image;
  const pixels=await sharp(file).resize(515,719,{fit:'fill'}).greyscale().raw().toBuffer();
  rows.push({c,pixels});
}
// Estimate recurring lettering by matching horizontal edges against the batch mean.
function score(left,top,right,bottom,step){
  const positions=[];
  for(let y=top;y<bottom;y+=step)for(let x=left;x<right;x+=step)positions.push(y*515+x);
  // Keep the original logo as the baseline even after the batch is cleaned.
  const template=new URL('./logo-edges.json',import.meta.url);
  const mean=left===190 && fs.existsSync(template) ? JSON.parse(fs.readFileSync(template)) :
    positions.map(i=>rows.reduce((s,{pixels:p})=>s+p[i+step]-p[i],0)/rows.length);
  if(left===190 && !fs.existsSync(template) && process.argv.includes('--baseline')){
    if(process.argv.includes('--preview') || fs.existsSync(new URL('./processed.json',import.meta.url)))throw Error('Servono scansioni originali');
    fs.writeFileSync(template,JSON.stringify(mean.map(v=>+v.toFixed(3)))+'\n');
  }
  const total=mean.reduce((s,v)=>s+v*v,0);
  return rows.map(({pixels:p})=>positions.reduce((s,i,k)=>s+mean[k]*(p[i+step]-p[i]),0)/total);
}
const logo=score(190,44,325,76,1),sample=score(40,295,475,424,3);
const results=rows.map(({c},i)=>({id:c.id,code:c.code,set:c.setId,image:c.image,logo:+logo[i].toFixed(3),sample:+sample[i].toFixed(3)})).sort((a,b)=>a.logo-b.logo);
fs.mkdirSync('temp',{recursive:true});
fs.writeFileSync(process.argv.includes('--preview')?'temp/op-clean/audit.json':'temp/optcg-audit.json',JSON.stringify(results,null,2));
for(const key of ['logo','sample'])console.log(key,results.length,[0,.15,.25,.4,.6,.8,1].map(t=>[t,results.filter(x=>x[key]>=t).length]));
console.log(results.slice(0,3));
