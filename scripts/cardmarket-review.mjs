// Local maintenance document. Never writes to Firebase or the public site.
import path from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {missingReport,PRICE_FIELDS} from './cardmarket.mjs';
import {POKEMON_MARKETS,auditPokemonGuide} from './cardmarket-pokemon.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const views=card=>card.imageVersions||[{image:card.image,language:card.imageLanguage}];
export function groupReviewEntries(entries){
  const grouped=new Map();
  for(const entry of entries){
    const key=JSON.stringify([entry.game,entry.language,entry.status,entry.image,entry.idProduct||null,[...new Set(entry.candidateProductIds||[])].sort((a,b)=>a-b),entry.reason]);
    if(!grouped.has(key))grouped.set(key,{...entry,references:[]});
    grouped.get(key).references.push({cardId:entry.cardId,productId:entry.productId,language:entry.language,name:entry.name,code:entry.code,variantLabel:entry.variantLabel});
  }
  return[...grouped.values()];
}
export function pokemonMissing(catalog,guide,markets=POKEMON_MARKETS){
  const cards=new Map(catalog.cards.map(c=>[c.id,c]));
  const rows=Object.entries(markets).flatMap(([productId,market])=>(market.unlisted||[]).map(row=>({...row,productId,status:'unverified'})));
  for(const entry of guide.entries)if(!PRICE_FIELDS.some(k=>Number.isFinite(entry[k])&&entry[k]>0))rows.push({...entry,status:'no_price',reason:'Prodotto verificato; il listino ufficiale non contiene Trend, minimo o medie positivi.'});
  return rows.map(row=>{
    const card=cards.get(row.cardId),view=views(card).find(v=>v.language===row.language);
    const query=new URL('https://www.cardmarket.com/en/Pokemon/Products/Search');query.searchParams.set('searchString',row.language==='ja'?card.name:card.name+' '+String(card.printedNumber||card.number||''));query.searchParams.set('language',row.language==='ja'?'7':'1');
    return{...row,game:'pokemon',name:card.name,code:card.printedNumber||card.number||'',variantLabel:card.variantLabel||'',image:view.image,search:query.href};
  });
}
export function reviewHtml(catalog,entries){
  const products=new Map(catalog.products.map(p=>[p.id,p.name]));
  const grouped=groupReviewEntries(entries);
  const rows=grouped.map(row=>{
    const game=row.game==='pokemon'?'Pokemon':'OnePiece',url=row.idProduct?'https://www.cardmarket.com/'+game+'/Products?idProduct='+row.idProduct+'&language='+(row.language==='ja'?'7':'1'):row.search;
    const candidates=(row.candidateProductIds||[]).map(id=>'<a target="_blank" rel="noopener" href="https://www.cardmarket.com/'+game+'/Products?idProduct='+id+'&amp;language='+(row.language==='ja'?'7':'1')+'">Candidato '+id+'</a>').join(' · ');
    const names=[...new Set(row.references.map(r=>r.name))].join(' / '),codes=[...new Set(row.references.map(r=>r.code).filter(Boolean))].join(' / '),sets=[...new Set(row.references.map(r=>products.get(r.productId)||r.productId))].join(', ');
    const identifiers=row.references.map(r=>esc(r.cardId)+' · '+esc(r.productId)+' · '+r.language).join('<br>');
    return '<article class="entry" data-game="'+row.game+'" data-language="'+row.language+'"><a class="scan" href="public/'+esc(row.image)+'" target="_blank"><img loading="lazy" src="public/'+esc(row.image)+'" alt="'+esc(row.name)+'"></a><div><h2>'+esc(names)+' <small>'+esc(codes)+'</small></h2><p>'+esc(sets)+' · '+(row.language==='ja'?'Giapponese':'Inglese')+(row.variantLabel?' · '+esc(row.variantLabel):'')+'</p><p><strong>'+(row.status==='no_price'?'Prodotto associato, prezzo non disponibile':'Associazione da confermare')+'</strong></p><p>'+esc(row.reason)+'</p><p><a target="_blank" rel="noopener" href="'+esc(url)+'">'+(row.idProduct?'Pagina CardMarket':'Ricerca CardMarket')+'</a>'+(candidates?' · '+candidates:'')+'</p><p class="identifier">'+identifiers+'</p></div></article>';
  }).join('\n');
  return '<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CardMarket — casi da verificare</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:1100px;margin:auto;padding:24px;color:#18202a;background:#f6f7f9}h1{font-size:28px}h2{font-size:20px;margin:0}p{margin:8px 0}small,.identifier{font-size:13px;color:#536172}.toolbar{display:flex;flex-wrap:wrap;gap:12px;position:sticky;top:0;background:#f6f7f9;padding:16px 0}input,select{font:inherit;padding:8px;border:1px solid #aeb8c4;border-radius:6px}input{flex:1;min-width:190px}.entry{display:flex;gap:20px;background:white;border:1px solid #d5dce3;padding:18px;border-radius:10px;margin:14px 0}.scan{flex:0 0 120px}.scan img{width:120px;height:170px;object-fit:contain}a{color:#155a98}.identifier{overflow-wrap:anywhere}[hidden]{display:none!important}@media(max-width:550px){body{padding:12px}.entry{gap:12px;padding:12px}.scan{flex-basis:80px}.scan img{width:80px;height:115px}h2{font-size:17px}}</style><h1>CardMarket — casi da verificare</h1><p>Elenco dei casi aperti nei set già lavorati, Pokémon e One Piece. I set ancora da associare non sono inclusi. Una ricerca non equivale a una scheda verificata.</p><p>Per proporre una soluzione, indica l’ID riportato sotto la carta, espansione, lingua e link del prodotto CardMarket. Le righe risolte scompaiono alla rigenerazione del documento.</p><div class="toolbar"><input id="search" type="search" aria-label="Cerca nei casi" placeholder="Carta, numero, espansione o motivo"><select id="game" aria-label="Gioco"><option value="">Entrambi i giochi</option><option value="pokemon" selected>Pokémon</option><option value="onepiece">One Piece</option></select><select id="language" aria-label="Lingua"><option value="">Entrambe le lingue</option><option value="en">Inglese</option><option value="ja">Giapponese</option></select></div><p id="count" role="status"></p><main>'+rows+'</main><script>const rows=[...document.querySelectorAll(".entry")],search=document.querySelector("#search"),game=document.querySelector("#game"),language=document.querySelector("#language");const text=rows.map(r=>r.textContent.toLocaleLowerCase("it"));function filter(){const q=search.value.toLocaleLowerCase("it").trim();let count=0;rows.forEach((r,i)=>{r.hidden=!!((game.value&&r.dataset.game!==game.value)||(language.value&&r.dataset.language!==language.value)||(q&&!text[i].includes(q)));if(!r.hidden)count++;});document.querySelector("#count").textContent=count+" casi visualizzati su "+rows.length;}for(const control of[search,game,language])control.addEventListener("input",filter);filter();</script></html>\n';
}
async function main(){
  const source=(await readFile(path.join(root,'public/catalog.js'),'utf8')).trim(),prefix='globalThis.TCG_ART_ATLAS_CATALOG=';
  if(!source.startsWith(prefix)||!source.endsWith(';'))throw Error('Catalogo locale non valido');
  const catalog=JSON.parse(source.slice(prefix.length,-1)),pokemon=JSON.parse(await readFile(path.join(root,'public/cardmarket-pokemon-prices.json'),'utf8')),op=JSON.parse(await readFile(path.join(root,'public/cardmarket-prices.json'),'utf8'));
  auditPokemonGuide(catalog,pokemon);
  const cards=new Map(catalog.cards.map(c=>[c.id,c]));
  const entries=[...pokemonMissing(catalog,pokemon),...missingReport(catalog,'all',op).entries.map(row=>{
    const card=cards.get(row.cardId),view=views(card).find(v=>v.language===row.language);const query=new URL('https://www.cardmarket.com/en/OnePiece/Products/Search');query.searchParams.set('searchString',card.code);query.searchParams.set('language',row.language==='ja'?'7':'1');
    return{...row,game:'onepiece',image:view.image,search:query.href};
  })];
  const target=path.resolve(process.argv[2]||path.join(root,'cardmarket-da-verificare.html'));
  const grouped=groupReviewEntries(entries);
  await writeFile(target,reviewHtml(catalog,entries));console.log(JSON.stringify({file:target,pokemon:grouped.filter(e=>e.game==='pokemon').length,onepiece:grouped.filter(e=>e.game==='onepiece').length,references:entries.length}));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1;});
