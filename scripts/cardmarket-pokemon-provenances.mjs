import path from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {pokemonNameKey,pokemonCardNameKey,pokemonSourceEvidence} from './cardmarket-pokemon.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const inventory=id=>'https://www.cardmarket.com/en/Pokemon/Products/Singles?idExpansion='+id;
const views=card=>card.imageVersions||[{image:card.image,language:card.imageLanguage}];
const folder=image=>image?.split('/')[2];
const number=card=>String(card.printedNumber||card.number||'').split('/')[0].replace(/^0+(?=\d)/,'');

// Only the curated folder/edition table determines the Japanese source. Name
// matching never searches another edition or copies an international price.
export function provenanceCandidates(catalog,productsData,table){
  const products=new Map(productsData.products.map(p=>[p.idProduct,p]));
  const editions=new Map(),existing=new Map(),imageBindings=new Map(),imageMetacards=new Map();
  for(const p of products.values())if(p.idCategory===51&&!table.excludedProducts?.[p.idProduct]){
    const key=p.idExpansion+':'+pokemonNameKey(p.name);
    if(!editions.has(key))editions.set(key,[]);editions.get(key).push(p);
  }
  const cards=new Map(catalog.cards.map(c=>[c.id,c]));
  for(const [name,provenance]of Object.entries(table.japaneseProvenances||{})){
    if(!/^[A-Z0-9_]+$/.test(name)||!/^\d{4}-\d{2}-\d{2}$/.test(provenance.checkedAt)||!provenance.editions?.length||provenance.editions.some(e=>!Number.isInteger(e.idExpansion)||e.idExpansion<=0||!e.name?.trim()||e.source!==inventory(e.idExpansion)))throw Error('Provenienza curata non valida: '+name);
  }
  for(const [productId,market]of Object.entries(table.markets))for(const b of market.bindings){
    existing.set(b.cardId+':'+productId+':'+b.language,b);
    if(b.language==='ja'){
      if(!imageBindings.has(b.image))imageBindings.set(b.image,[]);imageBindings.get(b.image).push(b);
    }else{
      const meta=products.get(b.idProduct)?.idMetacard;
      if(meta)for(const v of views(cards.get(b.cardId)||{}).filter(v=>v.language==='ja')){
        if(!imageMetacards.has(v.image))imageMetacards.set(v.image,new Set());imageMetacards.get(v.image).add(meta);
      }
    }
  }
  const result=[];
  for(const card of catalog.cards.filter(c=>c.game==='pokemon'))for(const view of views(card).filter(v=>v.language==='ja')){
    const provenance=table.japaneseProvenances?.[folder(view.image)];if(!provenance)continue;
    for(const product of card.productVersions.filter(p=>p.languages.includes('ja')&&(table.markets[p.productId]||p.productId.startsWith('jp_')))){
      if(existing.has(card.id+':'+product.productId+':ja'))continue;
      const candidates=provenance.editions.flatMap(e=>editions.get(e.idExpansion+':'+pokemonCardNameKey(card))||[]);
      let selected,matchedBy;
      const override=provenance.products?.[view.image.split('/').at(-1)];
      const imageIssue=provenance.imageIssues?.[view.image.split('/').at(-1)];
      if(override){
        const p=products.get(override.idProduct);
        if(!p||p.idCategory!==51||!provenance.editions.some(e=>e.idExpansion===p.idExpansion)||!pokemonSourceEvidence(override.source,p.idExpansion))throw Error('Riferimento curato non valido: '+view.image);
        selected=p;matchedBy='curated-product';
      }
      const sameImage=(imageBindings.get(view.image)||[]).filter(b=>provenance.editions.some(e=>e.idExpansion===b.idExpansion));
      if(!selected&&!imageIssue&&new Set(sameImage.map(b=>b.idProduct)).size===1){selected=products.get(sameImage[0].idProduct);matchedBy='same-source-and-image';}
      // Stamps and other explicit special printings require an exact product
      // proof. First edition/unlimited/no-rarity use the source's aggregate SKU.
      const special=/STAMP|STAFF|WINNER|JUMBO|OVERSIZED|WORLD_CHAMP|SIGNED|MIRROR/i.test(view.image);
      if(!selected&&!special&&!imageIssue&&candidates.length===1){selected=candidates[0];matchedBy='source-and-unique-name';}
      if(!selected&&!special&&!imageIssue){
        const meta=imageMetacards.get(view.image),same=candidates.filter(p=>meta?.has(p.idMetacard));
        if(same.length===1){selected=same[0];matchedBy='source-and-metacard';}
      }
      result.push({cardId:card.id,productId:product.productId,image:view.image,language:'ja',name:card.name,number:number(card),
        candidates:candidates.map(p=>p.idProduct),...(selected?{idProduct:selected.idProduct,idExpansion:selected.idExpansion,catalogName:selected.name,matchedBy,
          source:override?.source||inventory(selected.idExpansion),sourceName:provenance.editions.find(e=>e.idExpansion===selected.idExpansion).name,...(override?.marketNumber?{marketNumber:override.marketNumber}:{}),...(override?.imageVerification?{imageVerification:override.imageVerification}:{})}:{}),
        reason:imageIssue|| (special?'La stampa speciale richiede la relativa scheda CardMarket.':candidates.length?'Più schede nella raccolta CardMarket: scegliere la versione.':'Nessuna scheda con questo nome nel catalogo ufficiale della raccolta CardMarket.')});
    }
  }
  // Propagate an exact image match within this plan too: translated aliases
  // must not require a second application to discover the same Japanese SKU.
  const resolvedImages=new Map();
  for(const row of result.filter(r=>r.idProduct)){
    if(!resolvedImages.has(row.image))resolvedImages.set(row.image,[]);resolvedImages.get(row.image).push(row);
  }
  for(const row of result.filter(r=>!r.idProduct)){
    const provenance=table.japaneseProvenances[folder(row.image)],same=resolvedImages.get(row.image)||[];
    if(provenance.imageIssues?.[row.image.split('/').at(-1)]||new Set(same.map(r=>r.idProduct)).size!==1)continue;
    const selected=same[0];
    Object.assign(row,{idProduct:selected.idProduct,idExpansion:selected.idExpansion,catalogName:selected.catalogName,sourceName:selected.sourceName,source:inventory(selected.idExpansion),matchedBy:'same-source-and-image'});
  }
  return result;
}

export function applyProvenances(catalog,productsData,input){
  const table=structuredClone(input),rows=provenanceCandidates(catalog,productsData,table),resolved=rows.filter(r=>r.idProduct);
  const localProducts=new Map(catalog.products.map(p=>[p.id,p]));
  for(const row of resolved){
    const market=table.markets[row.productId]||=({referenceName:localProducts.get(row.productId)?.name||row.sourceName,editions:{ja:[]},source:inventory(row.idExpansion),checkedAt:table.japaneseProvenances[folder(row.image)].checkedAt,bindings:[],unlisted:[],japaneseSources:[]});
    market.editions.ja=[...new Set([].concat(market.editions.ja||[],row.idExpansion))];
    market.japaneseSources||=[];
    if(!market.japaneseSources.some(s=>s.idExpansion===row.idExpansion))market.japaneseSources.push({idExpansion:row.idExpansion,name:row.sourceName,source:inventory(row.idExpansion)});
    const source=market.japaneseSources.find(s=>s.idExpansion===row.idExpansion);
    market.bindings.push({cardId:row.cardId,idProduct:row.idProduct,number:row.number,catalogName:row.catalogName,image:row.image,printing:'product',language:'ja',idExpansion:row.idExpansion,sourceName:source.name,source:row.source,
      sourceVerification:{matchedBy:row.matchedBy,source:row.source},...(row.marketNumber?{marketNumber:row.marketNumber}:{}),...(row.imageVerification?{imageVerification:row.imageVerification}:{}),
      ...(pokemonNameKey(row.catalogName)!==pokemonCardNameKey(catalog.cards.find(c=>c.id===row.cardId))?{nameAlias:{localName:row.name,marketName:row.catalogName,reason:'Stessa scansione già associata o scheda esplicita della provenienza CardMarket.'}}:{})});
  }
  const rowIndex=new Map(rows.map(r=>[r.cardId+':'+r.productId+':ja',r]));
  // Rebuild exclusions for every print of the newly included markets as well
  // as the old ones, so resolved rows disappear from the maintenance document.
  for(const [productId,market]of Object.entries(table.markets)){
    const bound=new Set(market.bindings.map(b=>b.cardId+':'+b.language)),old=new Map((market.unlisted||[]).map(r=>[r.cardId+':'+r.language,r]));
    market.unlisted=[];
    for(const card of catalog.cards.filter(c=>c.game==='pokemon'&&c.productVersions.some(p=>p.productId===productId)))for(const view of views(card)){
      if(!market.editions[view.language]||!card.productVersions.some(p=>p.productId===productId&&p.languages.includes(view.language))||bound.has(card.id+':'+view.language))continue;
      const row=rowIndex.get(card.id+':'+productId+':'+view.language);
      const previous=old.get(card.id+':'+view.language);
      market.unlisted.push(row?{cardId:card.id,language:view.language,reason:/STAMP|STAFF|WINNER|JUMBO|OVERSIZED|WORLD_CHAMP|SIGNED|MIRROR/i.test(view.image)&&previous?previous.reason:row.reason,...(row.candidates.length?{candidateProductIds:row.candidates}:{})}:previous||{cardId:card.id,language:view.language,reason:'Provenienza CardMarket da associare.'});
    }
  }
  // Multiple local views may intentionally refer to the same CM SKU, e.g.
  // Japanese cards reused by English expansions or first/unlimited editions.
  const grouped=new Map();
  for(const market of Object.values(table.markets))for(const b of market.bindings)if(b.language==='ja'){
    if(!grouped.has(b.idProduct))grouped.set(b.idProduct,[]);grouped.get(b.idProduct).push(b);
  }
  table.sharedProducts||={};
  const addedIds=new Set(resolved.map(r=>r.idProduct));
  for(const [id,bindings]of grouped)if(bindings.length>1&&addedIds.has(id)){
    const previous=table.sharedProducts[id];
    table.sharedProducts[id]={...previous,language:'ja',idExpansion:bindings[0].idExpansion,images:[...new Set([...(previous?.images||[]),...bindings.map(b=>b.image)])],cardIds:[...new Set([...(previous?.cardIds||[]),...bindings.map(b=>b.cardId)])],source:previous?.source||inventory(bindings[0].idExpansion),reason:previous?.reason||'Riferimento aggregato CardMarket della stessa carta nella provenienza giapponese; numerazioni locali e prima edizione/unlimited non creano una scheda distinta.'};
  }
  return{table,resolved:resolved.length,pending:rows.length-resolved.length};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const directory=path.resolve(process.argv[2]||'temp'),apply=process.argv.includes('--apply');
  const raw=(await readFile(path.join(root,'public/catalog.js'),'utf8')).trim(),catalog=JSON.parse(raw.slice('globalThis.TCG_ART_ATLAS_CATALOG='.length,-1));
  const table=JSON.parse(await readFile(path.join(root,'scripts/cardmarket-pokemon-bindings.json'),'utf8'));
  const products=JSON.parse(await readFile(path.join(directory,'pokemon-products.json'),'utf8'));
  const rows=provenanceCandidates(catalog,products,table);
  await writeFile(path.join(directory,'pokemon-provenance-candidates.json'),JSON.stringify(rows,null,2)+'\n');
  if(apply){const result=applyProvenances(catalog,products,table);await writeFile(path.join(root,'scripts/cardmarket-pokemon-bindings.json'),JSON.stringify(result.table,null,2)+'\n');}
  console.log(JSON.stringify({resolved:rows.filter(r=>r.idProduct).length,pending:rows.filter(r=>!r.idProduct).length,applied:apply}));
}
