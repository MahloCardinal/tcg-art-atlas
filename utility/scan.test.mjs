import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadCatalog} from './catalog.mjs';
import {corners,imageKey,nearest,recordSize,rectify,signature,visualCandidates} from '../public/scan/features.js';
import {resultLabel} from '../public/scan/ui.js';

test('La guida segue i bordi e rettifica una carta fotografata su uno sfondo',()=>{
 const width=240,height=320,data=new Uint8ClampedArray(width*height*4);
 for(let y=30;y<290;y++)for(let x=28;x<212;x++){
  data.fill(240,(y*width+x)*4,(y*width+x+1)*4);
 }
 const points=corners({data,width,height});
 assert.ok(Math.abs(points[0].x-28/width)<.02);
 assert.ok(Math.abs(points[2].y-290/height)<.02);
 const crop=rectify(data,width,height,points,96,128);
 assert.equal(crop[(64*96+48)*4],240);
 assert.equal(signature(crop).length,recordSize-4);
});

test('DON mostra solo nome e provenienza. La stampa giapponese segue la foto',()=>{
 const card={name:'DON!!',code:'DON!!',setName:'Romance Dawn',setId:'OP01',variantLabel:'DON!!',imageVersions:[
  {language:'en',image:'https://example.test/cards/a.webp?v=2'},
  {language:'ja',image:'https://example.test/cards/b.webp?v=1'}
 ]};
 assert.equal(resultLabel(card,'DON','en'),'DON!! · Romance Dawn');
 const [row]=visualCandidates([card],[{key:imageKey('cards/b.webp'),score:.98}]);
 assert.equal(row.language,'ja');
});

test('Gli indici coprono le scansioni di entrambi i giochi e distinguono gli artwork',async()=>{
 const {cards}=await loadCatalog();
 for(const game of ['onepiece','pokemon']){
  const data=await readFile(new URL('../public/scan/'+game+'.bin',import.meta.url));
  const images=new Set(cards.filter(c=>c.game===game).flatMap(c=>[c.image,...(c.imageVersions||[]).map(v=>v.image)]));
  const keys=new Set(Array.from(images,imageKey));
  assert.equal(keys.size,images.size);
  assert.equal(data.length,keys.size*recordSize);
  for(let offset=0;offset<data.length;offset+=recordSize)assert.ok(keys.delete(data.readUInt32LE(offset)));
  const array=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
  const hits=nearest(array,data.subarray(4,recordSize),game);
  assert.equal(hits[0].key,data.readUInt32LE(0));
 }
});
