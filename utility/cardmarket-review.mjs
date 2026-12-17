import {loadCatalog} from './catalog.mjs';
// Local maintenance document. Never writes to Firebase or the public site.
import {readNotes,startNotes} from './review-notes.mjs';
import path from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {missingReport,PRICE_FIELDS,SET_MARKETS,curatedBindings} from './cardmarket.mjs';
import {POKEMON_MARKETS,auditPokemonGuide,pokemonBindings} from './cardmarket-pokemon.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const views=card=>card.imageVersions||[{image:card.image,language:card.imageLanguage}];
export const REVIEW_STATES={unlisted:'Da associare — nessun candidato registrato',unverified:'Candidati da verificare',no_product:'Nessuna scheda CM trovata al controllo'};
export const reviewLanguage=language=>({en:'Inglese',ja:'Giapponese',it:'Italiano',fr:'Francese',und:'Lingua non determinata'}[language]||'Lingua non determinata');
export function marketLink(game,language,{idProduct,query,edition}={}){
  const url=new URL(`https://www.cardmarket.com/en/${game==='pokemon'?'Pokemon':'OnePiece'}/Products${idProduct?'':'/Search'}`);
  if(idProduct)url.searchParams.set('idProduct',idProduct);else url.searchParams.set('searchString',query||'');
  const code={en:1,ja:7,it:5,fr:2}[language];
  if(code)url.searchParams.set('language',code);
  if(edition&&code)url.searchParams.set('idExpansion',edition);
  return url.href;
}
export function reviewCoverage(catalog,entries){
  const markets={onepiece:SET_MARKETS,pokemon:POKEMON_MARKETS},bindings={onepiece:curatedBindings(),pokemon:pokemonBindings()};
  return ['pokemon','onepiece'].map(game=>{
    const rows=entries.filter(row=>row.game===game),configured=new Set(Object.keys(markets[game]));
    const products=new Set((catalog.cards||[]).filter(card=>card.game===game).flatMap(card=>card.productVersions?.map(p=>p.productId||p.setId)||[]));
    const associated=bindings[game].length,open=rows.filter(r=>r.status!=='no_price').length;
    const languageCoverage=[...new Set([...bindings[game].map(r=>r.language),...rows.map(r=>r.language)])].sort().map(language=>({language,associated:bindings[game].filter(r=>r.language===language).length,open:rows.filter(r=>r.language===language&&r.status!=='no_price').length}));
    return {game,configured:configured.size,partial:[...configured].filter(id=>markets[game][id].scopedCardIds),associated,open,percent:Math.round(1000*associated/(associated+open||1))/10,languageCoverage,noPrice:rows.filter(r=>r.status==='no_price').length,unconfigured:[...products].filter(id=>!configured.has(id)).sort(),byStatus:Object.fromEntries(Object.keys(REVIEW_STATES).map(s=>[s,rows.filter(r=>r.status===s).length])),byLanguage:Object.fromEntries([...new Set(rows.map(r=>r.language))].sort().map(l=>[l,rows.filter(r=>r.language===l).length]))};
  });
}
export function groupReviewEntries(entries){
  const grouped=new Map();
  for(const entry of entries){
    if(entry.status==='no_price')continue;
    const key=JSON.stringify([entry.game,entry.language,entry.status,entry.image,entry.idProduct||null,[...new Set(entry.candidateProductIds||[])].sort((a,b)=>a-b),entry.reason]);
    if(!grouped.has(key))grouped.set(key,{...entry,references:[],sources:[],checkedDates:[]});
    const row=grouped.get(key);
    row.references.push({cardId:entry.cardId,productId:entry.productId,language:entry.language,name:entry.name,code:entry.code,variantLabel:entry.variantLabel});
    row.sources=[...new Set([...row.sources,...(entry.sources||[])])].sort();
    row.checkedDates=[...new Set([...row.checkedDates,...(entry.checkedDates||[]),...(entry.checkedAt?[entry.checkedAt]:[])])].sort();
  }
  return[...grouped.values()];
}
export function pokemonMissing(catalog,guide,markets=POKEMON_MARKETS){
  const cards=new Map(catalog.cards.map(c=>[c.id,c]));
  const rows=Object.entries(markets).flatMap(([productId,market])=>(market.unlisted||[]).map(row=>({...row,productId,
    status:row.status==='no_product'&&row.checkedAt&&row.sources?.length?'no_product':row.candidateProductIds?.length?'unverified':'unlisted',
    sources:[...new Set([...(row.sources||[]),...(market.source?[market.source]:[])])],checkedAt:row.checkedAt||market.checkedAt})));
  for(const entry of guide.entries)if(!PRICE_FIELDS.some(k=>Number.isFinite(entry[k])&&entry[k]>0))rows.push({...entry,status:'no_price',checkedAt:guide.createdAt?.slice(0,10),sources:guide.sources?.prices?[guide.sources.prices]:[],reason:'Prodotto verificato; il listino ufficiale non contiene Trend, minimo o medie positivi.'});
  return rows.map(row=>{
    const card=cards.get(row.cardId),view=card&&views(card).find(v=>v.language===row.language);
    if(!view)throw Error('Caso Pokémon obsoleto o vista mancante: '+row.cardId+':'+row.language);
    const query=row.language==='ja'?card.name:[card.name,String(card.printedNumber||card.number||'').split('/')[0]].filter(Boolean).join(' ');
    return{...row,game:'pokemon',name:card.name,code:card.printedNumber||card.number||'',variantLabel:card.variantLabel||'',image:view.image,search:marketLink('pokemon',row.language,{query})};
  });
}
export function reviewHtml(catalog,entries,target=reviewOutput([]),extra=[],notes={}){
  const assets=path.relative(path.dirname(target),path.join(root,'public')).split(path.sep).join('/');
  const products=new Map(catalog.products.map(p=>[p.game+':'+p.id,p.name])),grouped=groupReviewEntries([...extra,...entries]),coverage=reviewCoverage(catalog,entries);
  const link=(url,title)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(title)}</a>`;
  const rows=grouped.map(row=>{
    const noteKey=[row.game,row.language,row.status,row.image,row.idProduct||''].join('|');
    const url=row.idProduct?marketLink(row.game,row.language,{idProduct:row.idProduct}):row.search||marketLink(row.game,row.language,{query:row.code||row.name});
    const candidates=(row.candidateProductIds||[]).map(id=>link(marketLink(row.game,row.language,{idProduct:id}),'Candidato '+id)).join(' · ');
    const names=[...new Set(row.references.map(r=>r.name))].join(' / '),codes=[...new Set(row.references.map(r=>r.code).filter(Boolean))].join(' / '),sets=[...new Set(row.references.map(r=>products.get(row.game+':'+r.productId)||r.productId))].join(', ');
    const identifiers=row.references.map(r=>esc(r.cardId)+' · '+esc(r.productId)+' · '+esc(r.language)).join('<br>');
    const searches=row.status!=='scan'&&row.game==='onepiece'&&!row.idProduct?` · ${link(marketLink(row.game,row.language,{query:row.code,edition:SET_MARKETS[row.productId]?.editions[row.language]}),'Cerca codice nell’edizione')} · ${link(marketLink(row.game,row.language,{query:row.name}),'Cerca per nome')}`:'';
    const evidence=row.sources.length||row.checkedDates.length?`<div class="evidence">${row.checkedDates.length?'<p>Controlli: '+row.checkedDates.map(esc).join(', ')+'</p>':''}${row.sources.map((source,i)=>link(source,'Fonte '+(i+1))).join(' · ')}</div>`:'';
    return `<article class="entry" data-game="${esc(row.game)}" data-language="${esc(row.language)}" data-status="${esc(row.status)}"><a class="scan" href="${esc(assets)}/${esc(row.image)}" target="_blank"><img loading="lazy" src="${esc(assets)}/${esc(row.image)}" alt="${esc(row.name)}"></a><div><h2>${esc(names)} <small>${esc(codes)}</small></h2><p>${esc(sets)} · ${reviewLanguage(row.language)}${row.variantLabel?' · '+esc(row.variantLabel):''}</p><p><strong>${({scan:'Scansione da sostituire',visual:'Prezzo associato da controllare'})[row.status]||REVIEW_STATES[row.status]||'Stato da verificare'}</strong></p><p>${esc(row.reason)}</p>${evidence}<p>${row.status==='scan'?'':link(url,row.idProduct?'Pagina CardMarket':'Ricerca CardMarket')}${searches}${candidates?' · '+candidates:''}</p><p class="identifier">${identifiers}</p><label>Commento<textarea rows="2" data-note="${esc(noteKey)}" placeholder="Indica la correzione o incolla un link"></textarea></label></div></article>`;
  }).join('\n');
  const summaries=coverage.map(row=>`<section class="summary"><h2>${row.game==='pokemon'?'Pokémon':'One Piece'}</h2><p>${row.configured} mercati configurati · ${row.associated} associazioni (${row.percent}% dei riferimenti nei mercati configurati) · ${row.open} riferimenti da risolvere</p><p>${Object.entries(row.byStatus).map(([s,n])=>esc(REVIEW_STATES[s])+': '+n).join(' · ')}</p><p>${row.languageCoverage.map(r=>reviewLanguage(r.language)+': '+r.associated+' associati / '+r.open+' aperti').join(' · ')}</p>${row.partial.length?'<p>Copertura parziale: '+row.partial.map(id=>esc(products.get(row.game+':'+id)||id)).join(', ')+'. Il conteggio include solo le stampe verificate in questi prodotti.</p>':''}<details><summary>${row.unconfigured.length} prodotti con carte e senza mercato configurato</summary><p>${row.unconfigured.map(id=>esc(products.get(row.game+':'+id)||id)).join(', ')||'Nessuno'}</p></details></section>`).join('');
  return `<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Carte da verificare</title><style>body{font:15px/1.5 system-ui,sans-serif;max-width:1100px;margin:auto;padding:24px;color:#18202a;background:#f6f7f9}h1{font-size:28px}h2{font-size:19px;margin:0}p{margin:8px 0}small,.identifier{font-size:12px;color:#536172}.toolbar{display:flex;flex-wrap:wrap;gap:10px;position:sticky;top:0;background:#f6f7f9;padding:16px 0}input,select{font:inherit;padding:8px;border:1px solid #aeb8c4;border-radius:6px}input{flex:1;min-width:190px}.summary,.entry{background:white;border:1px solid #d5dce3;padding:18px;border-radius:10px;margin:14px 0}.entry{display:flex;gap:20px}.scan{flex:0 0 120px}.scan img{width:120px;height:170px;object-fit:contain}a{color:#155a98}.identifier{overflow-wrap:anywhere}.evidence{border-left:3px solid #b77c8b;padding-left:10px}[hidden]{display:none!important}@media(max-width:550px){body{padding:12px}.entry{gap:12px;padding:12px}.scan{flex-basis:80px}.scan img{width:80px;height:115px}h2{font-size:17px}}textarea{font:inherit;box-sizing:border-box;width:100%;padding:9px;border-radius:7px;border:1px solid #bec7d4;display:block;margin-top:5px;resize:vertical}textarea:focus{outline:2px solid #1964a2}.entry>div{flex:1;min-width:0;overflow-wrap:anywhere}.toolbar{z-index:2}button{background:#173e69;color:white;font:inherit;border:0;border-radius:6px;padding:8px 14px;cursor:pointer}#save-status{flex-basis:100%}#commented{min-width:auto;flex:none}label{font-weight:600}textarea{font-weight:400}</style><h1>Carte da verificare</h1><p>${grouped.length} casi tra immagini e prezzi · ${coverage.reduce((total,row)=>total+row.open,0)} riferimenti di prezzo da risolvere. Le ricerche e i candidati sono piste diagnostiche, senza associazioni automatiche.</p><p>I prodotti senza mercato configurato possono essere esclusi intenzionalmente: non sono conteggiati come risolti. “Nessuna scheda trovata” indica un controllo datato e ripetibile, non un’assenza definitiva.</p>${summaries}<p>Le bozze restano nel browser. Per condividere i commenti salva questo HTML nella cartella utility sostituendo il file originale. Se il browser scarica una copia, spostala al posto dell’originale.</p><label>Altri problemi o carte non in elenco<textarea data-note="generale" placeholder="Specifica gioco, carta, codice e lingua"></textarea></label><h2>Osservazioni da index locale</h2><div id="local-observations"></div><div id="other-notes" hidden></div><div class="toolbar"><input id="search" type="search" aria-label="Cerca nei casi" placeholder="Carta, numero, espansione o motivo"><select id="game" aria-label="Gioco"><option value="">Entrambi i giochi</option><option value="pokemon">Pokémon</option><option value="onepiece">One Piece</option></select><select id="language" aria-label="Lingua"><option value="">Tutte le lingue</option><option value="en">Inglese</option><option value="ja">Giapponese</option><option value="und">Lingua non determinata</option></select><select id="status" aria-label="Stato"><option value="">Tutti gli stati</option><option value="scan">Immagini</option><option value="visual">Prezzi da confermare</option>${Object.entries(REVIEW_STATES).map(([s,label])=>`<option value="${s}">${label}</option>`).join('')}</select><label><input id="commented" type="checkbox"> Con commenti</label><button id="save-html">Salva HTML</button><small id="save-status" role="status"></small></div><p id="count" role="status"></p><main>${rows}</main><script id="review-notes" type="application/json">${JSON.stringify(notes,null,2).replaceAll('<','\\u003c')}</script><script>(${startNotes.toString()})();const rows=[...document.querySelectorAll('.entry')],controls=['search','game','language','status'].map(id=>document.getElementById(id)),text=rows.map(r=>r.textContent.toLocaleLowerCase('it'));function filter(){const[q,g,l,s]=controls.map(c=>c.value.trim().toLocaleLowerCase('it'));let count=0;rows.forEach((r,i)=>{const note=r.querySelector('textarea').value.trim().toLocaleLowerCase('it');r.hidden=!!((document.getElementById('commented').checked&&!note)||(g&&r.dataset.game!==g)||(l&&r.dataset.language!==l)||(s&&r.dataset.status!==s)||(q&&!text[i].includes(q)&&!note.includes(q)));if(!r.hidden)count++;});document.getElementById('count').textContent=count+' casi visualizzati su '+rows.length;}for(const c of [...controls,document.getElementById('commented')])c.addEventListener('input',filter);filter();</script></html>\n`;
}
export function reviewOutput(args){
  if(!args.length)return path.join(root,'utility','cardmarket-da-verificare.html');
  if(args[0]==='--output'&&args.length===2)return path.resolve(args[1]);
  if(args.length===1&&!args[0].startsWith('-'))return path.resolve(args[0]);
  throw Error('Usa cardmarket-review.mjs [percorso | --output percorso]');
}

async function main(){

  const catalog=await loadCatalog(),pokemon=JSON.parse(await readFile(path.join(root,'public/cardmarket-pokemon-prices.json'),'utf8')),op=JSON.parse(await readFile(path.join(root,'public/cardmarket-prices.json'),'utf8'));
  auditPokemonGuide(catalog,pokemon);
  const cards=new Map(catalog.cards.map(c=>[c.id,c]));
  const entries=[...pokemonMissing(catalog,pokemon),...missingReport(catalog,'all',op).entries.map(row=>{
    const card=cards.get(row.cardId),view=views(card).find(v=>v.language===row.language);const query=new URL('https://www.cardmarket.com/en/OnePiece/Products/Search');query.searchParams.set('searchString',card.code);if({en:1,ja:7}[row.language])query.searchParams.set('language',{en:1,ja:7}[row.language]);
    return{...row,game:'onepiece',image:view.image,search:query.href};
  })];
  const target=reviewOutput(process.argv.slice(2));
  const extra=[];
  for(const row of JSON.parse(await readFile(path.join(root,'utility/optcg/processed.json'),'utf8'))){
    const c=cards.get(row.id);
    if(!row.reference&&c)extra.push({cardId:c.id,productId:c.productVersions[0].productId,game:c.game,name:c.name,code:c.code,image:c.image,language:c.imageLanguage,status:'scan',reason:'Cercare una scansione originale della stessa stampa. Verificare lingua, bordo, timbro e finitura.'});
  }
  for(const b of pokemonBindings().filter(b=>b.language==='en'&&b.matchedBy==='release-group')){
    const c=cards.get(b.cardId);
    extra.push({...b,game:'pokemon',code:c.imageVersions.find(v=>v.language==='en').printedNumber,name:c.name,status:'visual',reason:b.evidence});
  }
  const old=await readFile(target,'utf8').catch(e=>{if(e.code!=='ENOENT')throw e;return ''});
  const grouped=groupReviewEntries([...extra,...entries]);
  await writeFile(target,reviewHtml(catalog,entries,target,extra,readNotes(old)));console.log(JSON.stringify({file:target,pokemon:grouped.filter(e=>e.game==='pokemon').length,onepiece:grouped.filter(e=>e.game==='onepiece').length,references:grouped.reduce((n,row)=>n+row.references.length,0)}));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1;});
