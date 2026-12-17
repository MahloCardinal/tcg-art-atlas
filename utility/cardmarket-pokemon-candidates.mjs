import {loadCatalog} from './catalog.mjs';
import {loadPokemonBindings} from './pokemon-bindings.mjs';
// Download diagnostic candidates; --expand also searches verified English editions by name.
// Diagnostic output is consumed by cardmarket-pokemon-associate.py; no bindings
// or prices are assigned here.
import path from 'node:path';
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {pokemonNameKey} from './cardmarket-pokemon.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function candidateInput(catalog,table,productsData,imageSets={},options={}){
  const cardsById=new Map(catalog.cards.map(c=>[c.id,c])),products=new Map(productsData.products.map(p=>[p.idProduct,p])),cards=[],references=[];
  for(const [productId,market]of Object.entries(table.markets))for(const row of market.unlisted||[]){
    if((!row.candidateProductIds?.length&&!options.expandCandidates)||options.language&&row.language!==options.language)continue;
    const c=cardsById.get(row.cardId),view=(c.imageVersions||[{image:c.image,language:c.imageLanguage}]).find(v=>v.language===row.language),folder=view.image.split('/')[2];
    if(options.folders?.length&&!options.folders.includes(folder))continue;
    const imageSet=row.language==='en'?market.imageSet:table.japaneseProvenances?.[folder]?.imageSet||imageSets[folder];if(!imageSet)continue;
    const key=row.cardId+':'+productId+':'+row.language,nameKey=pokemonNameKey(c.name);
    // Broaden English searches by name within verified editions, not by a full
    // printed fraction. Extra results remain diagnostic, never auto-bindings.
    const extra=options.expandCandidates&&row.language==='en'?productsData.products.filter(p=>[].concat(market.editions?.en||[]).includes(p.idExpansion)&&pokemonNameKey(p.name)===nameKey).map(p=>p.idProduct):[];
    const ids=[...new Set([...(row.candidateProductIds||[]),...extra])];
    const refs=ids.map(id=>products.get(id)).filter(p=>p?.idCategory===51&&!table.excludedProducts?.[p.idProduct]).map(p=>({...p,productId:key,nameKey,imageSet,source:'https://www.cardmarket.com/en/Pokemon/Products/Singles?idExpansion='+p.idExpansion,image:`https://product-images.s3.cardmarket.com/51/${encodeURIComponent(imageSet)}/${p.idProduct}/${p.idProduct}.jpg`}));
    if(refs.length){cards.push({cardId:row.cardId,marketId:productId,productId:key,language:row.language,name:c.name,nameKey,image:view.image,label:c.variantLabel||'',finishes:c.finishes||[]});references.push(...refs);}
  }
  return{cards,references};
}
async function main(){
  const directory=path.resolve(process.argv[2]||'temp'),hintFile=process.argv[3]&&!process.argv[3].startsWith('--')?process.argv[3]:null;
  const table=await loadPokemonBindings(),products=JSON.parse(await readFile(path.join(directory,'pokemon-products.json'),'utf8')),hints=hintFile?JSON.parse(await readFile(hintFile,'utf8')):{};
  const languageIndex=process.argv.indexOf('--language'),language=languageIndex>=0?process.argv[languageIndex+1]:null;
  if(language&&!['en','ja'].includes(language))throw Error('Lingua non valida');
  const folderIndex=process.argv.indexOf('--folder'),folders=folderIndex>=0?(process.argv[folderIndex+1]||'').split(','):[];
  if(folders.some(folder=>!/^[A-Z0-9_]+$/.test(folder)))throw Error('Cartella non valida');
  const input=candidateInput(await loadCatalog(),table,products,hints,{language,folders,expandCandidates:process.argv.includes('--expand')});
  const originals=path.join(directory,'originals');await mkdir(originals,{recursive:true});
  const unique=[...new Map(input.references.map(r=>[r.image,r])).values()],failures=[];let cursor=0;
  await Promise.all(Array.from({length:6},async()=>{while(cursor<unique.length){const r=unique[cursor++];r.file=path.join(originals,r.idProduct+'.jpg');try{await stat(r.file);}catch{try{const response=await fetch(r.image,{headers:{Referer:'https://www.cardmarket.com/en/Pokemon/'},signal:AbortSignal.timeout(30000)});if(!response.ok){failures.push(r.image);continue;}await writeFile(r.file,Buffer.from(await response.arrayBuffer()));}catch{failures.push(r.image);}}}}));
  const downloaded=new Map(unique.filter(r=>!failures.includes(r.image)).map(r=>[r.image,r.file]));
  input.references=input.references.filter(r=>downloaded.has(r.image)).map(r=>({...r,file:downloaded.get(r.image)}));
  await writeFile(path.join(directory,'pokemon-image-input.json'),JSON.stringify(input,null,2)+'\n');
  await writeFile(path.join(directory,'download-failures.json'),JSON.stringify(failures,null,2)+'\n');
  console.log(JSON.stringify({cards:input.cards.length,images:unique.length-failures.length,failures:failures.length,automaticAssignments:0}));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exitCode=1;});
