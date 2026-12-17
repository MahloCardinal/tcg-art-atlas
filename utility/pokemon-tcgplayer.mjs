import fs from 'node:fs';
import {loadCatalog} from './catalog.mjs';
const groups={BASE_SET:604,BASE_SET_2:605,JUNGLE:635,FOSSIL:630,TEAM_ROCKET:1373,gym1:1441,gym2:1440,neo1:1396,'neo2': 1434, 'neo3': 1389, 'neo4': 1444, 'lc': 1374, 'ecard1': 1375, 'cc_aquapolis': 1397, 'cc_skyridge': 1372, 'cc_ex-ruby-sapphire': 1393, 'cc_ex-sandstorm': 1392, 'cc_ex-dragon': 1376, 'cc_ex-team-magma-vs-team-aqua': 1377, 'cc_ex-hidden-legends': 1416, 'cc_ex-firered-leafgreen': 1419, 'cc_ex-team-rocket-returns': 1428, 'cc_ex-deoxys': 1404, 'cc_ex-emerald': 1410, 'cc_ex-unseen-forces': 1398, 'cc_ex-delta-species': 1429, 'cc_ex-legend-maker': 1378, 'cc_ex-holon-phantoms': 1379, 'cc_ex-crystal-guardians': 1395, 'cc_ex-dragon-frontiers': 1411, 'cc_ex-power-keepers': 1383};
async function get(path,file){
 if(process.argv.includes('--cached'))return fs.readFileSync('temp/'+file,'utf8');
 const r=await fetch('https://tcgcsv.com/'+path,{signal:AbortSignal.timeout(30000)});
 if(!r.ok)throw Error(path+' '+r.status);
 return r.text();
}
const stamp=async()=> (await get('last-updated.txt','pkdate.txt')).trim().slice(0,10);
const expand=process.argv.includes('--expand');
const file='utility/pokemon-usd-bindings.json';
const bindings=expand?{}:JSON.parse(fs.readFileSync(file,'utf8'));
const date=await stamp(),quotes={},catalog=expand?await loadCatalog():null;
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[^a-z0-9♀♂]/g,'');
for(const [set,id] of Object.entries(groups)){
 const read=async kind=>JSON.parse(await get('tcgplayer/3/'+id+'/'+kind,'pk'+id+kind+'.json')).results;
 const prices=await read('prices');
 if(!expand){
  for(const [key,[pid,group,finish]] of Object.entries(bindings)){
   if(group!==id)continue;
   const match=prices.find(p=>p.productId===pid&&p.subTypeName===finish);
   quotes[key]=[pid,match?.marketPrice||null,finish];
  }
  continue;
 }
 const products=await read('products');
 for(const c of catalog.cards){
  if(c.game!=='pokemon'||c.imageLanguage!=='en'||c.setId!==set)continue;
  const matches=products.filter(p=>Number(p.extendedData.find(x=>x.name==='Number')?.value.split('/')[0])===Number(c.number)&&norm(p.name.replace(/ - \d+\/\d+$/,'').replace(/ \((?:Holo|Non-Holo|Rare|[0-9]+)\)$/i,''))===norm(c.name));
  if(matches.length!==1)continue;
  const pid=matches[0].productId,rows=prices.filter(p=>p.productId===pid);
  const foil=c.finishes?.includes('holo');
  const pref=rows.find(p=>p.subTypeName===(foil?'Unlimited Holofoil':'Unlimited'))||rows.find(p=>p.subTypeName===(foil?'Holofoil':'Normal'));
  bindings[c.id]=[pid,id,pref?.subTypeName||''];
  quotes[c.id]=[pid,pref?.marketPrice||null,pref?.subTypeName||''];
 }
}
const previous=JSON.parse(fs.readFileSync('public/pokemon-usd.js','utf8').trim().split('PK_USD=')[1].slice(0,-1));
if(!process.argv.includes('--expand')){
 for(const [key,[id,,finish]] of Object.entries(previous.quotes)){
   if(quotes[key]?.[0]!==id||quotes[key]?.[2]!==finish)throw Error('Associazione cambiata '+key);
 }
 for(const key of Object.keys(quotes))if(!previous.quotes[key])delete quotes[key];
}
if(date<previous.date||Object.values(quotes).filter(q=>q[1]>0).length<Object.keys(quotes).length*.85)throw Error('Listino obsoleto o parziale');
if(!Object.keys(quotes).length||date!==await stamp())throw Error('Listino incompleto o modificato');
if(expand)fs.writeFileSync(file,JSON.stringify(bindings,null,2)+'\n');
fs.writeFileSync('public/pokemon-usd.js','globalThis.PK_USD='+JSON.stringify({date,quotes})+';\n');
console.log(date,Object.keys(quotes).length,Object.values(quotes).filter(q=>q[1]).length);
