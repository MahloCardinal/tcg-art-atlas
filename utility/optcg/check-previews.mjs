// Run from the repository root with a downloaded One Piece product list.
import fs from 'node:fs';
import {loadCatalog} from '../catalog.mjs';
import {SOURCES} from '../cardmarket.mjs';

const file='utility/cardmarket-bindings.json';
const markets=JSON.parse(fs.readFileSync(file));
const cards=new Map((await loadCatalog()).cards.map(c=>[c.id,c]));
const {products,createdAt}=JSON.parse(fs.readFileSync(process.argv[2]));
if(!products?.some(p=>p.name.includes('OP18-'))||!Number.isFinite(Date.parse(createdAt)))throw Error('Listino incompleto');
const normalize=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,'');
const index=products.map(p=>({...p,key:normalize(p.name)}));
const checkedAt=createdAt.slice(0,10);
for(const [id,edition] of Object.entries({ST37:7006,ST38:7005,EB06:null,PCC_BS7:5267,PCC_BS2:6625})){
  const market=markets[id];
  const scope=edition?index.filter(p=>p.idExpansion===edition):index;
  if(!scope.length)throw Error('Edizione assente '+edition);
  const reason='Nessun prodotto con il codice della carta nel catalogo Cardmarket del '+checkedAt+
    (edition?' per la sola edizione '+edition:'')+'. Da ricontrollare al prossimo aggiornamento.';
  const reviews=(market.exclusionReviews||[]).filter(r=>r.origin!=='product-list');
  for(const [language,rows] of Object.entries(Object.groupBy(market.unlisted,r=>r.language))){
    const cardIds=[];
    for(const row of rows){
      const code=cards.get(row.cardId).code;
      const matches=scope.filter(p=>p.key.includes(normalize(code)));
      if(matches.length){
        console.log(id,code,language,matches.map(p=>p.idProduct));
        if(row.reason?.startsWith('Nessun prodotto con il codice')||row.reason?.startsWith('Verificare la stampa nel nuovo listino')){
          row.reason='Verificare la stampa nel nuovo listino del '+checkedAt+' (ID '+matches.map(p=>p.idProduct).join(', ')+'). Confermare lingua e finitura.';
        }
      }else{
        cardIds.push(row.cardId);
        row.reason=reason;
      }
    }
    console.log(id,language,cardIds.length,'senza codice su',rows.length);
    if(cardIds.length)reviews.push({origin:'product-list',language,checkedAt,reason,sources:[SOURCES.products],cardIds});
  }
  market.exclusionReviews=reviews;
}
if(process.argv.includes('--apply'))fs.writeFileSync(file,JSON.stringify(markets,null,2)+'\n');
