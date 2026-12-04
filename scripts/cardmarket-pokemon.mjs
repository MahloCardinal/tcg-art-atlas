import path from 'node:path';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {PRICE_FIELDS} from './cardmarket.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const table=JSON.parse(await readFile(path.join(root,'scripts/cardmarket-pokemon-bindings.json'),'utf8'));
export const POKEMON_MARKETS=table.markets;
export const POKEMON_SOURCES={products:'https://downloads.s3.cardmarket.com/productCatalog/productList/products_singles_6.json',prices:'https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json'};
const positive=value=>Number.isFinite(value)&&value>0;
export function pokemonNameKey(name){
  return String(name).replace(/\s+\[(?!(?:[A-Z]|[!?])\])[^]*$/,'').replace(/Technical Machine/gi,'TM').replace(/[αβγδ]/g,c=>({α:'alpha',β:'beta',γ:'gamma',δ:'delta'}[c])).replace(/♀/g,'f').replace(/♂/g,'m').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]/g,'').toLowerCase().replace(/^impostorprofessoroak$/,'imposterprofessoroak');
}
const views=card=>card.imageVersions||[{image:card.image,language:card.imageLanguage}];
const printedNumber=card=>String(card.printedNumber||card.number||'').split('/')[0].replace(/^0+(?=\d)/,'');
const editionsFor=(market,language)=>[].concat(market.editions[language]||[]);
export const pokemonBindings=(markets=POKEMON_MARKETS)=>Object.entries(markets).flatMap(([productId,market])=>market.bindings.map(binding=>({...binding,productId,idExpansion:binding.idExpansion||editionsFor(market,binding.language)[0]})));

export function auditPokemonMappings(catalog,productsData,markets=POKEMON_MARKETS){
  const cards=new Map(catalog.cards.map(card=>[card.id,card]));
  const products=productsData&&new Map(productsData.products.map(product=>[product.idProduct,product]));
  const seen=new Set(),usedProducts=new Map(),byProduct={};
  for(const [productId,market]of Object.entries(markets)){
    if(!Object.keys(market.editions||{}).length||Object.entries(market.editions).some(([language,ids])=>!['en','ja'].includes(language)||![].concat(ids).length||[].concat(ids).some(id=>!Number.isInteger(id)||id<=0))||!/^https:\/\/www\.cardmarket\.com\/en\/Pokemon\/Products\/Singles(?:\/|\?)/.test(market.source)||!/^\d{4}-\d{2}-\d{2}$/.test(market.checkedAt)||!market.referenceName)throw Error('Espansione Pokémon non documentata: '+productId);
    const prints=catalog.cards.filter(card=>card.game==='pokemon').flatMap(card=>views(card).filter(view=>market.editions[view.language]&&card.productVersions?.some(product=>product.productId===productId&&product.languages.includes(view.language))).map(view=>({cardId:card.id,language:view.language})));
    const excluded=new Map((market.unlisted||[]).map(row=>[row.cardId+':'+row.language,row.reason]));
    if(excluded.size!==(market.unlisted||[]).length)throw Error('Esclusione Pokémon duplicata: '+productId);
    const bound=new Set();
    for(const binding of market.bindings){
      const card=cards.get(binding.cardId),key=binding.cardId+':'+productId+':'+binding.language;
      const edition=binding.idExpansion||editionsFor(market,binding.language)[0];
      if(seen.has(key)||!Number.isInteger(binding.idProduct)||binding.idProduct<=0||!card||card.game!=='pokemon'||!prints.some(print=>print.cardId===card.id&&print.language===binding.language)||!['product','shadowless'].includes(binding.printing)||!editionsFor(market,binding.language).includes(edition))throw Error('Associazione Pokémon non valida o duplicata: '+key);
      const nameAlias=binding.nameAlias,aliasValid=binding.language==='ja'&&nameAlias?.localName===card.name&&nameAlias.marketName===binding.catalogName&&nameAlias.reason?.trim()&&binding.source?.startsWith('https://www.cardmarket.com/en/Pokemon/Products/Singles/');
      if(binding.number!==printedNumber(card)||(pokemonNameKey(binding.catalogName)!==pokemonNameKey(card.name)&&!aliasValid)||!views(card).some(view=>view.language===binding.language&&view.image===binding.image))throw Error('Numero, nome o immagine Pokémon non confermati: '+key);
      if(binding.printing==='shadowless'&&(productId!=='BASE_SET'||!card.editions?.includes('firstEdition')))throw Error('Stampa shadowless non confermata: '+key);
      const previous=usedProducts.get(binding.idProduct),proof=table.sharedProducts?.[binding.idProduct];
      if(table.excludedProducts?.[binding.idProduct])throw Error('Prodotto Pokémon escluso per formato o finitura: '+key);
      if(previous&&(!proof||proof.language!=='ja'||binding.language!=='ja'||previous.language!==binding.language||!proof.images?.includes(previous.image)||!proof.images.includes(binding.image)||!proof.cardIds?.includes(previous.cardId)||!proof.cardIds.includes(binding.cardId)||previous.idExpansion!==edition||proof.idExpansion!==edition||!proof.source?.startsWith('https://www.cardmarket.com/en/Pokemon/Products/Singles/')||!proof.reason?.trim()))throw Error('Prodotto Pokémon condiviso senza riscontro della stessa stampa: '+key);
      if(binding.language==='ja'&&(!binding.sourceName||!market.japaneseSources?.some(source=>source.idExpansion===edition&&source.name===binding.sourceName&&source.source==='https://www.cardmarket.com/en/Pokemon/Products/Singles?idExpansion='+edition)))throw Error('Provenienza giapponese non verificata: '+key);
      seen.add(key);usedProducts.set(binding.idProduct,{...binding,idExpansion:edition});bound.add(card.id+':'+binding.language);
      if(products){const product=products.get(binding.idProduct);if(!product||product.idCategory!==51||product.idExpansion!==edition||product.name!==binding.catalogName)throw Error('Il catalogo CardMarket non conferma la stampa Pokémon: '+key);}
    }
    const missing=prints.filter(print=>!bound.has(print.cardId+':'+print.language));
    for(const print of missing)if(!excluded.get(print.cardId+':'+print.language)?.trim())throw Error('Stampa Pokémon senza associazione o motivo: '+print.cardId+':'+productId+':'+print.language);
    for(const [id,reason]of excluded)if(!reason?.trim()||!missing.some(print=>print.cardId+':'+print.language===id))throw Error('Esclusione Pokémon obsoleta: '+id);
    byProduct[productId]={cards:new Set(prints.map(print=>print.cardId)).size,scans:prints.length,mapped:bound.size,unlisted:missing.length};
  }
  return{products:Object.keys(markets).length,mapped:seen.size,byProduct};
}

export function buildPokemonGuide(catalog,productsData,pricesData,markets=POKEMON_MARKETS){
  if(productsData.version!==1||pricesData.version!==1||!Array.isArray(productsData.products)||!Array.isArray(pricesData.priceGuides)||!Number.isFinite(Date.parse(productsData.createdAt))||!Number.isFinite(Date.parse(pricesData.createdAt)))throw Error('Formato o data dei listini Pokémon non validi');
  auditPokemonMappings(catalog,productsData,markets);
  const prices=new Map();
  for(const price of pricesData.priceGuides){if(price.idCategory!==51)continue;if(prices.has(price.idProduct))throw Error('Quotazione Pokémon duplicata: '+price.idProduct);prices.set(price.idProduct,price);}
  return{schemaVersion:2,game:'pokemon',scope:Object.keys(markets).join(','),currency:'EUR',metric:'trend-or-low-or-average',createdAt:pricesData.createdAt,catalogCreatedAt:productsData.createdAt,sources:POKEMON_SOURCES,entries:pokemonBindings(markets).map(({cardId,productId,language,idProduct,idExpansion,sourceName})=>{
    // The product's main fields match its CardMarket detail page. Never substitute
    // a separate foil/reverse bucket or copy the international price to Japanese.
    const source=prices.get(idProduct),entry={cardId,productId,language,idProduct,idExpansion,...(sourceName?{sourceName}:{}),trend:positive(source?.trend)?source.trend:null};
    for(const field of PRICE_FIELDS.filter(field=>field!=='trend'))if(positive(source?.[field]))entry[field]=source[field];
    return entry;
  })};
}

export function auditPokemonGuide(catalog,guide,markets=POKEMON_MARKETS){
  const coverage=auditPokemonMappings(catalog,undefined,markets),bindings=pokemonBindings(markets),entries=new Map(guide.entries.map(entry=>[entry.cardId+':'+entry.productId+':'+entry.language,entry]));
  if(guide.game!=='pokemon'||guide.currency!=='EUR'||!Number.isFinite(Date.parse(guide.createdAt))||entries.size!==guide.entries.length||entries.size!==bindings.length)throw Error('Listino Pokémon incompleto o duplicato');
  for(const binding of bindings){const entry=entries.get(binding.cardId+':'+binding.productId+':'+binding.language);if(!entry||entry.idProduct!==binding.idProduct||entry.idExpansion!==binding.idExpansion||entry.sourceName!==binding.sourceName||PRICE_FIELDS.some(field=>entry[field]!=null&&!positive(entry[field])))throw Error('Listino diverso dalle associazioni Pokémon: '+binding.cardId);}
  return coverage;
}

async function download(url){const response=await fetch(url,{signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('Download Pokémon non riuscito: '+response.status);return response.json();}
async function loadCatalog(){const source=(await readFile(path.join(root,'public/catalog.js'),'utf8')).trim(),prefix='globalThis.TCG_ART_ATLAS_CATALOG=';if(!source.startsWith(prefix)||!source.endsWith(';'))throw Error('Catalogo locale non valido');return JSON.parse(source.slice(prefix.length,-1));}

// Diagnostic only: a candidate ID, even from variants_detailed, must be checked
// against the local scan and the official product catalog before being curated.
async function prepareReferences(directory){
  await mkdir(directory,{recursive:true});const index=await download('https://api.tcgdex.net/v2/en/sets'),result=[];
  for(const [productId,market]of Object.entries(POKEMON_MARKETS)){
    // Japanese editions use the original CM inventories documented in the table.
    // TCGdex Japanese records currently provide no usable CM product references.
    if(!market.editions.en)continue;
    const matches=index.filter(set=>set.name===market.referenceName);if(matches.length!==1)throw Error('Riferimento del set ambiguo: '+productId);
    const set=await download('https://api.tcgdex.net/v2/en/sets/'+encodeURIComponent(matches[0].id)),cards=new Array(set.cards.length);let cursor=0;
    await Promise.all(Array.from({length:4},async()=>{while(cursor<cards.length){const i=cursor++,card=await download('https://api.tcgdex.net/v2/en/cards/'+encodeURIComponent(set.cards[i].id));cards[i]={number:String(card.localId),name:card.name,idProduct:card.pricing?.cardmarket?.idProduct,variants:(card.variants_detailed||[]).map(variant=>({type:variant.type,subtype:variant.subtype,size:variant.size,stamp:variant.stamp,idProduct:variant.thirdParty?.cardmarket||variant.pricing?.cardmarket?.idProduct}))};}}));
    result.push({productId,name:set.name,cards});
  }
  const japaneseSources=[...new Map(Object.values(POKEMON_MARKETS).flatMap(market=>market.japaneseSources||[]).map(source=>[source.idExpansion,source])).values()];
  await writeFile(path.join(directory,'pokemon-references.json'),JSON.stringify(result,null,2)+'\n');
  await writeFile(path.join(directory,'pokemon-japanese-sources.json'),JSON.stringify(japaneseSources,null,2)+'\n');
  return{sets:result.length,cards:result.reduce((sum,set)=>sum+set.cards.length,0),japaneseEditions:japaneseSources.length};
}

async function command(){
  const action=process.argv[2]||'audit',catalog=await loadCatalog(),target=path.join(root,'public/cardmarket-pokemon-prices.json');
  if(action==='prepare'){console.log(JSON.stringify(await prepareReferences(path.resolve(process.argv[3]||path.join(root,'temp')))));return;}
  if(action==='refresh'){
    const i=process.argv.indexOf('--source-dir'),directory=i>=0?process.argv[i+1]:null;if(i>=0&&!directory)throw Error('Indica la cartella dei file ufficiali Pokémon');
    const [products,prices]=directory?await Promise.all(['products','prices'].map(async name=>JSON.parse(await readFile(path.join(directory,'pokemon-'+name+'.json'),'utf8')))):await Promise.all([download(POKEMON_SOURCES.products),download(POKEMON_SOURCES.prices)]);
    const guide=buildPokemonGuide(catalog,products,prices);await writeFile(target,JSON.stringify(guide,null,2)+'\n');console.log(JSON.stringify({createdAt:guide.createdAt,...auditPokemonGuide(catalog,guide)},null,2));return;
  }
  const guide=JSON.parse(await readFile(target,'utf8'));auditPokemonGuide(catalog,guide);
  if(action==='audit')console.log(JSON.stringify(auditPokemonGuide(catalog,guide),null,2));
  else if(action==='report'){const productId=process.argv[3];console.log(JSON.stringify({createdAt:guide.createdAt,entries:guide.entries.filter(entry=>!productId||entry.productId===productId)},null,2));}
  else throw Error('Usa refresh [--source-dir cartella], audit, report [prodotto] o prepare [cartella]');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))command().catch(error=>{console.error(error.message);process.exitCode=1;});
