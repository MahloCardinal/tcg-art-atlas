// Read TCGdex data without executing third-party TypeScript.
import {gunzipSync} from 'node:zlib';
import {readFileSync,writeFileSync} from 'node:fs';
import {loadCatalog} from './catalog.mjs';
const bytes=gunzipSync(readFileSync(process.argv[2]||'temp/tcgdex-trainer.tar.gz'));
const norm=x=>String(x).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
// Keep subset prefixes and suffixes distinct (TG23, GG57, XY33, 152a).
const numberKey=value=>String(value).toUpperCase().replace(/^([A-Z]*)0+(?=\d)/,'$1');
const editorial=JSON.parse(readFileSync(new URL('./trainer-translations.json',import.meta.url),'utf8'));
const effects=new Map(editorial.effects.map(row=>[row.text,row]));
if(effects.size!==editorial.effects.length)throw Error('Effetti Allenatore duplicati');
const byName=new Map();
for(let i=0;i+512<=bytes.length;){
  const file=bytes.toString('utf8',i,i+100).split('\0')[0];
  const size=parseInt(bytes.toString('ascii',i+124,i+136),8)||0;
  const start=i+512;i=start+Math.ceil(size/512)*512;
  if(!file.includes('/data/')||!file.endsWith('.ts'))continue;
  const src=bytes.toString('utf8',start,start+size);
  if(!/category:\s*["']Trainer["']/.test(src))continue;
  const field=k=>{
    const block=src.split(new RegExp('\\b'+k+':\\s*\\{'))[1]?.split(/\n\s*\}/)[0]||'';
    const result={};
    for(const [,lang,str] of block.matchAll(/^\s*(en|it|fr):\s*("(?:\\.|[^"\\])*")/gm)){
      try{result[lang]=JSON.parse(str)}catch{}
    }
    return result;
  };
  const name=field('name'),effect=field('effect');
  if(!name.en)continue;
  const key=norm(name.en);
  if(!byName.has(key))byName.set(key,[]);
  byName.get(key).push({number:numberKey(file.split('/').pop().slice(0,-3)),set:norm(file.split('/').at(-2)),name,effect});
}
const {cards,products}=await loadCatalog(),sets=new Map(products.filter(p=>p.game==='pokemon').map(p=>[p.id,norm(p.name)]));
// Different English expansion labels in TCGdex. Still require the same trainer and number.
const setAliases=new Map([['scarletviolet151','151'],['megaevolutionbaseset','megaevolution'],['xybaseset','xy'],['svblackstarpromos','svpblackstarpromos']]);
for(const name of ['teammagmavsteamaqua','fireredleafgreen','crystalguardians','rubysapphire','unseenforces','powerkeepers','deltaspecies','dragonfrontiers','teamrocketreturns','emerald','deoxys','hiddenlegends','legendmaker','holonphantoms','sandstorm','dragon'])setAliases.set('ex'+name,name);
const namedPrints=[...byName.values()].flat().filter(r=>/^(Professor's Research|Boss's Orders) \(.+\)$/i.test(r.name.en));
const index={},records=[],unique=new Map();
// Catalog titles sometimes omit the printed equipment designation.
const aliases=new Map([
  ['Thought Wave Machine',"Thought Wave Machine (Rocket's Secret Machine)"],
  ['Rapid Strike Scroll of Skies','Rapid Strike Scroll of the Skies'],
  ...['Target Whistle','Battle Compressor','Robo Substitute'].map(n=>[n,n+' Team Flare Gear']),
  ...['Jamming Net','Head Ringer'].map(n=>[n,n+' Team Flare Hyper Gear'])
]);
for(const c of cards){
  if(c.game!=='pokemon'||c.category!=='Trainer')continue;
  if(editorial.reprints?.[c.id])continue;
  const title=c.id==='pk-BASE_SET_2-102'?'Impostor Professor Oak':aliases.get(c.name)||c.name;
  const candidates=byName.get(norm(title))||[];
  // The Prism Star symbol is significant even though norm removes punctuation.
  const rows=candidates.filter(r=>r.name.en.includes('◇')===title.includes('◇'));
  const set=sets.get(c.productVersions?.[0]?.productId)||norm(c.setId);
  const number=numberKey(c.number);
  const subset={TG:"trainergallery",GG:"galariangallery",SV:"shinyvault",RC:"radiantcollection"}[number.match(/^[A-Z]+/)?.[0]];
  const sourceSet=c.id==='pk-cc_me-black-star-promos-028'?'mepblackstarpromos':
    subset && rows.some(r=>r.set===set+subset && r.number===number) ? set+subset : setAliases.get(set) || set;
  let exact=rows.filter(r=>r.set===sourceSet&&r.number===number);
  // Alternate lettered prints reuse the base rules in the same expansion.
  if(!exact.length && /^\d+[AB]$/.test(number))exact=rows.filter(r=>r.set===sourceSet&&r.number===number.slice(0,-1));
  if(!exact.length && c.imageLanguage==='en')exact=namedPrints.filter(r=>r.set===sourceSet&&r.number===number&&r.name.en.startsWith(c.name+' ('));
  const result={};
  for(const [field,prefix] of [['name','name'],['effect','text']]){
    for(const l of ['en','it','fr']){
      const values=new Set((exact.length?exact:rows).map(r=>r[field][l]).filter(Boolean));
      if(field==='name' && !values.size)for(const row of rows)if(row.name[l])values.add(row.name[l]);
      if(values.size===1&&(field==='name'||exact.length))result[prefix+(l==='en'?'':l==='it'?'It':'Fr')]=[...values][0];
    }
  }
  // Reprints can fill translation gaps only when their original wording matches.
  if(result.text){
    const wording=value=>value.trim().replace(/\s+/g,' ');
    const same=rows.filter(r=>r.effect.en && wording(r.effect.en)===wording(result.text));
    for(const [language,suffix] of [['it','It'],['fr','Fr']]){
      for(const [field,prefix] of [['name','name'],['effect','text']]){
        const key=prefix+suffix;
        if(result[key])continue;
        const alternatives=new Set(same.map(r=>r[field][language]).filter(Boolean));
        if(alternatives.size===1)result[key]=[...alternatives][0];
      }
    }
  }
  // Editorial fallbacks never overwrite localized source text. Match the entire rule.
  const localTitle=editorial.titlesIt[c.id];
  if(localTitle){
    if(localTitle.en!==c.name)throw Error('Verificare il titolo della stampa '+c.id);
    result.nameIt??=localTitle.name;
  }
  const label=Object.hasOwn(editorial.names,c.name)?editorial.names[c.name]:null;
  const rule=effects.get(result.text);
  for(const [language,suffix] of [['it','It'],['fr','Fr']]){
    if(label?.[language])result['name'+suffix]??=label[language];
    if(rule?.['text'+suffix])result['text'+suffix]??=rule['text'+suffix];
  }
  if(c.id==='pk-BASE_SET_2-102')result.name=c.name;
  const print=editorial.prints[c.id];
  if(print){
    if(print.source!==c.image || (result.text && norm(result.text)!==norm(print.text)))
      throw Error('Ricontrollare la scansione '+c.id);
    for(const field of ['text','textIt','textFr'])result[field]=print[field];
  }
  const scan=editorial.scansIt[c.id];
  if(scan){
    if(result.text!==scan.text)throw Error('Testo originale cambiato per '+c.id);
    result.textIt=scan.textIt;
    if(scan.nameIt)result.nameIt=scan.nameIt;
  }
  // Some TCGdex paragraphs are concatenated without the separating space.
  for(const key of ['text','textIt','textFr']){
    if(result[key])result[key]=result[key].replace(/([a-zà-ÿ]{3,}\.)(?=[A-Z][a-zà-ÿ])/gu,'$1 ');
  }
  if(!result.nameIt&&!result.nameFr&&!result.text)continue;
  const key=JSON.stringify(result);
  if(!unique.has(key))unique.set(key,records.push(result)-1);
  index[c.id]=unique.get(key);
}
// Keep a verified Japanese reprint aligned with its translated rules, even if the source is loaded later.
const reprints=Object.entries(editorial.reprints||{});
if(reprints.length){
  const trainers=new Map(cards.filter(c=>c.game==='pokemon'&&c.category==='Trainer').map(c=>[c.id,c]));
  for(const [id,{reference,source}] of reprints){
    const print=trainers.get(id),original=records[index[reference]];
    if(print?.imageLanguage!=='ja'||print.name!==trainers.get(reference)?.name||!original?.text||!source)
      throw Error('Ristampa Allenatore da verificare '+id);
    index[id]=index[reference];
  }
}
for(const [id,print] of Object.entries(editorial.prints)){
  if(!print.reference)continue;
  const original=records[index[print.reference]];
  if(!original || ['text','textIt','textFr'].some(field=>original[field]!==print[field]))
    throw Error('Ristampa non allineata alla fonte '+id);
}
writeFileSync('public/pokemon-trainers.js','// TCGdex cards-database · public/tcgdex-license.txt\nglobalThis.ATLAS_TRAINERS='+JSON.stringify({index,records})+';\n');
console.log(Object.keys(index).length,Object.fromEntries(['nameIt','nameFr','textIt','textFr'].map(k=>[k,Object.values(index).filter(i=>records[i][k]).length])));
