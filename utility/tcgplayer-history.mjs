// TCGCSV PPMd archives extracted with 7-Zip, preserving YYYY-MM-DD/category/group/prices.
import fs from 'node:fs';
import path from 'node:path';
import {parseUsd,serializeUsd} from './tcgplayer.mjs';
const root=process.argv[2]||'temp/archive';
for(const [game,category,file] of [['pokemon',3,'pokemon-usd-bindings'],['onepiece',68,'optcg/tcg-bindings']]){
  const bindings=JSON.parse(fs.readFileSync('utility/'+file+'.json'));
  const target='public/'+game+'-usd.js', data=parseUsd(fs.readFileSync(target,'utf8'));
  data.history??={};
  for(const date of fs.readdirSync(root).sort()){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>=data.date||Date.parse(data.date)-Date.parse(date)>32*86400000)continue;
    const groups=new Map(),prices={},ambiguous=new Set();
    for(const [key,[id,group,finish]] of Object.entries(bindings)){
      if(data.quotes[key]?.[0]!==id||category===3&&finish!==data.quotes[key][2])throw Error('Associazione diversa '+key);
      if(!groups.has(group)){
        const src=path.join(root,date,String(category),String(group),'prices');
        const rows=fs.existsSync(src)?JSON.parse(fs.readFileSync(src)).results:[];
        groups.set(group,Map.groupBy(rows,row=>row.productId));
      }
      const rows=groups.get(group).get(id)||[];
      const row=category===3?rows.find(r=>r.subTypeName===finish):rows.find(r=>r.subTypeName==='Normal')||(rows.length===1?rows[0]:null);
      if(!Number.isFinite(row?.marketPrice)||row.marketPrice<=0)continue;
      if(prices[id]&&prices[id]!==row.marketPrice)ambiguous.add(id);
      prices[id]=row.marketPrice;
    }
    for(const id of ambiguous)delete prices[id];
    if(Object.keys(prices).length)data.history[date]={...prices,...data.history[date]};
    console.log(game,date,Object.keys(prices).length);
  }
  fs.writeFileSync(target,serializeUsd(data).replace('ATLAS_USD',game==='pokemon'?'PK_USD':'ATLAS_USD')+'\n');
}
