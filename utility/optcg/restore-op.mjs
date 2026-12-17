import fs from 'node:fs';import sharp from 'sharp';
import {loadCatalog} from '../catalog.mjs';
const catalog=await loadCatalog(),all=JSON.parse(fs.readFileSync('temp/op-found.json')),sources=JSON.parse(fs.readFileSync('temp/op-index.json'));
const approved=new Set(['712890.jpg','738958.jpg','580043.jpg','580042.jpg','525297.jpg','OP03-044_p2.png','OP02-013_p5.png','OP14-074_p1.png','OP14-029_p2.png','P-162.png','ST29-004_p1.png','ST29-014_p1.png']);
const records=[],layers=[];
fs.mkdirSync('temp/op-verified',{recursive:true});
for(const m of all){
const c=catalog.cards.find(x=>x.id===m.id),w=c.imageWidth,h=c.imageHeight;
let f=m.file;
if(['ST37','ST38'].includes(m.set)&&!m.id.endsWith('-alt'))f=c.code+'.png';
const full=(approved.has(f)||(['ST37','ST38'].includes(m.set)&&!m.id.endsWith('-alt')))&&!m.id.endsWith('finalist-ver');
if(!full&&!['PE_OP01','PRB01','OP17','DEMO_2026','OTHER_PACK','CHAMP_PACK','DON_CARDS','MISC_PROMO','ANNIV_3'].includes(m.set))continue;
if(!full&&m.top>48)continue;
const raw=async img=>sharp(img).resize(w,h,{fit:'fill'}).removeAlpha().raw().toBuffer();
const a=await raw('public/'+c.image),b=await raw('temp/op-src/'+f);
const out=Buffer.from(a);
let best={err:Infinity};
const scale=w/515;
const range=Math.ceil(scale*7);
for(let dy=-range;dy<=range;dy++)for(let dx=-range;dx<=range;dx++){
let sum=0,n=0;
for(let y=18;y<112;y+=3)for(let x=151;x<361;x+=3){
if(x>=182&&x<=334&&y>36&&y<84)continue;
const i=3*(Math.round(y*scale)*w+Math.round(x*scale)),j=i+3*(dy*w+dx);
for(let k=0;k<3;k++){sum+=Math.min(70,Math.abs(a[i+k]-b[j+k]));n++}
}
if(sum/n<best.err)best={err:sum/n,dx,dy};
}
if(!full&&best.err>30)continue;
let diff=0,n=0;
for(let y=Math.ceil(37*scale);y<83*scale;y++)for(let x=Math.ceil(182*scale);x<334*scale;x++){
 const i=3*(y*w+x),j=i+3*(best.dy*w+best.dx);
 const t=Math.max(0,Math.min(1,(x/scale-182)/10,(334-x/scale)/11,(y/scale-37)/9,(83-y/scale)/9));
 for(let k=0;k<3;k++){diff+=Math.abs(a[i+k]-b[j+k]);n++;out[i+k]=Math.round((1-t)*a[i+k]+t*b[j+k]);}
}
if(!full&&diff/n>38)continue;
const info={id:m.id,file:f,source:sources.find(x=>x.file===f).url,kind:full?'full':'patch',err:+best.err.toFixed(1),inside:+(diff/n).toFixed(1)};
if(!full){
let index=layers.length/2;for(let [z,p]of [a,out].entries()){
let input=await sharp(p,{raw:{width:w,height:h,channels:3}}).resize(515,719,{fit:'fill'}).extract({left:157,top:21,width:195,height:80}).png().toBuffer();
layers.push({input,left:index%4*395+z*196,top:Math.floor(index/4)*83})}}
records.push(info);
const result=full?sharp('temp/op-src/'+f).resize(w,h,{fit:'fill'}):sharp(out,{raw:{width:w,height:h,channels:3}});
await result.webp({quality:93,effort:3}).toFile('temp/op-verified/'+m.id+'.webp');
}
fs.writeFileSync('temp/op-verified.json',JSON.stringify(records,null,2));
console.log(records.length,records.filter(x=>x.kind==='full').length);
for(let i=0;i<layers.length;i+=80)await sharp({create:{width:1580,height:830,channels:3,background:'white'}}).composite(layers.slice(i,i+80).map(x=>({...x,top:x.top%830}))).png().toFile('temp/pair-'+i+'.png');
