import {download,mergeUsdHistory} from './tcgplayer.mjs';
import fs from 'node:fs';
import {loadCatalog} from './catalog.mjs';
const groups={BASE_SET:604,BASE_SET_2:605,JUNGLE:635,FOSSIL:630,TEAM_ROCKET:1373,gym1:1441,gym2:1440,neo1:1396,'neo2': 1434, 'neo3': 1389, 'neo4': 1444, 'lc': 1374, 'ecard1': 1375, 'cc_aquapolis': 1397, 'cc_skyridge': 1372, 'cc_ex-ruby-sapphire': 1393, 'cc_ex-sandstorm': 1392, 'cc_ex-dragon': 1376, 'cc_ex-team-magma-vs-team-aqua': 1377, 'cc_ex-hidden-legends': 1416, 'cc_ex-firered-leafgreen': 1419, 'cc_ex-team-rocket-returns': 1428, 'cc_ex-deoxys': 1404, 'cc_ex-emerald': 1410, 'cc_ex-unseen-forces': 1398, 'cc_ex-delta-species': 1429, 'cc_ex-legend-maker': 1378, 'cc_ex-holon-phantoms': 1379, 'cc_ex-crystal-guardians': 1395, 'cc_ex-dragon-frontiers': 1411, 'cc_ex-power-keepers': 1383,
 'cc_diamond-pearl':1430,'cc_mysterious-treasures':1368,'cc_secret-wonders':1380,'cc_great-encounters':1405,
 'cc_majestic-dawn':1390,'cc_legends-awakened':1417,'cc_stormfront':1369,
 'cc_platinum':1406,'cc_rising-rivals':1367,'cc_supreme-victors':1384,'cc_arceus':1391,
 'cc_heartgold-soulsilver':1402,'cc_unleashed':1399,'cc_undaunted':1403,'cc_triumphant':1381,'cc_call-of-legends':1415,
 'cc_black-white':1400,'cc_emerging-powers':1424,'cc_noble-victories':1385,
 'cc_next-destinies':1412,'cc_dark-explorers':1386,'cc_dragons-exalted':1394,'cc_boundaries-crossed':1408,
 'cc_plasma-storm':1413,'cc_plasma-freeze':1382,'cc_plasma-blast':1370,'cc_legendary-treasures':1409,
 'cc_xy-base-set':1387,'cc_flashfire':1464,'cc_furious-fists':1481,'cc_phantom-forces':1494,
 'cc_primal-clash':1509,'cc_double-crisis':1525,'cc_roaring-skies':1534,'cc_ancient-origins':1576,
 'cc_breakthrough':1661,'cc_breakpoint':1701,'cc_generations':1728,'cc_fates-collide':1780,'cc_steam-siege':1815,'cc_evolutions':1842};
async function get(path,file){
 if(process.argv.includes('--cached'))return fs.readFileSync('temp/'+file,'utf8');
 return download(path);
}
const stamp=async()=> (await get('last-updated.txt','pkdate.txt')).trim().slice(0,10);
const expand=process.argv.includes('--expand');
const file='utility/pokemon-usd-bindings.json';
const bindings=JSON.parse(fs.readFileSync(file,'utf8'));
const date=await stamp(),quotes={},catalog=expand?await loadCatalog():null;
const previous=JSON.parse(fs.readFileSync('public/pokemon-usd.js','utf8').trim().split('PK_USD=')[1].slice(0,-1));
const selected=new Set(process.argv.slice(2).filter(x=>/^\d+$/.test(x)).map(Number));
const norm=s=>s.replaceAll('♀','f').replaceAll('♂','m').toLowerCase().normalize('NFD').replace(/[^a-z0-9♀♂]/g,'');
for(const [set,id] of Object.entries(groups)){
 const read=async kind=>JSON.parse(await get('tcgplayer/3/'+id+'/'+kind,'pk'+id+kind+'.json')).results;
 if(expand && selected.size && !selected.has(id) && previous.date===date){
  for(const [key,[,group]] of Object.entries(bindings))if(group===id)quotes[key]=previous.quotes[key];
  continue;
 }
 const prices=await read('prices');
 for(const [key,[pid,group,finish]] of Object.entries(bindings)){
   if(group!==id)continue;
   const match=prices.find(p=>p.productId===pid&&p.subTypeName===finish);
   quotes[key]=[pid,match?.marketPrice||null,finish];
  }
 if(!expand || selected.size && !selected.has(id))continue;
 const products=await read('products');
 for(const c of catalog.cards){
  if(bindings[c.id]||c.game!=='pokemon'||c.imageLanguage!=='en'||(c.setId!==set&&!c.productVersions?.some(v=>v.productId===set))||c.variantLabel||c.id.includes('-v-'))continue;
  const hgss=[1402,1399,1403,1381,1415].includes(id);
  const shiny=/^SH(?:[1-9]|1[0-2])$/i.test(c.number);
  const rotom=set==='cc_rising-rivals'&&/^RT[1-6]$/i.test(c.number);
  const expected=(shiny||id===1415&&/^SL\d+$/.test(c.number))?c.name+' (Shiny)'
    :set==='cc_platinum'&&c.number==='126'?c.name+' (Land Forme)'
    :set==='cc_platinum'&&c.number==='127'?c.name+' (Sky Forme)'
    :set==='cc_arceus'&&/^AR[1-9]$/i.test(c.number)?c.name+' ('+c.number+')'
    :set==='cc_rising-rivals'&&['99','100'].includes(c.number)?c.name+' (Special)':c.name;
  const matches=products.filter(p=>{
   const number=p.extendedData.find(x=>x.name==='Number')?.value.split('/')[0];
   if(!number||norm(number.replace(/^0+/,''))!==norm(String(c.number).replace(/^0+/,'')))return false;
   const name=hgss?p.name.replace(/ \((Prime|Top|Bottom|Basic|Special|Red)\)$/i,''):p.name;
   return norm(name.replace(/ - \d+\/\d+$/,'').replace(/ \((?:Holo|Non-Holo|Rare|[0-9]+)\)$/i,''))===norm(expected);
  });
  if(matches.length!==1)continue;
  const pid=matches[0].productId,rows=prices.filter(p=>p.productId===pid);
  const foil=hgss&&(c.name==='Alph Lithograph'||c.rarity==='LEGEND')||c.finishes?.includes('holo')&&(!c.finishes.includes('normal')||/Holo Rare|Ultra Rare/.test(c.rarity));
  const pref=(shiny||rotom)?rows.find(p=>p.subTypeName==='Reverse Holofoil'):rows.find(p=>p.subTypeName===(foil?'Unlimited Holofoil':'Unlimited'))||rows.find(p=>p.subTypeName===(foil?'Holofoil':'Normal'));
  if(!pref)continue;
  bindings[c.id]=[pid,id,pref.subTypeName];
  quotes[c.id]=[pid,pref.marketPrice||null,pref.subTypeName];
 }
}
if(!expand){
 for(const [key,[id,,finish]] of Object.entries(previous.quotes)){
   if(quotes[key]?.[0]!==id||quotes[key]?.[2]!==finish)throw Error('Associazione cambiata '+key);
 }
 for(const key of Object.keys(quotes))if(!previous.quotes[key])delete quotes[key];
}
if(date<previous.date||Object.values(quotes).filter(q=>q[1]>0).length<Object.keys(quotes).length*.85)throw Error('Listino obsoleto o parziale');
if(!Object.keys(quotes).length||date!==await stamp())throw Error('Listino incompleto o modificato');
if(expand)fs.writeFileSync(file,JSON.stringify(bindings,null,2)+'\n');
fs.writeFileSync('public/pokemon-usd.js','globalThis.PK_USD='+JSON.stringify(mergeUsdHistory({date,quotes},previous))+';\n');
console.log(date,Object.keys(quotes).length,Object.values(quotes).filter(q=>q[1]).length);
