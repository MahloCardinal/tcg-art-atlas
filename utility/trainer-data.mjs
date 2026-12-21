// Read TCGdex data without executing third-party TypeScript.
import {gunzipSync} from 'node:zlib';
import {readFileSync,writeFileSync} from 'node:fs';
import {loadCatalog} from './catalog.mjs';
const bytes=gunzipSync(readFileSync(process.argv[2]||'temp/tcgdex-trainer.tar.gz'));
const norm=x=>String(x).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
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
  byName.get(key).push({number:parseInt(file.split('/').pop()),set:norm(file.split('/').at(-2)),name,effect});
}
const {cards,products}=await loadCatalog(),sets=new Map(products.filter(p=>p.game==='pokemon').map(p=>[p.id,norm(p.name)]));
// Different English expansion labels in TCGdex. Still require the same trainer and number.
const setAliases=new Map([['megaevolutionbaseset','megaevolution'],['xybaseset','xy'],['svblackstarpromos','svpblackstarpromos']]);
const index={},records=[],unique=new Map();
for(const c of cards){
  if(c.game!=='pokemon'||c.category!=='Trainer')continue;
  const rows=byName.get(norm(c.name))||[];
  const set=sets.get(c.productVersions?.[0]?.productId)||norm(c.setId);
  const exact=rows.filter(r=>r.set===(setAliases.get(set)||set)&&r.number===parseInt(c.number));
  const result={};
  for(const [field,prefix] of [['name','name'],['effect','text']]){
    for(const l of ['en','it','fr']){
      const values=new Set((exact.length?exact:rows).map(r=>r[field][l]).filter(Boolean));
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
  if(!result.nameIt&&!result.nameFr&&!result.text)continue;
  const key=JSON.stringify(result);
  if(!unique.has(key))unique.set(key,records.push(result)-1);
  index[c.id]=unique.get(key);
}
writeFileSync('public/pokemon-trainers.js','// TCGdex cards-database · public/tcgdex-license.txt\nglobalThis.ATLAS_TRAINERS='+JSON.stringify({index,records})+';\n');
console.log(Object.keys(index).length,Object.fromEntries(['nameIt','nameFr','textIt','textFr'].map(k=>[k,Object.values(index).filter(i=>records[i][k]).length])));
