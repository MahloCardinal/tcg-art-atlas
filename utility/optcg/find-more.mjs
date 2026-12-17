import fs from 'node:fs';
import {loadCatalog} from '../catalog.mjs';
const catalog=await loadCatalog(),pending=new Set(JSON.parse(fs.readFileSync('utility/optcg/processed.json')).filter(x=>!x.reference).map(x=>x.id));
const cards=catalog.cards.filter(c=>pending.has(c.id));
fs.mkdirSync('temp/op-src',{recursive:true});
const items=[];
for(const group of [569101,569037,569038,569901,569801,569029,569301]){
  let s=fs.readFileSync('temp/op-'+group+'.html','utf8');
  for(const [,file,info]of s.matchAll(/data-src="\.\.\/images\/cardlist\/card\/([\w-]+\.png[^"]*)"[^]*?<div class="getInfo"><h3>[^<]+<\/h3>([^<]*)/g)){
    const code=file.split(/[._]/)[0];
    if(cards.some(c=>c.code===code))items.push({group,code,info:info.trim(),file:file.split('?')[0],url:'https://en.onepiece-cardgame.com/images/cardlist/card/'+file});
  }
}
for(const group of [24957,24958,24946,17675,3188,23496,24833,24736,24575,24677,24834,24498,23590]){
  for(const p of JSON.parse(fs.readFileSync('temp/op-'+group+'.json')).results){
    let code=p.extendedData.find(x=>x.name==='Number')?.value;
    if(/^DON!!/i.test(p.name))code='DON!!';
    if(!cards.some(c=>c.code===code))continue;
    if(group===17675&&code==='DON!!'&&!/judge|vol\. 2|devil|flame|winner|anniversary|championship|tournament pack/i.test(p.name))continue;
    if(![17675,3188,23496,24957,24958,24946,24575].includes(group)&&code!=='DON!!'&&!/Shamrock/.test(p.name))continue;
    items.push({group,code,info:p.name,file:p.productId+'.jpg',url:'https://tcgplayer-cdn.tcgplayer.com/product/'+p.productId+'_in_1000x1000.jpg'});
  }
}
const unique=Array.from(new Map(items.map(x=>[x.file,x])).values());
fs.writeFileSync('temp/op-index.json',JSON.stringify(unique,null,2));
console.log(Object.entries(Object.groupBy(unique,p=>p.group)).map(([g,v])=>[g,v.length]));
console.log(unique.filter(p=>p.group===569801).map(x=>x.info).filter((x,i,a)=>a.indexOf(x)===i).slice(-20));
console.log(unique[0])

