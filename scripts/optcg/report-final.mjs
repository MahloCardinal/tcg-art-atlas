import {series} from './series-data.mjs';
import {loadCatalog} from '../catalog.mjs';
import fs from 'node:fs';
const d=await loadCatalog(),by=new Map(d.cards.map(c=>[c.id,c])),links=JSON.parse(fs.readFileSync('scripts/optcg/linked.json')),map=new Map(links.map(([s,id,k])=>[s+'/'+id,by.get(k)]));
const e=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const processing=new Map(JSON.parse(fs.readFileSync('scripts/optcg/processed.json')).map(row=>[row.id,row]));
function scanLabel(id){
  const row=processing.get(id);
  if(!row)return 'Associata';
  if(!row.reference)return 'Ricostruita';
  if(!row.method)return 'Ritaglio locale';
  return '<a href="'+e(row.reference)+'">'+(row.method==='full'?'Immagine completa':'Ritaglio esterno')+'</a>';
}
const scans=[...processing.values()].filter(r=>!r.reference).map(r=>{
  const c=by.get(r.id);
  if(!c)return '';
  return '<figure><img loading="lazy" src="../public/'+e(c.image)+'" alt="'+e(c.code)+'"><figcaption>'+e(c.code)+' · '+e(c.setId)+'<br>'+e(c.name)+'</figcaption></figure>';
}).join('');
let n=0,fresh=new Set();
let body=series.map(s=>{
let rows=s.cards.map(r=>{
let c=map.get(s.slug+'/'+r.id);if(!c)throw Error(r.id);
n++;let added=c.id.startsWith('op-optcg-');if(added)fresh.add(c.id);
return '<tr><td>'+e(r.code)+'</td><td><a href="https://optcg.app'+e(r.url)+'">'+e(r.name)+'</a></td><td>'+e(c.seriesSetId||c.setId)+'</td><td>'+e(c.id)+'</td><td>'+scanLabel(c.id)+'</td></tr>'}).join('');
return '<details><summary>'+e(s.group)+' · '+e(s.name)+' ('+s.cards.length+')</summary><table><tr><th>Codice</th><th>OP.TCG</th><th>Set locale</th><th>ID locale</th><th>Voce</th></tr>'+rows+'</table></details>'}).join('');
console.log(n,series.length,fresh.size);
fs.mkdirSync('temp',{recursive:true});
fs.writeFileSync('temp/onepiece-aggiornamento.html',`<!doctype html><html lang="it"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>One Piece · Mappa OP.TCG</title><style>body{background:#171923;color:white;font:16px system-ui;max-width:1200px;margin:auto;padding:3vw}a{color:#ff95bd}details{margin:.5em 0;background:#292d3b;border-radius:8px;overflow:auto}summary{cursor:pointer;padding:1em;font-weight:600}input{width:100%;padding:1em;box-sizing:border-box;border-radius:8px}td,th{padding:.6em;text-align:left;border-top:1px solid #444}table{width:100%;font-size:14px;border-collapse:collapse}section{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}figure{margin:0}figure img{width:100%}figcaption{font-size:13px}</style><h1>One Piece · Mappa OP.TCG</h1><p>${series.length} serie · ${n} riferimenti · ${fresh.size} nuove schede distinte · ${[...processing.values()].filter(r=>r.method==="full").length} immagini complete · ${[...processing.values()].filter(r=>r.method==="patch").length} ritagli esterni</p><p>I nomi delle carte aprono OP.TCG. Più riferimenti possono condividere una scheda locale. Le associazioni automatiche non certificano la corrispondenza visiva di ogni variante.</p><details><summary>Scansioni ricostruite da sostituire quando disponibile un originale pulito (${[...processing.values()].filter(r=>!r.reference).length})</summary><section>${scans}</section></details><input type=search placeholder="Cerca per serie, codice, nome o ID"><main>${body}</main><script>document.querySelector('input').oninput=function(){let q=this.value.trim().toLowerCase();for(let d of document.querySelectorAll('main details')){let all=d.firstChild.textContent.toLowerCase().includes(q),found=all;for(let r of d.querySelectorAll('tr:has(td)')){r.hidden=!all&&!r.textContent.toLowerCase().includes(q);found||=!r.hidden}d.hidden=!found;d.open=!!q&&found}}</script></html>`)

