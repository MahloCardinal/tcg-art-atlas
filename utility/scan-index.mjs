import {loadCatalog} from './catalog.mjs';
import {writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const sharp=createRequire(new URL('./optcg/package.json',import.meta.url))('sharp');
import {imageKey,signature,recordSize} from '../public/scan/features.js';

sharp.cache(false);
sharp.concurrency(1);
const {cards}=await loadCatalog();
const games=['onepiece','pokemon'];
const requested=new Set(process.argv.slice(2));
for(const name of requested)if(!games.includes(name))throw Error('Gioco sconosciuto: '+name);
for(const game of games){
 if(requested.size&&!requested.has(game))continue;
 const files=[...new Set(cards.filter(c=>c.game===game).flatMap(c=>[c.image,...(c.imageVersions||[]).map(v=>v.image)]))].sort();
 if(new Set(files.map(imageKey)).size!==files.length)throw Error('Collisione fra immagini');
 const data=Buffer.alloc(files.length*recordSize);
 let cursor=0;
 await Promise.all(Array.from({length:6},async()=>{
  while(cursor<files.length){
   const i=cursor++, file=files[i];
   const pixels=await sharp('public/'+file).resize(96,128,{fit:'fill'}).removeAlpha().toColourspace('srgb').raw().toBuffer();
   data.writeUInt32LE(imageKey(file),i*recordSize);
   data.set(signature(pixels,3),i*recordSize+4);
   if(i%5000===0)console.log(game,i);
  }
 }));
 await writeFile('public/scan/'+game+'.bin',data);
 console.log(game,files.length,data.length);
}

