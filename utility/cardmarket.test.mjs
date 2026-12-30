import {loadCatalog} from './catalog.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {marketCode,marketEdition,marketSearches,candidateProducts,SET_MARKETS,curatedBindings,auditMappings,auditGuide,buildGuide,missingReport} from './cardmarket.mjs';
import {referenceIndex,primaryIndex,imageDistance,printingDistance} from './cardmarket-images.mjs';

const catalog=await loadCatalog();

test('DON!! Gold separati per set e Jolly Roger distinti dalle textured PRB01',async()=>{
  const usd=JSON.parse(await readFile(new URL('./optcg/tcg-bindings.json',import.meta.url),'utf8'));
  const products=new Set();
  for(const [set,group] of [['PRB01',23496],['PRB02',24305]]){
    const gold=catalog.cards.filter(c=>c.setId===set&&c.code==='DON!!'&&c.imageLanguage==='en'&&c.id.endsWith('-gold'));
    assert.equal(gold.length,30);
    for(const c of gold){
      const [id,g,code,,finish]=usd[c.id];
      assert.deepEqual([g,code,finish],[group,'DON!!','Foil']);
      products.add(id);
    }
  }
  assert.equal(products.size,60);
  assert.equal(usd['op-optcg-op04-036-donquixote-family-r'][0],593430);
  assert.equal(usd['op-complete-en-OP04-036_p3'][0],593891);
  assert.equal(usd['op-optcg-op02-117-ice-age-r'][0],593302);
  assert.equal(usd['op-TCG593885'][0],593885);
});

test('Perona Base Shop è solo giapponese e le tre promo PRB mantengono entrambe le quotazioni',async()=>{
  const perona=catalog.cards.find(c=>c.id==='op-complete-ja-OP06-021_p3');
  assert.deepEqual(perona.productVersions.flatMap(p=>p.languages),['ja']);
  assert.ok(SET_MARKETS.OTHER.bindings.some(([id,lang,product])=>id===perona.id&&lang==='ja'&&product===869910));
  assert.ok(!catalog.cards.some(c=>c.id==='op-unverified-OP06-021AA1'));
  const usd=JSON.parse(await readFile(new URL('./optcg/tcg-bindings.json',import.meta.url),'utf8'));
  for(const product of [586808,587236,593508]){
    const ids=Object.keys(usd).filter(id=>usd[id][0]===product);
    assert.deepEqual(ids,['op-TCG'+product]);
    const card=catalog.cards.find(c=>c.id===ids[0]);
    assert.deepEqual(card.imageVersions.map(v=>v.language).sort(),['en','ja']);
    assert.deepEqual(SET_MARKETS.PRB01.bindings.filter(row=>row[0]===card.id).map(row=>row[1]).sort(),['en','ja']);
  }
});

test('Le ristampe One Piece richiedono la scansione del prodotto e della regione corretti',()=>{
  const market=SET_MARKETS.OP01;
  const id='op-OP01-033_p4';
  const proof=market.externalProducts[781003];
  assert.equal(marketEdition(market,'ja',781003,id),5804);
  for(const source of [proof.source.replace('PRB01-JP','PRB01'),proof.source.replaceAll('781003','781002')]){
    const invalid={...market,externalProducts:{781003:{...proof,source}}};
    assert.throws(()=>marketEdition(invalid,'ja',781003,id),/esterna non confermata/);
  }
  const volume=SET_MARKETS.PCC_BS6;
  assert.equal(volume.unlisted.length,0);
  for(const [language,product] of [['en',900753],['ja',894115]]){
    const nami=volume.bindings.filter(([card,lang])=>card.includes('OP15-108')&&lang===language);
    assert.equal(nami.length,1);
    assert.ok(nami.every(row=>row[2]===product));
  }
});

test('Verifica e pubblicazione rifiutano righe duplicate o legate all’espansione errata',async()=>{
  const guide=JSON.parse(await readFile(new URL('../public/cardmarket-prices.json',import.meta.url),'utf8'));
  const [first]=guide.entries;
  assert.throws(()=>auditGuide(catalog,{entries:[...guide.entries,first]}),/duplicato/);
  first.idExpansion=-1;
  assert.throws(()=>auditGuide(catalog,guide),/associazioni curate/);
});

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
  const searches=marketSearches({name:'Koala',code:'OP13-081'},SET_MARKETS.ST35,'en'),first=new URL(searches.byCodeAndSet),fallback=new URL(searches.byName);
  assert.equal(first.searchParams.get('searchString'),'OP13-081');assert.equal(first.searchParams.get('idExpansion'),'6646');assert.equal(fallback.searchParams.has('idExpansion'),false);assert.equal(fallback.searchParams.get('searchString'),'Koala');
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

test('Le promo EB03 catalogate separatamente da CM conservano codice, lingua e reale edizione del prezzo',async()=>{
  const guide=JSON.parse(await readFile(new URL('../public/cardmarket-prices.json',import.meta.url),'utf8')),market=SET_MARKETS.EB03;
  for(const [cardId,idProduct]of [['op-complete-en-EB02-026_p2',873872],['op-complete-en-ST18-002_p2',873874],['op-TCG675746',873873],['op-TCG675747',873871]]){
    assert.equal(marketEdition(market,'en',idProduct,cardId),5303);
    const entry=guide.entries.find(row=>row.cardId===cardId&&row.productId==='EB03'&&row.language==='en');assert.equal(entry?.idProduct,idProduct);assert.equal(entry.idExpansion,5303);
    assert.throws(()=>marketEdition(market,'ja',idProduct,cardId),/esterna non confermata/);
    assert.throws(()=>marketEdition(market,'en',idProduct,'altra-carta'),/esterna non confermata/);
    const proof=market.externalProducts[idProduct],source=proof.source;
    try{proof.source='https://example.com';assert.throws(()=>auditMappings(catalog,undefined,'EB03'),/esterna non confermata/);}finally{proof.source=source;}
  }
});

test('Blaze Slice ST28 corregge il codice CM e il DON prerelease mantiene la V.2 con timbro',async()=>{
  const market=SET_MARKETS.ST28,raw={idProduct:850888,name:'Blaze Slice (OP06-116)'};
  assert.equal(marketCode(raw),'OP06-116');assert.equal(marketCode(raw,market),'OP07-116');
  assert.throws(()=>marketCode({...raw,name:'Reject (OP06-116)'},market),/non confermata/);
  const guide=JSON.parse(await readFile(new URL('../public/cardmarket-prices.json',import.meta.url),'utf8'));
  assert.equal(guide.entries.find(row=>row.cardId==='op-OP07-116'&&row.productId==='ST28'&&row.language==='ja')?.idProduct,850888);
  const don=guide.entries.find(row=>row.cardId==='op-TCG434340'&&row.productId==='ST01_PRE'&&row.language==='en');
  assert.equal(don?.idProduct,691713);assert.equal(don.idExpansion,5244);
  assert.equal(SET_MARKETS.ST01_PRE.bindings.find(row=>row[0]==='op-TCG434340')?.[3],2);
  assert.notEqual(don.idProduct,691712,'La V.1 senza timbro non è il DON Super Pre-Release');
});

test('Le verifiche negative documentate restano distinte dai casi incerti e dalle quotazioni mancanti',()=>{
  const report=missingReport(catalog,'families');
  const decks=report.entries.filter(e=>['ST37','ST38'].includes(e.productId));
  assert.equal(decks.length,0);
  assert.equal(report.byStatus.unlisted,59);
  assert.equal(report.byStatus.unverified,0);
  assert.equal(report.byStatus.no_product,110);
  for(const set of ['ST37','ST38']){
    const {bindings}=SET_MARKETS[set];
    assert.equal(bindings.length,34);
    assert.equal(new Set(bindings.map(row=>row[2])).size,34);
    const bases=bindings.filter(row=>row[3]===1);
    assert.equal(bases.length,17);
    for(const [id,lang,product] of bases){
      assert.equal(lang,'en');
      const alt=bindings.find(row=>row[0]===id+'-alt');
      assert.equal(alt[1],'en');
      assert.equal(alt[3],2);
      assert.notEqual(alt[2],product);
    }
  }
  for(const entry of report.entries){
    if(entry.status==='unlisted'){assert.ok(entry.cardId.startsWith('op-optcg-'));assert.ok(entry.reason);continue;}
    assert.equal(entry.status,'no_product');assert.match(entry.checkedAt,/^\d{4}-\d{2}-\d{2}$/);assert.ok(entry.sources.length);
  }
  const review=SET_MARKETS.ST11.exclusionReviews[0],source=review.sources[0];
  try{review.sources=['https://example.com'];assert.throws(()=>missingReport(catalog,'ST11'),/non documentata/);}finally{review.sources=[source];}
  const nami=missingReport(catalog,'OP15').entries.find(row=>row.cardId==='op-TCG710740');
  assert.equal(nami,undefined);
  const top64=curatedBindings().find(row=>row.cardId==='op-TCG710740'&&row.productId==='OP15'&&row.language==='en');
  assert.equal(top64?.idProduct,901284,'La stampa Top 64 con timbro oro corrisponde alla V.2');
  const silver=curatedBindings().find(row=>row.cardId==='op-CM901285'&&row.productId==='OP15'&&row.language==='en');
  assert.equal(silver?.idProduct,901285,'La stampa con bordo argento corrisponde alla V.1');
});

test('Le dieci Dash Pack OP14 e OP15 usano le promo CM, senza prezzi delle carte base',async()=>{
  const guide=JSON.parse(await readFile(new URL('../public/cardmarket-prices.json',import.meta.url),'utf8'));
  const expected=[['OP15','op-TCG686291',883931],['OP15','op-TCG686292',883930],['OP15','op-TCG686293',883932],['OP15','op-TCG686294',883933],['OP15','op-TCG686295',883934],['OP15','op-TCG686296',883935],['OP14','op-complete-en-OP14-014_p3',867182],['OP14','op-complete-en-OP14-043_p1',867184],['OP14','op-complete-en-OP14-087_p1',867186],['OP14','op-complete-en-OP14-108_p2',867187]];
  for(const [productId,cardId,idProduct]of expected){const row=guide.entries.find(entry=>entry.cardId===cardId&&entry.productId===productId&&entry.language==='en');assert.equal(row?.idProduct,idProduct);assert.equal(row.idExpansion,5303);assert.ok(SET_MARKETS[productId].externalProducts[idProduct].source.includes('/Unnumbered-Promos/'));}
});

test('I DON giapponesi mantengono le V.1 nere e la provenienza EB04 delle stampe Egghead',async()=>{
  const guide=JSON.parse(await readFile(new URL('../public/cardmarket-prices.json',import.meta.url),'utf8'));
  for(const [productId,cardId,idProduct]of [['OP16','op-don-698313',891010],['OP15','op-don-686650',874982],['OP14','op-don-672185',862018],['EB04','op-don-EB04-672188',883607]]){
    assert.equal(guide.entries.find(row=>row.productId===productId&&row.cardId===cardId&&row.language==='ja')?.idProduct,idProduct);
    assert.equal(SET_MARKETS[productId].bindings.find(row=>row[0]===cardId&&row[1]==='ja')?.[3],1);
  }
  for(const id of ['op-EB04-028']){
    const card=catalog.cards.find(row=>row.id===id);
    assert.deepEqual(card.productVersions.find(row=>row.productId==='OP14').languages,['en']);
    assert.deepEqual(card.productVersions.find(row=>row.productId==='EB04').languages,['ja']);
    assert.ok(!guide.entries.some(row=>row.cardId===id&&row.productId==='OP14'&&row.language==='ja'));
    assert.ok(guide.entries.some(row=>row.cardId===id&&row.productId==='EB04'&&row.language==='ja'));
  }
  assert.deepEqual(catalog.cards.find(c=>c.id==='op-don-672188').productVersions.map(p=>p.productId),['OP14']);
  assert.deepEqual(catalog.cards.find(c=>c.id==='op-don-EB04-672188').productVersions.map(p=>p.productId),['EB04']);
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
  for(const metric of ['avg1','avg7','avg30','avg']){
    const withAverage=missingReport(catalog,'ST01',{entries:[{...binding,trend:null,low:null,[metric]:0.02}]});
    assert.equal(withAverage.byStatus.no_price,0,'Una media positiva è un prezzo disponibile: '+metric);
  }
});

test('Un nuovo listino aggiorna i valori senza cambiare lingua, prodotto o finitura',()=>{
  const cards=new Map(catalog.cards.map(card=>[card.id,card])),bindings=curatedBindings(),products=new Map();
  for(const binding of bindings){const card=cards.get(binding.cardId);products.set(binding.idProduct,{idProduct:binding.idProduct,idCategory:1621,idExpansion:marketEdition(SET_MARKETS[binding.productId],binding.language,binding.idProduct,binding.cardId),name:card.code==='DON!!'?'Don!! ('+binding.productId+')':card.name+' ('+card.code+')'});}
  const selected=bindings.find(binding=>binding.productId==='ST01'&&binding.language==='en');assert.ok(selected);
  const guide=buildGuide(catalog,{version:1,createdAt:'2026-12-01T01:00:00Z',products:[...products.values()]},{version:1,createdAt:'2026-12-01T02:00:00Z',priceGuides:[{idProduct:selected.idProduct,trend:7.89,low:3.21}]});
  const entry=guide.entries.find(entry=>entry.cardId===selected.cardId&&entry.productId==='ST01'&&entry.language==='en');assert.equal(entry.idProduct,selected.idProduct);assert.equal(entry.trend,7.89);assert.equal(entry.low,3.21);
  assert.ok(guide.entries.filter(entry=>entry.idProduct!==selected.idProduct).every(entry=>entry.trend===null),'Non propagare il prezzo ad altre edizioni o lingue');
  const product=products.get(selected.idProduct);product.idExpansion=-1;
  assert.throws(()=>buildGuide(catalog,{version:1,products:[...products.values()]},{version:1,createdAt:'2026-12-01T02:00:00Z',priceGuides:[]}),/non conferma/);
});
