import path from 'node:path';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {SOURCES,marketCode} from './cardmarket.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
function imageLibrary(){try{return require(process.env.TCG_SHARP_MODULE||'sharp');}catch{throw Error('Serve sharp per questo strumento facoltativo. Installarlo in temp e impostare TCG_SHARP_MODULE sul percorso del modulo; nessuna dipendenza e necessaria al sito.');}}

// Diagnostic candidates only: external catalogues sometimes reuse the base-card
// picture for special/Asian versions. Never write these matches into the guide.
export function referenceIndex(html,url,language){
  if(new URL(url).origin!=='https://holotrends.com')throw Error('Indice non supportato');
  return [...html.matchAll(/<li class="tile"[\s\S]*?<\/li>/g)].flatMap(match=>{
    const source=match[0],attribute=name=>source.match(new RegExp(name+'="([^"]*)"'))?.[1],idProduct=Number(attribute('data-id')?.split('~')[1]);
    if(!Number.isInteger(idProduct)||!attribute('src'))return[];
    const image=new URL(attribute('src'),url).href,page=new URL(attribute('data-href'),url).href;
    if(new URL(image).origin!=='https://holotrends.com'||new URL(page).origin!=='https://holotrends.com')throw Error('Riferimento fuori dal sito previsto');
    return[{idProduct,code:attribute('data-label'),url:page,image,language,version:Number(new URL(page).pathname.match(/-v(\d+)\/$/)?.[1]||1)}];
  });
}
export async function imageFeature(file,sharp=imageLibrary()){
  const meta=await sharp(file).metadata();
  const pixels=await sharp(file).extract({left:Math.round(meta.width*.06),top:Math.round(meta.height*.11),width:Math.round(meta.width*.88),height:Math.round(meta.height*.52)}).resize(32,32,{fit:'fill'}).toColourspace('srgb').removeAlpha().raw().toBuffer();
  const gray=Array.from({length:1024},(_,i)=>(pixels[i*3]+pixels[i*3+1]+pixels[i*3+2])/3),values=[];
  for(let u=0;u<8;u++)for(let v=0;v<8;v++){let d=0;for(let x=0;x<32;x++)for(let y=0;y<32;y++)d+=gray[x*32+y]*Math.cos((2*x+1)*u*Math.PI/64)*Math.cos((2*y+1)*v*Math.PI/64);values.push(d);}
  const median=[...values.slice(1)].sort((a,b)=>a-b)[31];return{hash:values.map(value=>value>median),pixels};
}
export function imageDistance(a,b){const h=a.hash.filter((value,index)=>value!==b.hash[index]).length,mae=a.pixels.reduce((sum,value,index)=>sum+Math.abs(value-b.pixels[index]),0)/a.pixels.length;return{h,mae,score:h+mae/5};}

async function command(){
  const action=process.argv[2],directory=path.resolve(process.argv[3]||path.join(root,'temp'));await mkdir(directory,{recursive:true});
  if(action==='prepare'){
    const config=JSON.parse(await readFile(path.join(root,'scripts/cardmarket-bindings.json'),'utf8'));
    const selected=process.argv.slice(4),sets=selected.length?selected:Object.keys(config);
    const official={};
    for(const key of ['products','prices']){const response=await fetch(SOURCES[key]);if(!response.ok)throw Error('Listino ufficiale: '+response.status);official[key]=await response.json();await writeFile(path.join(directory,'cm-'+key+'.json'),JSON.stringify(official[key]));}
    const byId=new Map(official.products.products.map(product=>[product.idProduct,product])),refs=[];
    for(const productId of sets){
      const market=config[productId];if(!market)throw Error('Espansione non configurata: '+productId);
      for(const language of ['en','ja']){
        const url=market.references[language],response=await fetch(url);if(!response.ok)throw Error('Indice non disponibile: '+response.status);
        const html=await response.text();await writeFile(path.join(directory,productId+'-'+language+'.html'),html);
        const rows=referenceIndex(html,url,language);
        for(const row of rows){const product=byId.get(row.idProduct);if(!product||product.idExpansion!==market.editions[language])throw Error('Edizione non confermata: '+row.idProduct);row.code=marketCode(product);refs.push({...row,productId});}
        console.log(productId+' '+language+': '+rows.length+' anteprime');
      }
    }
    const source=(await readFile(path.join(root,'public/catalog.js'),'utf8')).trim(),catalog=JSON.parse(source.slice('globalThis.TCG_ART_ATLAS_CATALOG='.length,-1));
    await writeFile(path.join(directory,'references.json'),JSON.stringify(refs,null,2));
    await writeFile(path.join(directory,'price-local.json'),JSON.stringify(catalog.cards.filter(card=>card.game==='onepiece'&&card.productVersions.some(version=>sets.includes(version.productId)))));
    console.log('Eseguire python scripts/cardmarket-associate.py '+directory+'; nessuna associazione automatica.');
  }else if(action==='index'){
    const[language,url]=process.argv.slice(4);if(!['en','ja'].includes(language)||!url||new URL(url).origin!=='https://holotrends.com')throw Error('Usa index temp en|ja https://holotrends.com/one-piece/nome-set/');
    const response=await fetch(url);if(!response.ok)throw Error('Indice non disponibile: '+response.status);
    const refs=referenceIndex(await response.text(),url,language);
    for(const ref of refs){const image=await fetch(ref.image);if(!image.ok)throw Error('Immagine non disponibile: '+image.status);ref.file=path.join(directory,'reference_'+ref.idProduct+'.webp');const bytes=Buffer.from(await image.arrayBuffer());await writeFile(ref.file,bytes);}
    await writeFile(path.join(directory,'references_'+language+'.json'),JSON.stringify(refs,null,2));console.log('Riferimenti salvati: '+refs.length);
  }else if(action==='compare'){
    const manifest=process.argv[4],productId=process.argv[5]||'OP18';if(!manifest)throw Error('Usa compare temp file-riferimenti.json [OP18]');
    const sharp=imageLibrary(),references=JSON.parse(await readFile(manifest,'utf8')).filter(ref=>ref.image||ref.file),features=new Map();
    for(const ref of references)features.set(ref.idProduct,await imageFeature(ref.file||path.join(directory,'reference_'+ref.idProduct+'.webp'),sharp));
    const source=(await readFile(path.join(root,'public/catalog.js'),'utf8')).trim(),prefix='globalThis.TCG_ART_ATLAS_CATALOG=',catalog=JSON.parse(source.slice(prefix.length,-1)),matches=[];
    for(const card of catalog.cards.filter(card=>card.game==='onepiece'&&card.productVersions.some(product=>product.productId===productId)))for(const view of(card.imageVersions||[{image:card.image,language:card.imageLanguage}])){
      const feature=await imageFeature(path.join(root,'public',view.image),sharp),candidates=references.filter(ref=>ref.code===card.code&&ref.language===view.language).map(ref=>({...ref,...imageDistance(feature,features.get(ref.idProduct))})).sort((a,b)=>a.score-b.score).slice(0,4);
      matches.push({cardId:card.id,code:card.code,language:view.language,image:view.image,candidates});
    }
    const output=path.join(directory,'cardmarket-image-candidates.json');await writeFile(output,JSON.stringify(matches,null,2));console.log(JSON.stringify({scans:matches.length,output,automaticAssignments:0}));
  }else throw Error('Usa prepare, index oppure compare; vedere README.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))command().catch(error=>{console.error(error.message);process.exitCode=1;});
