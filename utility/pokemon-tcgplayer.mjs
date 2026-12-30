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
 'cc_breakthrough':1661,'cc_breakpoint':1701,'cc_generations':1728,'cc_fates-collide':1780,'cc_steam-siege':1815,'cc_evolutions':1842,
 'cc_sun-moon':1863,'cc_guardians-rising':1919,'cc_burning-shadows':1957,'cc_crimson-invasion':2071,
 'cc_ultra-prism':2178,'cc_forbidden-light':2209,'cc_celestial-storm':2278,'cc_lost-thunder':2328,
 'cc_team-up':2377,'cc_unbroken-bonds':2420,'cc_unified-minds':2464,'cc_cosmic-eclipse':2534,
 'cc_shining-legends':2054,'cc_dragon-majesty':2295,'cc_detective-pikachu':2409,'cc_hidden-fates':2480,
 'cc_sword-shield':2585,'cc_rebel-clash':2626,'cc_darkness-ablaze':2675,'cc_champion-s-path':2685,
 'cc_vivid-voltage':2701,'cc_shining-fates':2754,'cc_battle-styles':2765,'cc_chilling-reign':2807,
 'cc_evolving-skies':2848,'cc_celebrations':2867,'cc_fusion-strike':2906,'cc_brilliant-stars':2948,
 'cc_astral-radiance':3040,'cc_pokemon-go':3064,'cc_lost-origin':3118,'cc_silver-tempest':3170,
 'cc_crown-zenith':17688,PROMOS_SUN_MOON:1861,PROMOS_SWORD_SHIELD:2545,
 'cc_scarlet-violet':22873,
 'cc_paldea-evolved':23120,
 'cc_obsidian-flames':23228,
 'cc_paradox-rift':23286,
 'cc_temporal-forces':23381,
 'cc_twilight-masquerade':23473,
 'cc_stellar-crown':23537,
 'cc_surging-sparks':23651,
 'cc_journey-together':24073,
 'cc_destined-rivals':24269,
 'cc_scarlet-violet-151':23237,
 'cc_paldean-fates':23353,
 'cc_shrouded-fable':23529,
 'cc_prismatic-evolutions':23821,
 'cc_black-bolt':24325,
 'cc_white-flare':24326,
 'cc_sv-black-star-promos':22872,
 'cc_scarlet-violet-energies':24382,
 'cc_mega-evolution-base-set':24380,'cc_phantasmal-flames':24448,
 'cc_ascended-heroes':24541,'cc_perfect-order':24587,'cc_chaos-rising':24655,
 'cc_pitch-black':24688,'cc_delta-reign':24831,'cc_me-black-star-promos':24451,
 'cc_30th-celebration':24722,
 'cc_mega-evolution-basic-energy':24461,
 'cc_southern-islands':648,
 'cc_ex-trainer-kit-latias':1543,'cc_ex-trainer-kit-2-minun':1542,
 'cc_dragon-vault':1426,'cc_pokemon-rumble':1433,'cc_kalos-starter-set':1522,'cc_my-first-battle':23330,
 'cc_wizards-black-star-promos':1418,'cc_nintendo-black-star-promos':1423,
 'cc_dp-black-star-promos':1421,'cc_hgss-black-star-promos':1453,'cc_bw-black-star-promos':1407,
 'cc_mcdonald-s-black-white-2011':1401,'cc_mcdonald-s-collection-2012':1427,
 'cc_mcdonald-s-xy-2014':1692,'cc_mcdonald-s-collection-2015':1694,
 'cc_mcdonald-s-collection-2016':3087,'cc_mcdonald-s-sun-moon-2017':2148,
 'cc_mcdonald-s-collection-2018':2364,'cc_mcdonald-s-collection-2019':2555,
 'cc_mcdonald-s-25th-anniversary-2021':2782,'cc_mcdonald-s-match-battle-2022':3150,
 'cc_mcdonald-s-match-battle-2023':23306,'cc_mcdonald-s-collection-2024':24163,
 'cc_mcdonald-s-collection-2026':24938,
 'cc_xy-black-star-promos':1451,
 'cc_pop-series-1':1422,'cc_pop-series-2':1447,'cc_pop-series-3':1442,
 'cc_pop-series-4':1452,'cc_pop-series-5':1439,'cc_pop-series-6':1432,
 'cc_pop-series-7':1414,'cc_pop-series-8':1450,'cc_pop-series-9':1446};
const subgroups=[
 ['cc_generations',1729,'RC'],['cc_legendary-treasures',1465,'RC'],
 ['cc_hidden-fates',2594,'SV'],['cc_shining-fates',2781,'SV'],
 ['cc_brilliant-stars',3020,'TG'],['cc_astral-radiance',3068,'TG'],
 ['cc_lost-origin',3172,'TG'],['cc_silver-tempest',17674,'TG'],['cc_crown-zenith',17689,'GG'],
 ['alternate',1938],['league',1539]
];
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
const numberKey=value=>norm(String(value)).replace(/^([a-z]*)0+(?=\d)/,'$1');
const suffixSets=new Set(Object.keys(groups).filter(set=>set.startsWith('cc_')&&groups[set]>=1863&&groups[set]<=2534));
function matchesStamp(c,p){
 const label=c.variantLabel||'';
 if(c.number==='152a'&&c.setId==='cc_team-up')return p.productId===211520; // Oceania Staff
 if(c.number==='121a'&&c.setId==='cc_guardians-rising')
   return p.productId===(/staff/i.test(label)?247303:/oceania/i.test(label)?247302:247301);
 if(/\[Staff\]/i.test(p.name)!==/staff/i.test(label))return false;
 const place=p.name.match(/\[(\d)(?:st|nd|rd|th) Place\]/i)?.[1];
 if(place&&place!==(label.match(/(\d)(?:st|nd|rd|th) Place/i)?.[1]||'1'))return false;
 return !label||/staff|place/i.test(label);
}
// Manually reviewed prints (e.g. stamped, Jumbo) can belong to additional groups.
const feeds=[...Object.entries(groups),...subgroups];
const known=new Set(feeds.map(([,id])=>id));
const byGroup=new Map();
for(const [key,[pid,id,finish]] of Object.entries(bindings)){
 if(!byGroup.has(id))byGroup.set(id,[]);
 byGroup.get(id).push({key,pid,finish});
}
for(const [,id] of Object.values(bindings)){
 if(!known.has(id)){known.add(id);feeds.push([null,id])}
}
for(const [set,id,prefix] of feeds){
 const read=async kind=>JSON.parse(await get('tcgplayer/3/'+id+'/'+kind,'pk'+id+kind+'.json')).results;
 const linked=byGroup.get(id)||[];
 if(!expand&&!linked.length)continue;
 if(expand && selected.size && !selected.has(id) && previous.date===date &&
    linked.every(({key,pid,finish})=>previous.quotes[key]?.[0]===pid&&previous.quotes[key]?.[2]===finish)){
  for(const {key} of linked)quotes[key]=previous.quotes[key];
  continue;
 }
 const prices=await read('prices');
 const finishes=new Map();
 for(const row of prices){
   if(!finishes.has(row.productId))finishes.set(row.productId,[]);
   finishes.get(row.productId).push(row);
 }
 for(const {key,pid,finish} of linked){
   // A verified, separately stamped product can predate its first price row.
   // For those links an empty finish accepts only a single unambiguous quote.
   const available=finishes.get(pid)||[];
   const match=finish?available.find(p=>p.subTypeName===finish):available.length===1?available[0]:null;
   quotes[key]=[pid,match?.marketPrice||null,finish];
 }
 if(!expand || !set || selected.size && !selected.has(id))continue;
 const products=await read('products');
 const legacyPromo=[1418,1423,1421,1453,1407,1451].includes(id);
 const exclusiveFinish=legacyPromo||set?.startsWith('cc_mcdonald-s-')||[648,1728,1729,1465,1525,1426,1433,1522].includes(id);
 const byNumber=Object.groupBy(products,p=>numberKey(p.extendedData.find(x=>x.name==='Number')?.value.split('/')[0]||''));
 for(const c of catalog.cards){
  if(bindings[c.id]||c.game!=='pokemon'||c.imageLanguage!=='en')continue;
  const alternate=id===1938||id===1539;
  const promo=[1451,1861,2545,22872,24451].includes(id);
  const cover=String(c.number).match(/^(SM|SWSH|XY|DP|HGSS|BW|RC)?0*1$/)&&norm(c.variantLabel||'')===norm((c.productVersions?.[0]?.productId||'').replace(/^cc_/,''));
  const uniqueNumber=promo||cover;
  const source=c.productVersions?.[0]?.productId||c.setId;
  if(alternate){
    if(!suffixSets.has(source)||!/^\d+[ab]$/i.test(c.number))continue;
    if(id===1938&&c.variantLabel)continue;
  }else{
    const anniversaryEnergy=id===24461&&source==='cc_30th-celebration'&&/^Basic .+ Energy$/.test(c.name);
    const pairedDeck=id===1543&&source==='cc_ex-trainer-kit-latios'||id===1542&&source==='cc_ex-trainer-kit-2-plusle';
    if((!anniversaryEnergy&&!pairedDeck&&c.setId!==set&&!c.productVersions?.some(v=>v.productId===set))||(c.variantLabel&&!cover)||c.id.includes('-v-'))continue;
    if((String(c.number).match(/^(SV|GG|TG|RC)\d/i)?.[1]||'')!==(prefix||''))continue;
  }
  const sm=id>=1863&&id<=2534;
  const modern=alternate||promo||id>=1861;
  const energy=modern&&(!c.number||/unnumbered$/i.test(c.number))&&/ Energy\b/.test(c.name);
  const hgss=[1402,1399,1403,1381,1415].includes(id);
  const shiny=/^SH(?:[1-9]|1[0-2])$/i.test(c.number);
  const rotom=set==='cc_rising-rivals'&&/^RT[1-6]$/i.test(c.number);
  const charm=sm&&/^Fairy Charm /.test(c.name)&&({Grass:'G',Psychic:'P',Fighting:'F',Dragon:'O',Lightning:'L'})[c.name.slice(12)];
  const expected=charm?'Fairy Charm '+charm:(shiny||id===1415&&/^SL\d+$/.test(c.number))?c.name+' (Shiny)'
    :set==='cc_platinum'&&c.number==='126'?c.name+' (Land Forme)'
    :set==='cc_platinum'&&c.number==='127'?c.name+' (Sky Forme)'
    :set==='cc_arceus'&&/^AR[1-9]$/i.test(c.number)?c.name+' ('+c.number+')'
    :set==='cc_rising-rivals'&&['99','100'].includes(c.number)?c.name+' (Special)':c.name;
  const candidates=id===1418?(byNumber[numberKey(c.number)]||[]).filter(p=>p.extendedData.find(x=>x.name==='Number')?.value.endsWith('/53'))
    :id===1423?(byNumber[numberKey(c.number)]||[]).filter(p=>/^\d{3}$/.test(p.extendedData.find(x=>x.name==='Number')?.value))
    :id===23330?products.filter(p=>norm(p.name.replace(/ \(Blue Border\)$/,''))===norm(c.name))
    :energy?products:byNumber[numberKey(c.number)]||[];
  if(id===23330&&candidates.length!==1)continue;
  if(legacyPromo&&candidates.length!==1)continue;
  const matches=candidates.filter(p=>{
   const number=p.extendedData.find(x=>x.name==='Number')?.value.split('/')[0];
   if(id===23330)return p.name===c.name;
   if(energy)return !number&&norm(p.name)===norm(c.name+(id===1863?' (2017 Unnumbered)':''));
   if(!number||numberKey(number)!==numberKey(c.number))return false;
   if(id===1398&&c.name==='Unown')return number===c.number&&p.name==='Unown ('+c.number+')';
   if(id===1397||id===1372){
    const title=p.name.replace(/ \(H?\d+[ab]?\)$/i,'');
    return norm(title)===norm(c.name.replace('α','Alpha').replace('β','Beta').replace('γ','Gamma').replace('δ','Delta'));
   }
   if(id===1542||id===1543){
    const deck=source.split('-').at(-1);
    const tag=p.name.match(/ \((Latias|Latios|Plusle|Minun)\)$/);
    return tag?tag[1].toLowerCase()===deck&&norm(p.name.slice(0,-tag[0].length))===norm(c.name):norm(p.name)===norm(c.name);
   }
   if([1413,1382,1370,1409,1509,1534,1576,1780,1408,1412,1394,1386,1464,1661,1494,1701,1387,1481,1815,1842].includes(id)){
    const title=p.name.replace(/ \(\d+(?: Full Art| Secret Rare| Delta| Full Art Secret Rare)?\)$/i,'')
      .replace(/ \((?:Team Plasma|Full Art|Secret|Alpha|Omega|Shiny Full Art)\)$/i,'').replace(/ - \d+\/\d+$/,'');
    if(norm(title)===norm(c.name))return true;
   }
   if(id===1423)return norm(p.name.replace(/ - \d{3} \([^)]+\)$/,'').replace(' (Delta Species)',''))===norm(c.name);
   if(id===1418)return norm(p.name.replace(/ \((?:\d+|Movie Promo|SNAP Promo|Rocket's Secret Machine|JR East Stamp Rally)\)$/,''))===norm(c.name);
   if(legacyPromo)return norm(p.name.replace(/ - (?:XY|BW|HGSS|DP)?\d+[a-z]?$/i,''))===norm(c.name);
   if(prefix==='RC')return norm(p.name.replace(/ \(Full Art\)$/,''))===norm(c.name);
   if(id===24722){
    // Basic Energies reuse numbers from the main set. Keep the printed denominator.
    const printed=p.extendedData.find(x=>x.name==='Number').value;
    if(/^[RGB]$/.test(c.number))return c.name==='Mew'&&p.name==='Mew - '+c.number+'/RGB';
    if(!printed.endsWith('/128'))return false;
   }
   if(id===24461){
    const suffix=source==='cc_30th-celebration'?' (30th Celebration)':'';
    return p.name===c.name+' - '+String(c.number).padStart(3,'0')+suffix;
   }
   if([1411,1379,1429,1395,1383,1439,1428,1404,1398,1378].includes(id)){
    const title=p.name.replace(/ - \d+\/\d+/,'');
    if(c.name==='δ Rainbow Energy')return title==='Delta Rainbow Energy';
    if(id===1429&&c.name==='Ditto')return /^Ditto( \((Bulbasaur|Charmander|Mr\. Mime|Pikachu|Squirtle|Geodude)\))?$/.test(title);
    if(/^(Darkness|Metal) Energy$/.test(c.name)&&title===c.name+' (Special)')return true;
    if(/[δ☆]/.test(c.name)){
     const named=title.replace(/ \(Delta Species(?: - (Attack|Defense|Normal|Speed) Forme)?\)$/,' δ');
     return named===c.name.replace('☆','Star');
    }
   }
   if(id===1539&&!matchesStamp(c,p))return false;
   if(alternate)return norm(p.name.split(' - ')[0].replace(' (Pokemon League)',''))===norm(c.name);
   if(id>=22872){
     // Only remove descriptions of the standard print. Staff, Winner and pattern editions remain distinct.
     const base=p.name.replace(/ \[Professor \w+\]/,'').replace(/ \((?:Prerelease|Cosmos? Holo|World Championships? 20\d\d|Illustration Contest 2024)\)$/,'');
     return norm(base.replace(/(?: - ?| )\d+(?:\/\d+)?$/,''))===norm(c.name);
   }
   if(promo)return norm(p.name.replace(/ - (?:SM|SWSH|XY)\d+[a-z]?(?: \((?:Prerelease|Let's Play, Eevee!|Cosmos Holo|Holiday Calendar)\))?$/i,''))===norm(c.name);
   // Sun & Moon full arts and secrets have their own collector numbers.
   // Preserve alternate letter suffixes and require an unambiguous product.
   const name=modern?p.name
     .replace(/ \((?:SV)?\d+\)$/i,'')
     .replace(/ \[(?:Professor \w+|Cyrus|Lysandre)\]/,'')
     .replace(/^(Horror|Speed|Heat|Hiding|Powerful) ([PLRDC]) Energy$/,(_,type,symbol)=>type+' '+({P:'Psychic',L:'Lightning',R:'Fire',D:'Darkness',C:'Colorless'})[symbol]+' Energy')
     .replace(/ \((?:Holo Common|Holo Uncommon|Holo Rare|Secret Shining|Alternate Art Secret|Full Art|Secret Rare|Secret|Alternate Full Art|Alternate Art|Rainbow Rare)\)$/i,'').replace(/ Prism Star$/i,' ◇'):hgss?p.name.replace(/ \((Prime|Top|Bottom|Basic|Special|Red)\)$/i,''):p.name;
   return norm(name.replace(/ - \d+\/\d+$/,'').replace(/ \((?:Holo|Non-Holo|Rare|[0-9]+)\)$/i,''))===norm(expected);
  });
  if(matches.length!==1)continue;
  const pid=matches[0].productId,rows=finishes.get(pid)||[];
  const foil=hgss&&(c.name==='Alph Lithograph'||c.rarity==='LEGEND')||c.finishes?.includes('holo')&&(!c.finishes.includes('normal')||/Holo Rare|Ultra Rare/.test(c.rarity));
  const pref=(shiny||rotom||id===1539)?rows.find(p=>p.subTypeName==='Reverse Holofoil'):rows.find(p=>p.subTypeName===(foil?'Unlimited Holofoil':'Unlimited'))||rows.find(p=>p.subTypeName===(foil?'Holofoil':'Normal'));
  // The Oceania Staff promo has a product page but no quoted finish in the feed.
  const standardHolo=id>=22872&&rows.some(r=>r.subTypeName==='Holofoil')&&rows.every(r=>['Holofoil','Reverse Holofoil'].includes(r.subTypeName));
  // Some older imports use "normal" even when the only printing is foil.
  const onlyFinish=exclusiveFinish&&rows.length===1&&(rows[0].subTypeName==='Holofoil'||id===648&&rows[0].subTypeName==='Reverse Holofoil');
  const price=pref||(onlyFinish?rows[0]:null)||(standardHolo?rows.find(r=>r.subTypeName==='Holofoil'):null)||(pid===211520?{subTypeName:'Reverse Holofoil'}:null)||(modern&&rows.length===1&&rows[0].subTypeName==='Holofoil'&&(uniqueNumber||c.finishes?.includes('holo'))?rows[0]:null);
  if(!price)continue;
  if((id===24451||id===24541)&&price.subTypeName==='Holofoil'&&!c.finishes?.includes('holo'))continue;
  bindings[c.id]=[pid,id,price.subTypeName];
  quotes[c.id]=[pid,price.marketPrice||null,price.subTypeName];
 }
}
if(!expand){
 for(const [key,[id,,finish]] of Object.entries(previous.quotes)){
   if(quotes[key]?.[0]!==id||quotes[key]?.[2]!==finish)throw Error('Associazione cambiata '+key);
 }
 for(const key of Object.keys(quotes))if(!previous.quotes[key])delete quotes[key];
}
if(Object.keys(quotes).length!==Object.keys(bindings).length)throw Error('Associazioni TCGplayer mancanti nel listino');
if(date<previous.date||Object.values(quotes).filter(q=>q[1]>0).length<Object.keys(quotes).length*.85)throw Error('Listino obsoleto o parziale');
if(!Object.keys(quotes).length||date!==await stamp())throw Error('Listino incompleto o modificato');
if(expand)fs.writeFileSync(file,JSON.stringify(bindings,null,2)+'\n');
fs.writeFileSync('public/pokemon-usd.js','globalThis.PK_USD='+JSON.stringify(mergeUsdHistory({date,quotes},previous))+';\n');
console.log(date,Object.keys(quotes).length,Object.values(quotes).filter(q=>q[1]).length);
