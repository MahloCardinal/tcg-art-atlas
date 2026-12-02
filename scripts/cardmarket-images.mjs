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
    if(!Number.isInteger(idProduct)||!attribute('data-href'))return[];
    const image=attribute('src')?new URL(attribute('src'),url).href:null,page=new URL(attribute('data-href'),url).href;
    if((image&&new URL(image).origin!=='https://holotrends.com')||new URL(page).origin!=='https://holotrends.com')throw Error('Riferimento fuori dal sito previsto');
    return[{idProduct,code:attribute('data-label'),url:page,image,language,version:Number(new URL(page).pathname.match(/-v(\d+)\/$/)?.[1]||1)}];
  });
}
// Read-only evidence from pages saved with the browser. Third-party V labels
// can be stale even when the CM product ID is correct.
export function primaryIndex(html,pageURL){
  if(/Please login and retry/i.test(html))throw Error('CardMarket richiede l’accesso: la ricerca non è un risultato vuoto');
  const tiles=[...html.matchAll(/<a href="([^"]*\/Products\/Singles\/[^"]*)"[^>]*class="card[\s\S]*?<\/a>/g)];
  const rows=tiles.flatMap(match=>{
    const url=new URL(match[1].replaceAll('&amp;','&'));
    if(url.origin!=='https://www.cardmarket.com')throw Error('Pagina originale fuori da CardMarket');
    const tag=match[0].match(/<img[^>]*>/)?.[0],attribute=name=>tag?.match(new RegExp('(?:^|\\s)'+name+'="([^"]*)"'))?.[1];
    const source=attribute('data-echo')||attribute('src'),idProduct=Number(source?.match(/\/(\d+)\.jpg(?:\?|$)/)?.[1]);
    if(!Number.isInteger(idProduct)||idProduct<=0)return[];
    return[{idProduct,url:url.href,code:marketCode({name:attribute('alt')||''}),version:Number(url.pathname.match(/-V(\d+)$/)?.[1]||1)}];
  });
  if(tiles.length)return rows;
  // A single search result can redirect straight to its detail page.
  const idProduct=Number(html.match(/(?:[?&]|&amp;)idReference=(\d+)/)?.[1]);
  const photo=(html.match(/<img[^>]*>/g)||[]).find(tag=>Number(tag.match(/\/(\d+)\.(?:png|jpe?g)(?:[?"#])/i)?.[1])===idProduct);
  if(!idProduct||!photo){if(/\b0\s+Risultati\b|No products found|No results found/i.test(html))return[];throw Error('Pagina CM non riconosciuta: non classificare la carta come assente');}
  if(!pageURL)throw Error('Indica l’URL originale per il dettaglio CardMarket');
  const url=new URL(pageURL);if(url.origin!=='https://www.cardmarket.com'||!url.pathname.includes('/OnePiece/Products/Singles/'))throw Error('Pagina originale fuori da CardMarket');
  const alt=photo.match(/\balt="([^"]*)"/)?.[1]||'',titleCode=marketCode({name:alt});
  const number=html.match(/<dt[^>]*>\s*Numero\s*<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/i)?.[1].replace(/<[^>]*>/g,'').trim();
  const printedCode=marketCode({name:'('+number+')'}),code=printedCode||(/^\d{1,3}$/.test(number||'')?titleCode.replace(/\d{3}$/,number.padStart(3,'0')):titleCode);
  return[{idProduct,url:url.href,code,...(titleCode!==code?{titleCode}:{}),version:Number(url.pathname.match(/-V(\d+)$/)?.[1]||1)}];
}
export async function imageFeature(file,sharp=imageLibrary()){
  const meta=await sharp(file).metadata();
  const pixels=await sharp(file).extract({left:Math.round(meta.width*.06),top:Math.round(meta.height*.11),width:Math.round(meta.width*.88),height:Math.round(meta.height*.52)}).resize(32,32,{fit:'fill'}).toColourspace('srgb').removeAlpha().raw().toBuffer();
  const gray=Array.from({length:1024},(_,i)=>(pixels[i*3]+pixels[i*3+1]+pixels[i*3+2])/3),values=[];
  for(let u=0;u<8;u++)for(let v=0;v<8;v++){let d=0;for(let x=0;x<32;x++)for(let y=0;y<32;y++)d+=gray[x*32+y]*Math.cos((2*x+1)*u*Math.PI/64)*Math.cos((2*y+1)*v*Math.PI/64);values.push(d);}
  const frame=await sharp(file).resize(120,168,{fit:'fill'}).toColourspace('srgb').removeAlpha().raw().toBuffer();
  const median=[...values.slice(1)].sort((a,b)=>a-b)[31];return{hash:values.map(value=>value>median),pixels,frame};
}
export function imageDistance(a,b){const h=a.hash.filter((value,index)=>value!==b.hash[index]).length,mae=a.pixels.reduce((sum,value,index)=>sum+Math.abs(value-b.pixels[index]),0)/a.pixels.length;return{h,mae,score:h+mae/5};}
export function printingDistance(a,b){
  if(a.frame?.length!==120*168*3||b.frame?.length!==120*168*3)throw Error('Cornice di confronto non valida');
  let border=0,borderCount=0,body=0,bodyCount=0;
  for(let y=5;y<163;y++)for(let x=0;x<120;x++){
    const edge=x<4||x>=116,art=x>=10&&x<110&&y>=10&&y<105&&!(y>54&&y<91);
    if(!edge&&!art)continue;
    for(let channel=0;channel<3;channel++){const index=(y*120+x)*3+channel,difference=Math.abs(a.frame[index]-b.frame[index]);if(edge){border+=difference;borderCount++;}else{body+=difference;bodyCount++;}}
  }
  border/=borderCount;body/=bodyCount;return{border,body,finishScore:border*.7+body*.3};
}

async function command(){
  const action=process.argv[2],directory=path.resolve(process.argv[3]||path.join(root,'temp'));await mkdir(directory,{recursive:true});
  if(action==='originals'){
    const config=JSON.parse(await readFile(path.join(root,'scripts/cardmarket-bindings.json'),'utf8')),selected=process.argv.slice(4),sets=selected.length?selected:Object.keys(config).filter(id=>config[id].imageSets);
    if(!sets.length)throw Error('Indica almeno un prodotto con imageSets verificati');
    const response=await fetch(SOURCES.products);if(!response.ok)throw Error('Catalogo ufficiale: '+response.status);
    const official=await response.json();if(official.version!==1||!Array.isArray(official.products))throw Error('Catalogo ufficiale non riconosciuto');
    await writeFile(path.join(directory,'cm-products.json'),JSON.stringify(official));
    const raw=(await readFile(path.join(root,'public/catalog.js'),'utf8')).trim(),catalog=JSON.parse(raw.slice('globalThis.TCG_ART_ATLAS_CATALOG='.length,-1)),refs=[];
    for(const productId of sets){
      const market=config[productId];if(!market?.imageSets)throw Error('Percorso immagini CM non verificato per '+productId);
      const codes=new Set(catalog.cards.filter(card=>card.game==='onepiece'&&card.productVersions.some(version=>version.productId===productId)).map(card=>card.code));
      for(const[language,imageSet]of Object.entries(market.imageSets)){
        if(!/^[A-Z0-9_-]+$/.test(imageSet)||!Number.isInteger(market.editions[language]))throw Error('Configurazione immagini non valida: '+productId);
        for(const product of official.products.filter(item=>item.idCategory===1621&&item.idExpansion===market.editions[language]&&codes.has(marketCode(item,market)))){
          const idProduct=product.idProduct;if(!Number.isInteger(idProduct)||idProduct<=0)throw Error('ID immagine non valido');
          const image='https://product-images.s3.cardmarket.com/1621/'+imageSet+'/'+idProduct+'/'+idProduct+'.jpg';
          refs.push({idProduct,productId,language,code:marketCode(product,market),version:null,url:'https://www.cardmarket.com/en/OnePiece/Products?idProduct='+idProduct,image,file:path.join(directory,'primary_'+idProduct+'.jpg')});
        }
      }
    }
    let next=0;const failures=[];
    await Promise.all(Array.from({length:4},async()=>{while(next<refs.length){const ref=refs[next++];const image=await fetch(ref.image,{headers:{Referer:'https://www.cardmarket.com/it/OnePiece/'}});if(!image.ok){failures.push({idProduct:ref.idProduct,status:image.status});continue;}const bytes=Buffer.from(await image.arrayBuffer());await writeFile(ref.file,bytes);}}));
    await writeFile(path.join(directory,'primary-references.json'),JSON.stringify(refs.filter(ref=>!failures.some(item=>item.idProduct===ref.idProduct)),null,2));
    await writeFile(path.join(directory,'price-local.json'),JSON.stringify(catalog.cards.filter(card=>card.game==='onepiece'&&card.productVersions.some(version=>sets.includes(version.productId)))));
    console.log(JSON.stringify({downloaded:refs.length-failures.length,failures,automaticAssignments:0}));
    if(failures.length)throw Error('Alcune scansioni originali non sono disponibili; nessuna associazione è stata modificata');
  }else if(action==='prepare'){
    const config=JSON.parse(await readFile(path.join(root,'scripts/cardmarket-bindings.json'),'utf8'));
    const selected=process.argv.slice(4),sets=selected.length?selected:Object.keys(config);
    const official={};
    for(const key of ['products','prices']){const response=await fetch(SOURCES[key]);if(!response.ok)throw Error('Listino ufficiale: '+response.status);official[key]=await response.json();await writeFile(path.join(directory,'cm-'+key+'.json'),JSON.stringify(official[key]));}
    const byId=new Map(official.products.products.map(product=>[product.idProduct,product])),refs=[];
    for(const productId of sets){
      const market=config[productId];if(!market)throw Error('Espansione non configurata: '+productId);
      for(const language of Object.keys(market.editions)){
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
    for(const ref of refs.filter(ref=>ref.image)){const image=await fetch(ref.image);if(!image.ok)throw Error('Immagine non disponibile: '+image.status);ref.file=path.join(directory,'reference_'+ref.idProduct+'.webp');const bytes=Buffer.from(await image.arrayBuffer());await writeFile(ref.file,bytes);}
    await writeFile(path.join(directory,'references_'+language+'.json'),JSON.stringify(refs,null,2));console.log('Riferimenti salvati: '+refs.length);
  }else if(action==='compare'){
    const manifest=process.argv[4],productId=process.argv[5]||'OP18';if(!manifest)throw Error('Usa compare temp file-riferimenti.json [OP18]');
    const sharp=imageLibrary(),references=JSON.parse(await readFile(manifest,'utf8')).filter(ref=>ref.image||ref.file),features=new Map();
    for(const ref of references)features.set(ref.idProduct,await imageFeature(ref.file||path.join(directory,'reference_'+ref.idProduct+'.webp'),sharp));
    const source=(await readFile(path.join(root,'public/catalog.js'),'utf8')).trim(),prefix='globalThis.TCG_ART_ATLAS_CATALOG=',catalog=JSON.parse(source.slice(prefix.length,-1)),matches=[];
    for(const card of catalog.cards.filter(card=>card.game==='onepiece'&&card.productVersions.some(product=>product.productId===productId)))for(const view of(card.imageVersions||[{image:card.image,language:card.imageLanguage}])){
      if(!card.productVersions.some(version=>version.productId===productId&&version.languages.includes(view.language)))continue;
      const feature=await imageFeature(path.join(root,'public',view.image),sharp),candidates=references.filter(ref=>(!ref.productId||ref.productId===productId)&&ref.code===card.code&&ref.language===view.language).map(ref=>({...ref,...imageDistance(feature,features.get(ref.idProduct)),...printingDistance(feature,features.get(ref.idProduct))})).sort((a,b)=>a.finishScore-b.finishScore).slice(0,4);
      matches.push({cardId:card.id,code:card.code,language:view.language,image:view.image,candidates});
    }
    const output=path.join(directory,'cardmarket-image-candidates.json');await writeFile(output,JSON.stringify(matches,null,2));console.log(JSON.stringify({scans:matches.length,output,automaticAssignments:0}));
  }else throw Error('Usa originals, prepare, index oppure compare; vedere README.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))command().catch(error=>{console.error(error.message);process.exitCode=1;});
