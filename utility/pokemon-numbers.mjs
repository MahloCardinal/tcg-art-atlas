import {loadCatalog,saveCatalog} from './catalog.mjs';
import fs from 'node:fs/promises';
const sets={
  CROWN_ZENITH:'swsh12pt5',EXPEDITION:'ecard1',KALOS_STARTER_SET:'xy0',
  SM_BLACK_STAR_PROMOS:'smp',SHINING_LEGENDS:'sm35',HIDDEN_FATES:'sm115',
  DRAGON_MAJESTY:'sm75',CHAMPION_S_PATH:'swsh35',SWSH_BLACK_STAR_PROMOS:'swshp',
  SHINING_FATES:'swsh45',POKEMON_GO:'pgo',SV_BLACK_STAR_PROMOS:'svp',
  SCARLET_VIOLET_151:'sv3pt5',PALDEAN_FATES:'sv4pt5',SHROUDED_FABLE:'sv6pt5',
  BLACK_BOLT:'zsv10pt5',WHITE_FLARE:'rsv10pt5'
};
const cache=new Map();
async function data(id){
  if(cache.has(id))return cache.get(id);
  const file='temp/pkdata/'+id+'.json';
  if(process.argv.includes('--download')){
    await fs.mkdir('temp/pkdata',{recursive:true});
    const path=id==='en'?'sets/en':'cards/en/'+id;
    const r=await fetch('https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master/'+path+'.json');
    if(!r.ok)throw Error(path+' '+r.status);
    await fs.writeFile(file,await r.text());
  }
  const rows=JSON.parse(await fs.readFile(file,'utf8'));
  cache.set(id,rows);
  return rows;
}
const catalog=await loadCatalog(),cards=catalog.cards.filter(c=>c.game==='pokemon');
const english=new Set(cards.filter(c=>c.imageLanguage==='en').map(c=>c.image));
const norm=s=>String(s||'').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
const key=s=>String(s).replace(/^([A-Z]*)0+(?=\d)/,'$1');
// English numbers read directly from the card scans.
const checked=JSON.parse(await fs.readFile(new URL('./pokemon-numbers-checked.json',import.meta.url)));
const pending=[];
let updated=0,confirmed=0;
for(const c of cards){
  if(c.imageLanguage!=='ja')continue;
  const view=c.imageVersions?.find(v=>v.language==='en');
  if(!view||english.has(view.image))continue;
  const [,,folder,file]=view.image.split('/');
  const number=file.split(/[._]/)[0];
  const id=folder==='HIDDEN_FATES'&&number.startsWith('SV')?'sma':
    folder==='CROWN_ZENITH'&&number.startsWith('GG')?'swsh12pt5gg':sets[folder];
  const rows=id?(await data(id)).filter(x=>key(x.number)===key(number)):[];
  const row=rows[0];
  if(!checked[view.image]&&(rows.length!==1||!norm(c.illustrator)||norm(row.artist)!==norm(c.illustrator)||norm(row.name)!==norm(c.name))){
    pending.push([c.id,view.image,c.name,c.illustrator,row?.name,row?.artist]);
    continue;
  }
  const total=id&&(await data('en')).find(s=>s.id===id).printedTotal;
  const prefix={sma:'SV',swsh12pt5gg:'GG'}[id]||'';
  const modern=/^(swsh|sv|[zr]sv|pgo)/.test(id);
  const label=checked[view.image]??(folder.endsWith('_PROMOS')?number:
    (modern?number:row.number)+'/'+prefix+String(total).padStart(modern&&!prefix?3:1,'0'));
  if(view.printedNumber&&view.printedNumber!==label)throw Error(c.id);
  if(!view.printedNumber){view.printedNumber=label;updated++}
  confirmed++;
}
await fs.writeFile('temp/pokemon-numbers.json',JSON.stringify(pending,null,2));
console.log({confirmed,updated,pending:pending.length},pending.slice(0,3));
if(updated&&process.argv.includes('--apply'))await saveCatalog(catalog);
