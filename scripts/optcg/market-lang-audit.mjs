import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {loadCatalog} from '../catalog.mjs';
import {printingDistance,imageDistance,imageFeature} from '../cardmarket-images.mjs';
const sharp=createRequire(import.meta.url)('sharp');
const catalog=await loadCatalog(), groups=new Map();
for(const card of catalog.cards){
  if(!['en','ja'].includes(card.imageLanguage))continue;
  const key=card.game==='onepiece'?(card.category==='DON!!'?card.artworkGroup:card.code):card.artworkGroup;
  if(!key)continue;
  const stamp=card.game+':'+key;
  const group=groups.get(stamp)||{en:[],ja:[]};
  group[card.imageLanguage].push(card);
  groups.set(stamp,group);
}
const pairs=[];
const normalizedLabel=label=>(label||'').replace(/(?:english|japanese|parallel|standard|alternate art)/gi,'').replace(/[^\p{L}\p{N}]+/gu,'').toLowerCase();
for(const {en,ja} of groups.values()){
  for(const a of en) for(const b of ja){
    if(a.imageVersions?.some(view=>view.image===b.image)&&b.imageVersions?.some(view=>view.image===a.image))continue;
    const sameProduct=a.productVersions.find(p=>b.productVersions.some(q=>q.productId===p.productId));
    if(!sameProduct && (a.game==='onepiece' || a.setId!==b.setId))continue;
    if(a.game==='pokemon'&&a.code!==b.code&&String(a.number)!==String(b.number)&& !sameProduct)continue;
    pairs.push({a,b,product:sameProduct?.productId||a.setId,labelsMatch:normalizedLabel(a.variantLabel)===normalizedLabel(b.variantLabel)});
  }
}
const dir='temp/market-language-audit/';
await mkdir(dir,{recursive:true});
const images=[...new Set(pairs.flatMap(({a,b})=>[a.image,b.image]))], features=new Map();
let next=0;
await Promise.all(Array.from({length:8},async()=>{while(next<images.length){
  const image=images[next++];
  features.set(image,await imageFeature('public/'+image,sharp));
}}));
const out=pairs.map(({a,b,product,labelsMatch})=>({
  a:a.id,b:b.id,code:a.code,product,game:a.game,labelsMatch,
  paths:[a.image,b.image], labels:[a.variantLabel,b.variantLabel],
  ...imageDistance(features.get(a.image),features.get(b.image)),
  ...printingDistance(features.get(a.image),features.get(b.image)),
}));
out.sort((x,y)=>x.score-y.score);
await writeFile(dir+'pairs.json',JSON.stringify(out,null,2));
async function sheet(rows,name){
  const width=960,height=rows.length*175;
  const layers=[];
  for(const [i,row] of rows.entries()){
    const index=i+1+Number(name.split('-').at(-1))*10;
    const label=String(row.code+' / '+row.product+' / '+row.score.toFixed(1)+' — '+row.labels.join(' / ')).replaceAll('&','&amp;').replaceAll('<','&lt;').slice(0,125);
    const p0=await sharp('public/'+row.paths[0]).resize(115,150,{fit:'contain',background:'#222'}).png().toBuffer();
    const p1=await sharp('public/'+row.paths[1]).resize(115,150,{fit:'contain',background:'#222'}).png().toBuffer();
    layers.push({input:p0,left:9,top:i*175+12},{input:p1,left:134,top:i*175+12},{input:Buffer.from('<svg width="690" height="90"><text x="0" y="24" font-size="16" fill="white">'+index+' · '+label+'</text><text x="0" y="54" font-size="14" fill="#ddd">'+row.a+' | '+row.b+'</text></svg>'),left:258,top:i*175+12});
  }
  await sharp({create:{width,height,channels:3,background:'#222'}}).composite(layers).png().toFile(dir+name+'.png');
}
const treasure=out.filter(x=>x.product==='TREASURE_3');
const bestSelection=out.filter(x=>x.product.startsWith('PCC_BS'));
const others=out.filter(x=>x.game==='onepiece'&&x.product!=='TREASURE_3'&&!x.product.startsWith('PCC_BS')&&(x.score<11.5||x.labelsMatch&&x.score<16));
const pokemon=out.filter(x=>x.game==='pokemon'&&x.score<10);
for(const [name,rows]of [['treasure',treasure],['premium',bestSelection],['other',others],['pokemon',pokemon]]){
  await writeFile(dir+name+'.json',JSON.stringify(rows,null,2));
  console.log(name,rows.length);
  for(let i=0;i<Math.min(rows.length,60);i+=10)await sheet(rows.slice(i,i+10),name+'-'+i/10);
}
console.log({pairs:out.length,images:images.length});
