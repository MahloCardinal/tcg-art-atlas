import fs from 'node:fs';import sharp from 'sharp';import{loadCatalog}from'../catalog.mjs';
let meta=JSON.parse(fs.readFileSync('scripts/optcg/processed.json')),ids=new Set(meta.filter(x=>!x.reference).map(x=>x.id)),cards=(await loadCatalog()).cards.filter(c=>ids.has(c.id)),items=JSON.parse(fs.readFileSync('temp/op-index.json')).filter(x=>fs.existsSync('temp/op-src/'+x.file));
const cache='temp/op-compare';fs.mkdirSync(cache,{recursive:true});
const queue=[...items,...cards];async function load(){while(queue.length){let item=queue.shift(),file=item.file?'temp/op-src/'+item.file:'public/'+item.image,target=cache+'/'+(item.file||item.id);
try{if(!fs.existsSync(target))fs.writeFileSync(target,await sharp(file).resize(60,84,{fit:'fill'}).removeAlpha().raw().toBuffer());item.buf=fs.readFileSync(target)}catch{}}}
await Promise.all([load(),load(),load(),load()]);
let matches=[];
for(let c of cards){
let rows=[];for(let p of items.filter(x=>x.code===c.code&&x.buf)){let err=0,n=0,top=0,k=0;for(let i=0;i<60*84*3;i++){let y=Math.floor(i/180),x=(i%180)/3;if(y>=34&&y<50||y>=4&&y<=9&&x>20&&x<39)continue;let d=Math.abs(c.buf[i]-p.buf[i]);err+=d;n++;if(y<23){top+=d;k++}}
rows.push({file:p.file,err:+(err/n).toFixed(1),top:+(top/k).toFixed(1),info:p.info})}
rows.sort((a,b)=>a.err+a.top-b.err-b.top);if(rows[0])matches.push({id:c.id,set:c.setId,code:c.code,image:c.image,source:c.sourceLabel||c.variantLabel,...rows[0],alts:rows.slice(1,4)})}
fs.writeFileSync('temp/op-found.json',JSON.stringify(matches,null,2));
console.log(items.length,matches.length,Object.entries(Object.groupBy(matches.filter(m=>m.top<38),c=>c.set)).map(([k,v])=>[k,v.length]));
console.log(matches.filter(m=>!/^ST3[78]$/.test(m.set)&&m.top<27).slice(0,20).map(m=>[m.code,m.set,m.file,m.err,m.top]))
