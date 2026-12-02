import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {marketCode,marketSearches,candidateProducts,SET_MARKETS,curatedBindings,auditMappings,buildGuide,missingReport} from './cardmarket.mjs';
import {referenceIndex,primaryIndex,imageDistance,printingDistance} from './cardmarket-images.mjs';

const raw=(await readFile(new URL('../public/catalog.js',import.meta.url),'utf8')).trim();
const catalog=JSON.parse(raw.slice('globalThis.TCG_ART_ATLAS_CATALOG='.length,-1));

test('Codici CardMarket: starter, ristampe, spazi e DON!! mantengono la loro identità',()=>{
  for(const [name,code] of [['Luffy (ST01-001)','ST01-001'],['Uta ( ST11-001)','ST11-001'],['Sanji (PRB02-001)','PRB02-001'],['Nami (EB05-018)','EB05-018'],['DON!! (PRB02 - Marco)','DON!!'],['Don!! (ST01)','DON!!']])assert.equal(marketCode({name}),code);
  assert.equal(marketCode({name:'Starter Deck ST01'}),'','Un prodotto sigillato non è una carta');
});

test('Una voce senza fotografia resta indicizzata, senza inventare un’immagine',()=>{
  const html='<li class="tile" data-id="op-5237~123" data-label="ST01-001" data-href="/one-piece/deck/luffy-st01-001-v2/"><span>No picture yet</span></li>';
  const [reference]=referenceIndex(html,'https://holotrends.com/one-piece/deck/','en');
  assert.equal(reference.idProduct,123);assert.equal(reference.version,2);assert.equal(reference.image,null);
  assert.throws(()=>referenceIndex(html.replace('/one-piece/deck/luffy-st01-001-v2/','https://example.com/card/'),'https://holotrends.com/one-piece/deck/','en'),/fuori dal sito/);
});

test('La pagina originale conferma ID e numero V senza riusare i numeri obsoleti degli indici esterni',()=>{
  const html='<a href="https://www.cardmarket.com/it/OnePiece/Products/Singles/The-Best/Donquixote-Family-OP04-036-V3" class="card text-center"><img src="./saved_files/799275.jpg" alt="Donquixote Family (OP04-036) (V.3)"></a>';
  const [reference]=primaryIndex(html);assert.equal(reference.idProduct,799275);assert.equal(reference.version,3);assert.equal(reference.code,'OP04-036');
  assert.throws(()=>primaryIndex(html.replace('www.cardmarket.com','example.com')),/fuori da CardMarket/);
  assert.deepEqual(primaryIndex(html.replace('799275.jpg','transparent.gif')),[]);
});

test('Una ricerca che rinvia alla carta riconosce il dettaglio e il numero stampato, mentre un accesso richiesto non è un risultato vuoto',()=>{
  const url='https://www.cardmarket.com/it/OnePiece/Products/Singles/Starter-Deck-RedBlack-Sabo/Koala-OP13-019';
  const html='<h1>Koala (OP13-019)</h1><a href="https://support.cardmarket.com/tickets/new?category=Other&amp;idReference=900561">Support</a><img src="https://product-images.s3.cardmarket.com/1621/ST35/900561/900561.jpg" alt="Koala (OP13-019)"><dl><dt>Numero</dt><dd>OP13-081</dd></dl>';
  const [reference]=primaryIndex(html,url);assert.equal(reference.idProduct,900561);assert.equal(reference.code,'OP13-081');assert.equal(reference.titleCode,'OP13-019');
  assert.throws(()=>primaryIndex('<body>Please login and retry.</body>',url),/richiede l’accesso/);
  assert.throws(()=>primaryIndex(html),/URL originale/);
  assert.throws(()=>primaryIndex('<h1>Verifica in corso</h1>',url),/non riconosciuta/);
  assert.deepEqual(primaryIndex('<h1>Risultati Di Ricerca</h1><p>0 Risultati</p>',url),[]);
});

test('La ricerca alternativa per nome include altre provenienze senza assegnarne automaticamente i prodotti',()=>{
  const searches=marketSearches({name:'Koala',code:'OP13-081'},SET_MARKETS.ST35,'en'),first=new URL(searches.byNameAndSet),fallback=new URL(searches.byName);
  assert.equal(first.searchParams.get('idExpansion'),'6646');assert.equal(fallback.searchParams.has('idExpansion'),false);assert.equal(fallback.searchParams.get('searchString'),'Koala');
  const products={products:[{idProduct:900561,idCategory:1621,idExpansion:6646,name:'Koala (OP13-019)'},{idProduct:123,idCategory:1621,idExpansion:999,name:'Koala (OP13-081)'}]};
  const candidates=candidateProducts(catalog,products,'ST35').find(row=>row.code==='OP13-081');assert.deepEqual(candidates.products.map(row=>row.idProduct),[900561]);assert.equal(candidates.nameCandidates.length,2);
});

test('Le correzioni di codice sono circoscritte alla scheda verificata e la condivisione multilingue richiede riscontri espliciti',()=>{
  const market=SET_MARKETS.ST35,product={idProduct:900561,name:'Koala (OP13-019)'};
  assert.equal(marketCode(product),'OP13-019');assert.equal(marketCode(product,market),'OP13-081');
  assert.throws(()=>marketCode({...product,name:'Altra carta (OP13-019)'},market),/non confermata/);
  const bindings=curatedBindings();assert.equal(bindings.find(r=>r.cardId==='op-OP13-081'&&r.productId==='ST35'&&r.language==='en').idProduct,900561);
  for(const [cardId,id]of [['op-ST05-preview-ST05-001',695244],['op-ST05-002',695245],['op-ST05-003',695246]])for(const language of ['en','ja'])assert.equal(bindings.find(r=>r.cardId===cardId&&r.productId==='ST05'&&r.language===language).idProduct,id);
  const proof=SET_MARKETS.ST05.sharedProducts['695244'];assert.ok(proof.languages.includes('ja')&&proof.source);
  const snapshot=[...proof.languages];try{proof.languages=['en'];assert.throws(()=>auditMappings(catalog,undefined,'ST05'),/non verificate/);}finally{proof.languages=snapshot;}
});

test('Gli starter ST05–ST08 verificati condividono il prodotto CM tra inglese e giapponese senza inventare prezzi per lingua',async()=>{
  const guide=JSON.parse(await readFile(new URL('../public/cardmarket-prices.json',import.meta.url),'utf8'));
  for(const [productId,count]of [['ST05',17],['ST06',17],['ST07',17],['ST08',15]]){
    const market=SET_MARKETS[productId],english=market.bindings.filter(row=>row[1]==='en');
    assert.equal(english.length,count);assert.equal(market.bindings.filter(row=>row[1]==='ja').length,count);assert.equal(market.unlisted.length,0);
    for(const [cardId,,idProduct]of english){
      assert.equal(market.bindings.find(row=>row[0]===cardId&&row[1]==='ja')?.[2],idProduct);
      const proof=market.sharedProducts[idProduct];assert.deepEqual(proof.languages,['en','ja']);assert.ok(proof.source.includes('/Products/Singles/'));
      const entries=['en','ja'].map(language=>guide.entries.find(row=>row.cardId===cardId&&row.productId===productId&&row.language===language));
      assert.ok(entries.every(row=>row?.idProduct===idProduct));assert.equal(entries[0].trend,entries[1].trend);
    }
  }
});

test('Il confronto distingue le cornici anche se la sola illustrazione è identica',()=>{
  const frameA=new Uint8Array(120*168*3),frameB=new Uint8Array(frameA.length);
  for(let y=5;y<163;y++)for(let x=0;x<120;x++)if(x<4||x>=116)for(let channel=0;channel<3;channel++)frameB[(y*120+x)*3+channel]=255;
  const a={hash:[false],pixels:new Uint8Array([0]),frame:frameA},b={...a,frame:frameB};
  assert.equal(imageDistance(a,b).score,0);assert.equal(printingDistance(a,b).border,255);assert.equal(printingDistance(a,b).body,0);
  assert.ok(printingDistance(a,b).finishScore>100);assert.throws(()=>printingDistance(a,{frame:[]}),/non valida/);
});

test('Ogni prodotto ST, EB e PRB ha una copertura esplicita per le scansioni disponibili',()=>{
  const products=catalog.products.filter(product=>product.game==='onepiece'&&/^(?:ST\d{2}(?:_PRE)?|EB\d{2}|PRB\d{2})$/.test(product.id));
  assert.ok(products.length>=47);
  for(const product of products){assert.ok(SET_MARKETS[product.id],product.id);const coverage=auditMappings(catalog,undefined,product.id);assert.equal(coverage.mapped+coverage.unlisted.length,coverage.scans);}
});

test('Textured foil OP04-036 e Stussy EB05-006 mantengono le versioni CardMarket corrette per lingua',async()=>{
  const bindings=curatedBindings();
  const expected=[
    ['PRB01','op-OP04-036','ja',781075,1],
    ['PRB01','op-complete-en-OP04-036_p2','en',799275,3],
    ['PRB01','op-complete-en-OP04-036_p3','en',799275,3],
    ['PRB01','op-complete-ja-OP04-036_p1','ja',781076,2],
    ['PRB01','op-complete-ja-OP04-036_p2','ja',781076,2],
    ['EB05','op-EB05-006_p1','en',918758,2],
    ['EB05','op-EB05-006_p2','en',918759,3],
    ['EB05','op-EB05-006_p1','ja',924671,2],
    ['EB05','op-EB05-006_p2','ja',924672,3]
  ];
  for(const [productId,cardId,language,idProduct,version]of expected){
    const binding=bindings.find(row=>row.productId===productId&&row.cardId===cardId&&row.language===language);
    assert.ok(binding,cardId+':'+language);assert.equal(binding.idProduct,idProduct);assert.equal(binding.version,version);
    assert.ok(!SET_MARKETS[productId].unlisted.some(row=>row.cardId===cardId&&row.language===language));
  }
  assert.equal(catalog.cards.find(card=>card.id==='op-EB05-006_p2').rarity,'SP CARD');
  const guide=JSON.parse(await readFile(new URL('../public/cardmarket-prices.json',import.meta.url),'utf8'));
  for(const [productId,cardId,language,idProduct]of expected)assert.equal(guide.entries.find(row=>row.productId===productId&&row.cardId===cardId&&row.language===language)?.idProduct,idProduct);
});

test('Gli abbinamenti verificati delle finiture non tornano alle vecchie anteprime errate',()=>{
  const bindings=curatedBindings(),expected=[
    ['EB01','op-EB01-003','en',767957],['EB01','op-EB01-003_p1','en',767956],
    ['EB05','op-EB05-014_p1','ja',924683],['EB05','op-EB05-016_p1','en',918790],['EB05','op-EB05-016_p2','en',918791],
    ['EB05','op-EB05-055_p1','ja',924737],['EB05','op-EB05-055_p2','ja',924738],
    ['PRB01','op-OP01-029','en',818011],['PRB01','op-complete-en-OP04-032_p2','en',799272],
    ['PRB01','op-complete-en-OP06-038_p2','en',799361],['PRB01','op-complete-en-OP06-038_p3','en',799362],['PRB01','op-complete-en-OP06-038_r1','en',818047],
    ['PRB02','op-complete-en-OP04-096_p1','en',852343],['PRB02','op-complete-en-OP05-052_p1','en',852354],['PRB02','op-complete-en-OP05-052_r1','en',852353],
    ['PRB02','op-complete-ja-P-075_p2','en',852506]
  ];
  for(const [productId,cardId,language,idProduct]of expected)assert.equal(bindings.find(row=>row.productId===productId&&row.cardId===cardId&&row.language===language)?.idProduct,idProduct,cardId+':'+language);
  assert.ok(bindings.some(binding=>binding.version===null),'Un numero V non verificato resta assente senza impedire l’associazione verificata del prodotto');
});

test('Il report delle finiture incerte conserva carta, prodotto, lingua e motivo senza includere stampe già associate',()=>{
  const bindings=new Set(curatedBindings().map(row=>row.cardId+':'+row.productId+':'+row.language)),report=missingReport(catalog,'PRB');
  assert.equal(report.products,2);assert.ok(report.count>0);assert.equal(report.count,report.entries.length);
  for(const entry of report.entries){assert.ok(entry.productId.startsWith('PRB'));assert.ok(entry.code&&entry.variantLabel&&entry.reason);assert.ok(!bindings.has(entry.cardId+':'+entry.productId+':'+entry.language));}
  assert.throws(()=>missingReport(catalog,'NOT_A_PRODUCT'),/non configurata/);
  const binding=curatedBindings().find(row=>row.productId==='ST01'&&row.language==='en');
  const missingPrice=missingReport(catalog,'ST01',{entries:[{...binding,trend:null,low:null}]});
  assert.equal(missingPrice.byStatus.no_price,1);assert.equal(missingPrice.entries.find(entry=>entry.status==='no_price').idProduct,binding.idProduct);
});

test('Un nuovo listino aggiorna i valori senza cambiare lingua, prodotto o finitura',()=>{
  const cards=new Map(catalog.cards.map(card=>[card.id,card])),bindings=curatedBindings(),products=new Map();
  for(const binding of bindings){const card=cards.get(binding.cardId);products.set(binding.idProduct,{idProduct:binding.idProduct,idCategory:1621,idExpansion:SET_MARKETS[binding.productId].editions[binding.language],name:card.code==='DON!!'?'Don!! ('+binding.productId+')':card.name+' ('+card.code+')'});}
  const selected=bindings.find(binding=>binding.productId==='ST01'&&binding.language==='en');assert.ok(selected);
  const guide=buildGuide(catalog,{version:1,createdAt:'2026-12-01T01:00:00Z',products:[...products.values()]},{version:1,createdAt:'2026-12-01T02:00:00Z',priceGuides:[{idProduct:selected.idProduct,trend:7.89,low:3.21}]});
  const entry=guide.entries.find(entry=>entry.cardId===selected.cardId&&entry.productId==='ST01'&&entry.language==='en');assert.equal(entry.idProduct,selected.idProduct);assert.equal(entry.trend,7.89);assert.equal(entry.low,3.21);
  assert.ok(guide.entries.filter(entry=>entry.idProduct!==selected.idProduct).every(entry=>entry.trend===null),'Non propagare il prezzo ad altre edizioni o lingue');
  const product=products.get(selected.idProduct);product.idExpansion=-1;
  assert.throws(()=>buildGuide(catalog,{version:1,products:[...products.values()]},{version:1,createdAt:'2026-12-01T02:00:00Z',priceGuides:[]}),/non conferma/);
});
