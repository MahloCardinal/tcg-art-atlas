// node utility/optcg/optcg-scan.mjs optcg.jpg copia-pulita.webp proposta.webp
// Richiede sharp in utility/optcg. Usare solo con due scansioni della stessa stampa.
// La zona del logo viene recuperata dalla copia pulita, senza inventare disegno o testo.
import sharp from 'sharp';
import {writeFile} from 'node:fs/promises';
const [input,reference,output]=process.argv.slice(2);
if(!input||!reference||!output?.endsWith('.webp')) throw Error('Specificare originale, riferimento e nuova anteprima .webp');
const {width:w,height:h}=await sharp(input).metadata();
if(Math.abs(w/h-515/719)>.012)throw Error('Proporzioni non riconosciute');
const pixels=file=>sharp(file).resize(w,h,{fit:'fill'}).removeAlpha().toColourspace('srgb').raw().toBuffer();
const [base,clean]=await Promise.all([pixels(input),pixels(reference)]);
const scale=w/515, at=(x,y)=>(y*w+x)*3;
let best={err:Infinity};
for(let dy=-8;dy<=8;dy++)for(let dx=-8;dx<=8;dx++){
 let err=0,n=0;
 for(let y=24;y<115;y+=2)for(let x=145;x<370;x+=2){
  if(x>184&&x<330&&y>40&&y<80)continue;
  const i=at(Math.round(x*scale),Math.round(y*scale)),j=i+(dy*w+dx)*3;
  for(let k=0;k<3;k++){err+=Math.abs(base[i+k]-clean[j+k]);n++}
 }
 if(err/n<best.err)best={err:err/n,dx,dy};
}
if(!(best.err<26))throw Error('Scansioni incompatibili o disallineate');
for(let y=Math.floor(40*scale);y<80*scale;y++)for(let x=Math.floor(184*scale);x<330*scale;x++){
 const alpha=Math.max(0,Math.min(1,(x/scale-184)/6,(330-x/scale)/6,(y/scale-40)/5,(80-y/scale)/5));
 const i=at(x,y),j=i+3*(best.dy*w+best.dx);
 for(let k=0;k<3;k++)base[i+k]=Math.round(base[i+k]*(1-alpha)+clean[j+k]*alpha);
}
await writeFile(output,await sharp(base,{raw:{width:w,height:h,channels:3}}).webp({quality:95}).toBuffer(),{flag:'wx'});
console.log('Verificare manualmente bordo, allineamento e SAMPLE prima di importare.',best);

