import path from 'node:path';
import {readFile,writeFile,mkdir,readdir,unlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const site=fileURLToPath(new URL('../public/',import.meta.url));
const prefix='globalThis.TCG_ART_ATLAS_CATALOG=';
export const chunkPrefix=key=>`(globalThis.TCG_CATALOG_CHUNKS ||= {})[${JSON.stringify(key)}]=`;
const digest=value=>createHash('sha256').update(value).digest('hex').slice(0,16);
export async function loadCatalog(directory=site){
  const raw=(await readFile(path.join(directory,'catalog.js'),'utf8')).trim();
  if(!raw.startsWith(prefix)||!raw.endsWith(';'))throw Error('Catalogo locale non valido');
  const data=JSON.parse(raw.slice(prefix.length,-1));
  if(!data.cardFiles)return data;
  const chunks=await Promise.all(data.cardFiles.map(async file=>{
    if(!/^data\/(pokemon|onepiece)_\d+_[a-f0-9]{16}\.js$/.test(file.file)||!['pokemon','onepiece'].includes(file.game))throw Error('Blocco catalogo non valido');
    const raw=(await readFile(path.join(directory,file.file),'utf8')).trim(),start=chunkPrefix(file.key);
    if(!raw.startsWith(start)||!raw.endsWith(';'))throw Error('Formato blocco catalogo non valido');
    const json=raw.slice(start.length,-1),cards=JSON.parse(json);
    if(digest(json)!==file.key||cards.length!==file.count||cards.some(card=>card.game!==file.game))throw Error('Contenuto blocco catalogo non valido');
    return cards;
  }));
  const {cardFiles,collectionIndex,homeImages,...catalog}=data;
  if (collectionIndex) {
    if (!/^data\/collection_[a-f0-9]{16}\.js$/.test(collectionIndex.file)) throw Error('Indice della collezione non valido');
    const raw=(await readFile(path.join(directory,collectionIndex.file),'utf8')).trim(),start=chunkPrefix(collectionIndex.key);
    if (!raw.startsWith(start)||!raw.endsWith(';')) throw Error('Formato indice della collezione non valido');
    const json=raw.slice(start.length,-1), locations=JSON.parse(json);
    if (digest(json)!==collectionIndex.key || locations.length!==chunks.length ||
        locations.some((ids,index)=>ids.length!==chunks[index].length||ids.some((id,row)=>id!==chunks[index][row].id))) throw Error('Indice della collezione incoerente con il catalogo');
  }
  return {...catalog,cards:chunks.flat()};
}
export async function saveCatalog(catalog,directory=site,{maxBytes=3_000_000}={}){
  if(!Array.isArray(catalog.cards)||maxBytes<1000)throw Error('Catalogo non valido');
  const chunks=[],parts=[];let game,bytes=2;
  const flush=()=>{if(parts.length){chunks.push({game,json:'['+parts.join(',')+']',count:parts.length});parts.length=0;bytes=2;}};
  for(const card of catalog.cards){
    if(!['pokemon','onepiece'].includes(card.game))throw Error('Gioco non valido');
    const json=JSON.stringify(card),size=Buffer.byteLength(json)+1;
    if(parts.length&&(game!==card.game||bytes+size>maxBytes))flush();
    game=card.game;parts.push(json);bytes+=size;
  }
  flush();await mkdir(path.join(directory,'data'),{recursive:true});
  const counters={},cardFiles=[],cardLocations=[];
  for(const chunk of chunks){
    const key=digest(chunk.json),file=`data/${chunk.game}_${String(counters[chunk.game]=(counters[chunk.game]||0)+1).padStart(2,'0')}_${key}.js`;
    await writeFile(path.join(directory,file),chunkPrefix(key)+chunk.json+';\n');
    const records=JSON.parse(chunk.json);
    cardLocations.push(records.map(card=>card.id));
    cardFiles.push({game:chunk.game,file,key,count:chunk.count,
      sets:[...new Set(records.flatMap(c=>c.setIds||[c.setId]))],
      groups:[...new Set(records.map(c=>c.game+':'+(c.game==='pokemon'?c.artworkGroup||c.code:c.category==='DON!!'?c.artworkGroup||c.id:c.code)))]});
  }
  const {cards,cardFiles:oldFiles,homeImages:oldImages,collectionIndex:oldIndex,...metadata}=catalog;
  const locations=JSON.stringify(cardLocations),indexKey=digest(locations);
  const collectionIndex={key:indexKey,file:`data/collection_${indexKey}.js`};
  await writeFile(path.join(directory,collectionIndex.file),chunkPrefix(indexKey)+locations+';\n');
  const homeImages=Object.fromEntries(['pokemon','onepiece'].map(game=>{
    const seen=new Set(),images=[];
    for(const card of cards.filter(card=>card.game===game&&!card.isAlternative).sort((a,b)=>(b.releaseDate||'').localeCompare(a.releaseDate||''))){
      const key=card.artworkGroup||card.code;if(seen.has(key))continue;seen.add(key);
      images.push({image:card.image,...(card.imageRevision?{revision:card.imageRevision}:{})});if(images.length===8)break;
    }
    return [game,images];
  }));
  await writeFile(path.join(directory,'catalog.js'),prefix+JSON.stringify({...metadata,cards:[],cardFiles,collectionIndex,homeImages})+';\n');
  const retained=new Set([...cardFiles,collectionIndex].map(file=>path.basename(file.file)));
  for(const name of await readdir(path.join(directory,'data')))if(/^(?:(?:pokemon|onepiece)_\d+|collection)_[a-f0-9]{16}\.js$/.test(name)&&!retained.has(name))await unlink(path.join(directory,'data',name));
  return cardFiles;
}
