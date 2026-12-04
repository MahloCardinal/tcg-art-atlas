// Read-only diagnostic downloads; this tool never edits bindings or prices.
// Usage: node scripts/cardmarket-pokemon-images.mjs temp plan.json
// plan.sets: [{productId, idExpansion, imageSet, source}]. Use verified CM editions.
import path from 'node:path';
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {pokemonNameKey,pokemonCardNameKey} from './cardmarket-pokemon.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function comparisonInput(catalog,sets,references){
  const cards=[],seen=new Set();
  for(const set of sets){
    const language=set.language||(set.folder?'ja':'en');
    for(const card of catalog.cards){
      if(card.game!=='pokemon')continue;
      const views=card.imageVersions||[{image:card.image,language:card.imageLanguage}];
      for(const view of views){
        if(view.language!==language)continue;
        if(set.folder?view.image.split('/')[2]!==set.folder:!card.productVersions?.some(p=>p.productId===set.productId&&p.languages.includes(language)))continue;
        const key=set.productId+':'+view.image;if(seen.has(key))continue;seen.add(key);
        cards.push({cardId:card.id,productId:set.productId,name:card.name,nameKey:language==='ja'&&card.name==='Unown'?'unown':pokemonCardNameKey(card),number:String(card.printedNumber||card.number||'').split('/')[0].replace(/^0+(?=\d)/,''),image:view.image,label:card.variantLabel||'',finishes:card.finishes||[]});
      }
    }
  }
  return{cards,references:references.map(ref=>{
    const set=sets.find(set=>set.productId===ref.productId&&set.idExpansion===ref.idExpansion);
    const japanese=(set.language||(set.folder?'ja':'en'))==='ja';
    return{...ref,nameKey:japanese&&/^Unown\b/.test(ref.name)?'unown':pokemonNameKey(ref.name)};
  })};
}
async function main(){
  const directory=path.resolve(process.argv[2]||path.join(root,'temp')),planFile=process.argv[3];
  if(!planFile)throw Error('Indica un piano con edizioni e directory immagini verificate.');
  const plan=JSON.parse(await readFile(planFile,'utf8')),catalog=JSON.parse(await readFile(path.join(directory,'pokemon-products.json'),'utf8'));
  if(catalog.version!==1||!Array.isArray(plan.sets)||!plan.sets.length)throw Error('Piano o catalogo ufficiale non valido');
  const folder=path.join(directory,'pokemon-originals');await mkdir(folder,{recursive:true});
  const references=[];
  for(const set of plan.sets){
    if(!set.productId||!Number.isInteger(set.idExpansion)||set.idExpansion<=0||!/^[A-Za-z0-9_+-]+$/.test(set.imageSet)||set.source!=='https://www.cardmarket.com/en/Pokemon/Products/Singles?idExpansion='+set.idExpansion)throw Error('Edizione non documentata: '+set.productId);
    const products=catalog.products.filter(product=>product.idCategory===51&&product.idExpansion===set.idExpansion);
    if(!products.length)throw Error('Nessun prodotto ufficiale per '+set.productId);
    for(const product of products)references.push({...product,productId:set.productId,imageSet:set.imageSet,source:set.source,image:`https://product-images.s3.cardmarket.com/51/${encodeURIComponent(set.imageSet)}/${product.idProduct}/${product.idProduct}.jpg`,file:path.join(folder,product.idProduct+'.jpg')});
  }
  let cursor=0,done=0;const failures=[];
  await Promise.all(Array.from({length:4},async()=>{while(cursor<references.length){const ref=references[cursor++];
    try{await stat(ref.file);}catch(error){if(error.code!=='ENOENT')throw error;
      const response=await fetch(ref.image,{headers:{Referer:'https://www.cardmarket.com/en/Pokemon/'},signal:AbortSignal.timeout(60000)});
      if(!response.ok){failures.push({idProduct:ref.idProduct,status:response.status});continue;}
      await writeFile(ref.file,Buffer.from(await response.arrayBuffer()));
    }
    if(++done%250===0)console.log('Scansioni originali: '+done+'/'+references.length);
  }}));
  await writeFile(path.join(directory,'pokemon-primary-references.json'),JSON.stringify(references.filter(ref=>!failures.some(f=>f.idProduct===ref.idProduct)),null,2)+'\n');
  await writeFile(path.join(directory,'pokemon-image-failures.json'),JSON.stringify(failures,null,2)+'\n');
  const raw=(await readFile(path.join(root,'public/catalog.js'),'utf8')).trim(),prefix='globalThis.TCG_ART_ATLAS_CATALOG=';
  if(!raw.startsWith(prefix)||!raw.endsWith(';'))throw Error('Catalogo locale non valido');
  const input=comparisonInput(JSON.parse(raw.slice(prefix.length,-1)),plan.sets,references.filter(ref=>!failures.some(f=>f.idProduct===ref.idProduct)));
  await writeFile(path.join(directory,'pokemon-image-input.json'),JSON.stringify(input,null,2)+'\n');
  console.log(JSON.stringify({downloaded:references.length-failures.length,failures:failures.length,automaticAssignments:0}));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1;});
