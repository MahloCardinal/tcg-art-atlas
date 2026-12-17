import path from 'node:path';
import {readFile,writeFile,mkdir,rename,unlink} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const defaultFile=fileURLToPath(new URL('./cardmarket-pokemon-bindings.json',import.meta.url));
const validPart=name=>typeof name==='string'&&/^pokemon-bindings\/markets_\d{2,4}\.json$/.test(name);
const json=value=>JSON.stringify(value,null,2)+'\n';
async function atomicJson(file,value){
  const pending=file+'.pending';
  try{await writeFile(pending,json(value));await rename(pending,file);}
  catch(error){await unlink(pending).catch(()=>{});throw error;}
}
export async function loadPokemonBindings(file=defaultFile){
  const manifest=JSON.parse(await readFile(file,'utf8'));
  if(manifest.markets&&!manifest.marketFiles)return manifest;
  const {marketFiles,...metadata}=manifest;
  if(!Array.isArray(marketFiles)||!marketFiles.length||new Set(marketFiles).size!==marketFiles.length||!marketFiles.every(validPart))throw Error('Manifesto associazioni Pokémon non valido');
  const parts=await Promise.all(marketFiles.map(name=>readFile(path.join(path.dirname(file),name),'utf8').then(JSON.parse)));
  const markets={};
  for(const part of parts){
    if(!part||Array.isArray(part)||typeof part!=='object')throw Error('Blocco associazioni Pokémon non valido');
    for(const [id,market]of Object.entries(part)){
      if(!/^[a-zA-Z0-9_-]+$/.test(id)||Object.hasOwn(markets,id))throw Error('Prodotto Pokémon duplicato o non valido: '+id);
      markets[id]=market;
    }
  }
  return{...metadata,markets};
}
export async function savePokemonBindings(table,file=defaultFile,{maxPartBytes=6_000_000}={}){
  if(!table?.markets||!Number.isInteger(maxPartBytes)||maxPartBytes<100)throw Error('Tabella associazioni Pokémon non valida');
  let previous;
  try{previous=JSON.parse(await readFile(file,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
  if(previous?.marketFiles&&!previous.marketFiles.every(validPart))throw Error('Manifesto precedente non valido');
  const directory=path.dirname(file),parts=[];let current={},bytes=4;
  for(const [id,market]of Object.entries(table.markets)){
    if(!/^[a-zA-Z0-9_-]+$/.test(id))throw Error('Prodotto Pokémon non valido: '+id);
    const size=Buffer.byteLength(json({[id]:market}));
    if(size>maxPartBytes)throw Error('Singolo prodotto Pokémon troppo grande: '+id);
    if(bytes+size>maxPartBytes&&Object.keys(current).length){parts.push(current);current={};bytes=4;}
    current[id]=market;bytes+=size;
  }
  if(Object.keys(current).length)parts.push(current);
  if(!parts.length)throw Error('Nessuna associazione Pokémon da salvare');
  await mkdir(path.join(directory,'pokemon-bindings'),{recursive:true});
  const marketFiles=parts.map((_,i)=>'pokemon-bindings/markets_'+String(i+1).padStart(2,'0')+'.json');
  for(let i=0;i<parts.length;i++)await atomicJson(path.join(directory,marketFiles[i]),parts[i]);
  const {markets,marketFiles:ignored,...metadata}=table;
  await atomicJson(file,{...metadata,marketFiles});
  for(const obsolete of previous?.marketFiles||[])if(!marketFiles.includes(obsolete))await unlink(path.join(directory,obsolete));
}
