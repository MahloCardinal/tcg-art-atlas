import {mkdirSync} from 'node:fs';
mkdirSync('temp/op-verified',{recursive:true});
import fs from 'node:fs';import sharp from 'sharp';import{loadCatalog}from'../catalog.mjs';
let cat=await loadCatalog(),rows=JSON.parse(fs.readFileSync('temp/wiki-found.json')),out=[];
for(let row of rows){
let c=cat.cards.find(c=>c.id.startsWith('op-optcg-')&&c.code===row.code&&(c.setId==='EB06'||c.id.endsWith('-alt')));
const src=sharp('temp/op-src/'+row.file),{width:w,height:h}=await src.metadata();
let best={err:Infinity};
if(row.code.startsWith('ST'))best={left:0,top:0,width:w,height:h,err:0};
else{
const A=await sharp('public/'+c.image).resize(60,84,{fit:'fill'}).removeAlpha().raw().toBuffer(),B=await src.clone().resize(240,300,{fit:'fill'}).removeAlpha().raw().toBuffer();
for(let width=145;width<201;width++)for(let left=Math.floor((240-width)/2)-5;left<=(240-width)/2+5;left++)for(let top=10;top+width*1.396<300;top++){
let d=0,n=0;
for(let y=2;y<83;y+=3)for(let x=2;x<59;x+=3){
let i=(y*60+x)*3,j=(Math.floor(top+(y+.5)*width/60)*240+Math.floor(left+(x+.5)*width/60))*3;
for(let k=0;k<3;k++){d+=Math.abs(A[i+k]-B[j+k]);n++}}
if(d/n<best.err)best={left:Math.round(left*w/240),top:Math.round(top*w/240),width:Math.round(width*w/240),height:Math.round(width*w/240*1.396),err:d/n}
}}
const {err,...rect}=best;console.log(row.code,Math.round(err),rect);
await src.extract(rect).resize(c.imageWidth,c.imageHeight,{fit:'fill'}).webp({quality:93}).toFile('temp/op-verified/'+c.id+'.webp');out.push({...row,id:c.id,rect,kind:'full'});
}fs.writeFileSync('temp/extra.json',JSON.stringify(out))
