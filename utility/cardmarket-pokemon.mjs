import {loadCatalog} from './catalog.mjs';
import {loadPokemonBindings} from './pokemon-bindings.mjs';
import path from 'node:path';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {PRICE_FIELDS} from './cardmarket.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const table=await loadPokemonBindings();
export const POKEMON_MARKETS=table.markets;
export const POKEMON_SOURCES={products:'https://downloads.s3.cardmarket.com/productCatalog/productList/products_singles_6.json',prices:'https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json'};
const positive=value=>Number.isFinite(value)&&value>0;
export function pokemonNameKey(name){
  name=String(name).replace(/&female;/g,'♀').replace(/&male;/g,'♂').replace(/^Fairy Charm (Grass|Psychic|Fighting|Dragon|Lightning)$/,(all,type)=>'Fairy Charm ['+({Grass:'G',Psychic:'P',Fighting:'F',Dragon:'N',Lightning:'L'}[type])+']');
  name=String(name).replace(/^(Professor['’]s Research|Boss['’]s Orders) - .+$/,'$1').replace(/^(Horror|Speed|Heat|Hiding|Powerful|Aromatic|Coating|Stone|Wash|Growing|Rocky|Telepathic|Shadowy|Voltaic|Bubbly|Nitro) (Psychic|Lightning|Fire|Darkness|Colorless|Grass|Metal|Fighting|Water) Energy$/,(all,prefix,type)=>prefix+' ['+({Psychic:'P',Lightning:'L',Fire:'R',Darkness:'D',Colorless:'C',Grass:'G',Metal:'M',Fighting:'F',Water:'W'}[type])+'] Energy');
  return String(name).replace(/^Blend Energy GRPD$/,'Blend Energy GFPD').replace(/^(Battle Compressor|Head Ringer|Jamming Net|Robo Substitute|Target Whistle) Team Flare (?:Hyper )?Gear$/,'$1').replace(/^Unown\s*\[\?\]/i,'Unown Question Mark').replace(/^Unown\s*\[!\]/i,'Unown Exclamation Mark').replace(/\s+\[(?!(?:[A-Z]{1,2}|GRW|LPM|FDY|4|[!?])\])[^]*$/,'').replace(/^Prof\.\s+/i,'Professor ').replace(/\s+Lv\.\s*\d+\b/gi,'').replace(/δ\s+Delta Species/gi,'δ').replace(/^δ\s+Rainbow Energy$/i,'Rainbow Energy δ').replace(/[☆★]/g,' Gold Star ').replace(/\bE4\b/g,'4').replace(/Technical Machine/gi,'TM').replace(/[αβγδ]/g,c=>({α:'alpha',β:'beta',γ:'gamma',δ:'delta'}[c])).replace(/♀/g,'f').replace(/♂/g,'m').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]/g,'').toLowerCase().replace(/^impostorprofessoroak$/,'imposterprofessoroak');
}
const views=card=>card.imageVersions||[{image:card.image,language:card.imageLanguage}];
const printedNumber=card=>String(card.printedNumber||card.number||'').split('/')[0].replace(/^0+(?=\d)/,'');
export function pokemonCardNameKey(card){
  const number=printedNumber(card);
  if(card.name==='Unown'&&/^[a-z!?]$/i.test(number))return pokemonNameKey('Unown ['+number.toUpperCase()+']');
  if(/^Vivillon \(High Plains \(Orange\)\)$/.test(card.name))return pokemonNameKey('Vivillon');
  return pokemonNameKey(card.name);
}
const editionsFor=(market,language)=>[].concat(market.editions[language]||[]);
export const pokemonSourceEvidence=(source,edition)=>typeof source==='string'&&(source.startsWith('https://www.cardmarket.com/en/Pokemon/Products/Singles/')||source==='https://www.cardmarket.com/en/Pokemon/Products/Singles?idExpansion='+edition);
export const pokemonBindings=(markets=POKEMON_MARKETS)=>Object.entries(markets).flatMap(([productId,market])=>market.bindings.map(binding=>({...binding,productId,idExpansion:binding.idExpansion||editionsFor(market,binding.language)[0]})));

export function auditPokemonMappings(catalog,productsData,markets=POKEMON_MARKETS,metadata=table){
  const cards=new Map(catalog.cards.map(card=>[card.id,card]));
  const products=productsData&&new Map(productsData.products.map(product=>[product.idProduct,product]));
  const bindingsByKey=new Map(pokemonBindings(markets).map(binding=>[
    binding.productId+':'+binding.cardId+':'+binding.language,binding
  ]));
  // Index only the languages actually printed in each product.
  const printsByProduct=new Map();
  for(const card of catalog.cards){
    if(card.game!=='pokemon')continue;
    // A standalone regional listing can use the exact same scan already audited on its source.
    if(card.regionalSourceId){
      const source=cards.get(card.regionalSourceId),lang=card.imageLanguage;
      if(!source?.productVersions.some(p=>p.productId===card.regionalSourceProduct)||!views(source).some(v=>v.image===card.image&&v.language===lang))throw Error('Scansione regionale non confermata: '+card.id);
      const ref=bindingsByKey.get(card.regionalSourceProduct+':'+source.id+':'+lang);
      if(ref?.image===card.image&&!bindingsByKey.has(card.productVersions[0].productId+':'+card.id+':'+lang))continue;
    }
    const images=views(card);
    for(const product of card.productVersions||[]){
      const editions=markets[product.productId]?.editions;
      if(!editions)continue;
      if(!printsByProduct.has(product.productId))printsByProduct.set(product.productId,new Map());
      const prints=printsByProduct.get(product.productId);
      for(const {language} of images){
        const regional=language==='en'&&markets[product.productId].regionalEnglish?.[card.id];
        if((editions[language]||regional)&&product.languages.includes(language))prints.set(card.id+':'+language,card.id);
      }
    }
  }
  const seen=new Set(),usedProducts=new Map(),byProduct={};
  for(const [productId,market]of Object.entries(markets)){
    if(!Object.keys(market.editions||{}).length||Object.entries(market.editions).some(([language,ids])=>!['en','ja','fr'].includes(language)||![].concat(ids).length||[].concat(ids).some(id=>!Number.isInteger(id)||id<=0))||!/^https:\/\/www\.cardmarket\.com\/en\/Pokemon\/Products\/Singles(?:\/|\?)/.test(market.source)||!/^\d{4}-\d{2}-\d{2}$/.test(market.checkedAt)||!market.referenceName)throw Error('Espansione Pokémon non documentata: '+productId);
    const prints=printsByProduct.get(productId)||new Map();
    const excluded=new Map((market.unlisted||[]).map(row=>[row.cardId+':'+row.language,row.reason]));
    if(excluded.size!==(market.unlisted||[]).length)throw Error('Esclusione Pokémon duplicata: '+productId);
    const bound=new Set();
    for(const binding of market.bindings){
      const card=cards.get(binding.cardId),key=binding.cardId+':'+productId+':'+binding.language;
      const edition=binding.idExpansion||editionsFor(market,binding.language)[0];
      const regional=binding.language==='en'&&market.regionalEnglish?.[binding.cardId];
      const english=regional&&card?.imageVersions?.find(v=>v.language==='en'&&v.image===binding.image);
      if(regional&&(!english?.printedNumber||regional!==edition||!pokemonSourceEvidence(binding.source,edition)))throw Error('Stampa inglese regionale non confermata: '+key);
      if(seen.has(key)||!Number.isInteger(binding.idProduct)||binding.idProduct<=0||!card||card.game!=='pokemon'||!prints.has(card.id+':'+binding.language)||!['product','shadowless'].includes(binding.printing)||(!regional&&!editionsFor(market,binding.language).includes(edition)))throw Error('Associazione Pokémon non valida o duplicata: '+key);
      const nameAlias=binding.nameAlias,aliasValid=(binding.language==='ja'||binding.language==='en'&&nameAlias?.localNumber===printedNumber(card)&&binding.imageVerification?.comparison?.trim()&&new RegExp('^https://product-images\\.s3\\.cardmarket\\.com/51/(?:[A-Za-z0-9_-]|%2B)+/'+binding.idProduct+'/'+binding.idProduct+'\\.jpg$').test(binding.imageVerification.source))&&nameAlias?.localName===card.name&&nameAlias.marketName===binding.catalogName&&nameAlias.reason?.trim()&&pokemonSourceEvidence(binding.source,edition);
      if(binding.number!==printedNumber(english||card)||(pokemonNameKey(binding.catalogName)!==pokemonCardNameKey(card)&&!aliasValid)||!views(card).some(view=>view.language===binding.language&&view.image===binding.image))throw Error('Numero, nome o immagine Pokémon non confermati: '+key);
      const evidence=binding.imageVerification;
      if(evidence?.artDistance!=null&&(!new RegExp('^https://product-images\\.s3\\.cardmarket\\.com/51/(?:[A-Za-z0-9_-]|%2B)+/'+binding.idProduct+'/'+binding.idProduct+'\\.jpg$').test(evidence.source)||!Number.isInteger(evidence.artDistance)||evidence.artDistance<0||evidence.artDistance>64||!evidence.comparison?.trim()))throw Error('Riscontro immagine Pokémon non valido: '+key);
      const sourceEvidence=binding.sourceVerification,provenance=metadata.japaneseProvenances?.[binding.image.split('/')[2]];
      if(sourceEvidence&&(!['source-and-unique-name','source-and-metacard','same-source-and-image','curated-product'].includes(sourceEvidence.matchedBy)||!pokemonSourceEvidence(sourceEvidence.source,edition)||sourceEvidence.source!==binding.source||!provenance?.editions.some(e=>e.idExpansion===edition&&e.source==='https://www.cardmarket.com/en/Pokemon/Products/Singles?idExpansion='+edition)))throw Error('Riscontro provenienza Pokémon non valido: '+key);
      if(binding.printing==='shadowless'&&(productId!=='BASE_SET'||!card.editions?.includes('firstEdition')))throw Error('Stampa shadowless non confermata: '+key);
      const previous=usedProducts.get(binding.idProduct),proof=metadata.sharedProducts?.[binding.idProduct];
      if(metadata.excludedProducts?.[binding.idProduct])throw Error('Prodotto Pokémon escluso per formato o finitura: '+key);
      const currentKey=productId+':'+binding.cardId+':'+binding.language;
      const reference=binding.sameScanAs&&bindingsByKey.get(binding.sameScanAs);
      if(binding.sameScanAs&&(!reference||reference.sameScanAs||reference.language!==binding.language||reference.image!==binding.image||reference.idProduct!==binding.idProduct||reference.idExpansion!==edition||reference.printing!==binding.printing))throw Error('Riferimento alla stessa scansione non confermato: '+key);
      const sameScan=previous?.language===binding.language && previous.image===binding.image && previous.idExpansion===edition &&
        (previous.sameScanAs||previous.key)===(binding.sameScanAs||currentKey);
      if(previous&&!sameScan&&(!proof||proof.language!==binding.language||(binding.language==='en'&&(!proof.printedNumber||proof.printedNumber!==(english||card).printedNumber||proof.printedNumber!==previous.printedNumber))||previous.language!==binding.language||!proof.images?.includes(previous.image)||!proof.images.includes(binding.image)||!proof.cardIds?.includes(previous.cardId)||!proof.cardIds.includes(binding.cardId)||previous.idExpansion!==edition||proof.idExpansion!==edition||!pokemonSourceEvidence(proof.source,edition)||!proof.reason?.trim()))throw Error('Prodotto Pokémon condiviso senza riscontro della stessa stampa: '+key);
      if(binding.language==='ja'&&(!binding.sourceName||!market.japaneseSources?.some(source=>source.idExpansion===edition&&source.name===binding.sourceName&&source.source==='https://www.cardmarket.com/en/Pokemon/Products/Singles?idExpansion='+edition)))throw Error('Provenienza giapponese non verificata: '+key);
      seen.add(key);usedProducts.set(binding.idProduct,{...binding,printedNumber:(english||card).printedNumber,idExpansion:edition,key:currentKey});bound.add(card.id+':'+binding.language);
      if(products){const product=products.get(binding.idProduct);if(!product||product.idCategory!==51||product.idExpansion!==edition||product.name!==binding.catalogName)throw Error('Il catalogo CardMarket non conferma la stampa Pokémon: '+key);}
    }
    for(const id of prints.keys())if(!bound.has(id)&&!excluded.get(id)?.trim())throw Error('Stampa Pokémon senza associazione o motivo: '+id+' in '+productId);
    for(const [id,reason]of excluded)if(!reason?.trim()||bound.has(id)||!prints.has(id))throw Error('Esclusione Pokémon obsoleta: '+id);
    byProduct[productId]={cards:new Set(prints.values()).size,scans:prints.size,mapped:bound.size,unlisted:excluded.size};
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


// Diagnostic only: a candidate ID, even from variants_detailed, must be checked
// against the local scan and the official product catalog before being curated.
export function referenceSets(catalog,index,selection=[]){
  const targets=selection.length?selection:Object.keys(POKEMON_MARKETS).filter(id=>POKEMON_MARKETS[id].editions.en);
  return targets.map(productId=>{
    const product=catalog.products.find(product=>product.game==='pokemon'&&product.id===productId),market=POKEMON_MARKETS[productId];
    if(!product)throw Error('Prodotto Pokémon sconosciuto: '+productId);
    const name=market?.referenceName||product.name.replace(/^EX\s+/i,'').replace(/ Base Set$/i,'').replace(/^Scarlet\s*&\s*Violet\s+151$/i,'151');
    const matches=index.filter(set=>pokemonNameKey(set.name)===pokemonNameKey(name));
    if(matches.length!==1)throw Error('Riferimento del set ambiguo: '+productId);
    return{productId,reference:matches[0]};
  });
}
export const pokemonSupplementSets=(index,name)=>index.filter(set=>['Shiny Vault','Trainer Gallery','Galarian Gallery'].some(suffix=>set.name===name+' '+suffix));
async function prepareReferences(directory,catalog,selection=[]){
  await mkdir(directory,{recursive:true});const cache=path.join(directory,'pokemon-reference-cache');await mkdir(cache,{recursive:true});
  async function cached(kind,id,url){
    if(!/^[a-zA-Z0-9_.-]+$/.test(id))throw Error('Identificatore di riferimento non valido');
    const file=path.join(cache,kind+'-'+id+'.json');
    try{return JSON.parse(await readFile(file,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
    const data=await download(url);await writeFile(file,JSON.stringify(data));return data;
  }
  const index=await cached('index','en','https://api.tcgdex.net/v2/en/sets'),result=[];
  for(const {productId,reference}of referenceSets(catalog,index,selection)){
    // Japanese editions use the original CM inventories documented in the table.
    // TCGdex Japanese records currently provide no usable CM product references.
    const set=await cached('set',reference.id,'https://api.tcgdex.net/v2/en/sets/'+encodeURIComponent(reference.id)),referenceCards=[...set.cards];
    for(const subset of pokemonSupplementSets(index,set.name)){const extra=await cached('set',subset.id,'https://api.tcgdex.net/v2/en/sets/'+encodeURIComponent(subset.id));referenceCards.push(...extra.cards);}
    const cards=new Array(referenceCards.length);let cursor=0;
    await Promise.all(Array.from({length:4},async()=>{while(cursor<cards.length){const i=cursor++,card=await cached('card',referenceCards[i].id,'https://api.tcgdex.net/v2/en/cards/'+encodeURIComponent(referenceCards[i].id));cards[i]={number:String(card.localId),name:card.name,image:card.image,rarity:card.rarity,idProduct:card.pricing?.cardmarket?.idProduct||card.thirdParty?.cardmarket,variants:(card.variants_detailed||[]).map(variant=>({type:variant.type,subtype:variant.subtype,size:variant.size,stamp:variant.stamp,idProduct:variant.thirdParty?.cardmarket||variant.pricing?.cardmarket?.idProduct}))};}}));
    result.push({productId,referenceId:reference.id,name:set.name,cards});
    console.log(productId+': '+cards.length+' candidati (nessuna assegnazione)');
  }
  const japaneseSources=[...new Map(Object.values(POKEMON_MARKETS).flatMap(market=>market.japaneseSources||[]).map(source=>[source.idExpansion,source])).values()];
  await writeFile(path.join(directory,'pokemon-references.json'),JSON.stringify(result,null,2)+'\n');
  await writeFile(path.join(directory,'pokemon-japanese-sources.json'),JSON.stringify(japaneseSources,null,2)+'\n');
  return{sets:result.length,cards:result.reduce((sum,set)=>sum+set.cards.length,0),japaneseEditions:japaneseSources.length};
}

async function command(){
  const action=process.argv[2]||'audit',catalog=await loadCatalog(),target=path.join(root,'public/cardmarket-pokemon-prices.json');
  if(action==='prepare'){console.log(JSON.stringify(await prepareReferences(path.resolve(process.argv[3]||path.join(root,'temp')),catalog,process.argv.slice(4))));return;}
  if(action==='refresh'){
    const i=process.argv.indexOf('--source-dir'),directory=i>=0?process.argv[i+1]:null;if(i>=0&&!directory)throw Error('Indica la cartella dei file ufficiali Pokémon');
    const [products,prices]=directory?await Promise.all(['products','prices'].map(async name=>JSON.parse(await readFile(path.join(directory,'pokemon-'+name+'.json'),'utf8')))):await Promise.all([download(POKEMON_SOURCES.products),download(POKEMON_SOURCES.prices)]);
    const guide=buildPokemonGuide(catalog,products,prices);await writeFile(target,JSON.stringify(guide,null,2)+'\n');console.log(JSON.stringify({createdAt:guide.createdAt,...auditPokemonGuide(catalog,guide)},null,2));return;
  }
  const guide=JSON.parse(await readFile(target,'utf8')),coverage=auditPokemonGuide(catalog,guide);
  if(action==='audit')console.log(JSON.stringify(coverage,null,2));
  else if(action==='report'){const productId=process.argv[3];console.log(JSON.stringify({createdAt:guide.createdAt,entries:guide.entries.filter(entry=>!productId||entry.productId===productId)},null,2));}
  else throw Error('Usa refresh [--source-dir cartella], audit, report [prodotto] o prepare [cartella]');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))command().catch(error=>{console.error(error.message);process.exitCode=1;});
