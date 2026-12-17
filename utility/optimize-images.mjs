// Optional maintenance tool. One WebP per scan; dimensions and alpha are preserved.
import {readdir,readFile,writeFile,rename,stat} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
async function files(directory){const out=[];for(const entry of await readdir(directory,{withFileTypes:true})){const p=path.join(directory,entry.name);if(entry.isDirectory())out.push(...await files(p));else if(entry.name.endsWith('.webp'))out.push(p);}return out;}
export async function optimizeImages(sharp,paths,{apply=false,quality=82,workers=6,onProgress=()=>{}}={}){
  sharp.concurrency(1);let cursor=0,before=0,after=0,changed=0,done=0;
  await Promise.all(Array.from({length:workers},async()=>{while(cursor<paths.length){const file=paths[cursor++],original=await readFile(file);before+=original.length;let bytes=original;
    if(original.length>30000){const image=sharp(original),meta=await image.metadata();const candidate=await image.webp({quality,effort:4,alphaQuality:100}).toBuffer();
      if(candidate.length<original.length*.92){const checked=await sharp(candidate).metadata();if(checked.width!==meta.width||checked.height!==meta.height||!!checked.hasAlpha!==!!meta.hasAlpha)throw Error('Dimensioni o trasparenza cambiate: '+file);bytes=candidate;changed++;if(apply){const pending=file+'.pending';await writeFile(pending,candidate);await rename(pending,file);}}}
    after+=bytes.length;if(++done%1000===0)onProgress({done,total:paths.length,changed,before,after});
  }}));return{files:paths.length,changed,before,after,saved:before-after,percent:Math.round((1-after/before)*100)};
}
async function main(){const require=createRequire(import.meta.url),sharp=require(process.env.TCG_SHARP_MODULE||'sharp'),paths=[...await files(path.join(root,'public/cards')),...await files(path.join(root,'public/logos'))];const limit=process.argv.indexOf('--limit');const selected=limit>=0?paths.slice(0,Number(process.argv[limit+1])):paths;console.log(JSON.stringify(await optimizeImages(sharp,selected,{apply:process.argv.includes('--apply'),onProgress:row=>console.log(JSON.stringify(row))})));}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error);process.exitCode=1;});
