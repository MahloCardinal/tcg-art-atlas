import fs from 'node:fs';
import {loadCatalog} from '../catalog.mjs';
import '../../public/onepiece-usd.js';
const read=f=>JSON.parse(fs.readFileSync('temp/opwork/'+f+'.json'));
const previous=fs.existsSync('utility/optcg/tcg-bindings.json')?JSON.parse(fs.readFileSync('utility/optcg/tcg-bindings.json')):{};
const products=new Map(),index=new Map();
for(const g of read('groups').results){
  const set=g.abbreviation.replace(/^ST-/,'ST').replace(/^(OP1[45])-EB04$/,'$1');
  for(const p of read(g.groupId+'products').results){
    const code=p.extendedData.find(v=>v.name==='Number')?.value||(/^DON!! Card/i.test(p.name)?'DON!!':null);
    if(!code)continue;
    const item={code,set,name:p.name,id:p.productId,group:g.groupId};
    products.set(item.id,item);
    if(!index.has(code))index.set(code,[]);
    index.get(code).push(item);
  }
}
const bindings={},used=new Set();
const cards=(await loadCatalog()).cards.filter(c=>c.game==='onepiece'&&(c.imageLanguage==='en'||c.imageVersions?.some(v=>v.language==='en')));
// Preserve prices of secondary prints expanded by catalogPrints in the browser.
// Only retain existing links with a matching product, language and card number.
for(const c of cards){
 for(const v of c.productVersions||[]){
  const id=c.id+'@'+v.productId;
  const row=previous[id];
  if(!row||!v.languages.includes('en'))continue;
  const product=products.get(row[0]);
  if(product?.code!==c.code||row[2]!==c.code||row[1]!==product.group||product.set!==v.setId)throw Error('Verificare ristampa '+id);
  add({...c,id},product,'existing');
 }
}
function add(c,p,method){
  if(p?.code!==c.code||used.has(p.id)&&method!=='existing')return;
  bindings[c.id]=[p.id,p.group,c.code,previous[c.id]?.[0]===p.id?previous[c.id][3]:method];used.add(p.id);
}
for(const c of cards){
 const existing=globalThis.ATLAS_USD.quotes[c.id]?.[0];
 if(existing)add(c,products.get(existing),'existing');
 else {
  const match=c.id.match(/^op-(?:TCG|print-tcg-)(\d+)$/);
  if(match)add(c,products.get(+match[1]),'exact');
 }
}
// A reviewed image match must still point to the same printed number.
for(const c of cards){
 const row=previous[c.id];
 if(!bindings[c.id]&&row?.[3]==='scan'&&row[2]===c.code){
  const product=products.get(row[0]);
  if(product?.group!==row[1]||product.code!==c.code||used.has(row[0]))throw Error('Verificare prodotto '+c.id);
  add(c,product,'scan');
 }
}
// P-072 bears Oda's red 尾田 seal at the left of the artwork.
// The English Best Selection Vol. 3 product is sold only as Foil.
const ryuma=cards.find(c=>c.id==='op-complete-en-P-072'),signed=products.get(626673);
if(ryuma?.setId!=='PCC_BS3'||ryuma.code!=='P-072'||signed?.group!==17675||
   signed.code!==ryuma.code||!signed.name.includes('Oda Stamped Signature')||
   !signed.name.includes('Best Selection Vol. 3')||bindings[ryuma.id]&&bindings[ryuma.id][0]!==signed.id)
  throw Error('Verificare Ryuma P-072 Best Selection Vol. 3');
bindings[ryuma.id]=[signed.id,signed.group,ryuma.code,'promo-source','Foil'];
used.add(signed.id);
// Gold DON!! have their own products. Match the character and the set together.
const goldDon=new Map();
for(const p of products.values()){
 const match=p.name.match(/^DON!! Card \((.+)\) \(Gold\)$/);
 if(!match||!['PRB01','PRB02'].includes(p.set)||p.code!=='DON!!')continue;
 const key='op-don-'+p.set.toLowerCase()+'-'+match[1].toLowerCase().replaceAll('"','').replaceAll(' ','_')+'-gold';
 if(goldDon.has(key))throw Error('DON!! Gold ambiguo '+key);
 goldDon.set(key,p);
}
for(const c of cards){
 const product=goldDon.get(c.id);
 if(!product)continue;
 if(product.set!==c.setId||c.imageLanguage!=='en'||!c.variantLabel.endsWith(' · Gold'))throw Error('Verificare DON!! Gold '+c.id);
 if(!bindings[c.id])add(c,product,'don-gold');
 if(bindings[c.id]?.[0]!==product.id)throw Error('Prodotto DON!! Gold in conflitto '+c.id);
 bindings[c.id][4]='Foil';
}
// Visual matches, including Double Pack cards also indexed under the booster.
const reviewedDon=new Map([
 ['op-optcg-don-card-don-4',[711420,'Foil']], // OP17 Rocks Special Foil, distinct from 712749.
 ['op-don-OP04',[517476,'Foil']],
 ['op-don-OP05',[529792,'Foil']],
 ['op-don-OP06',[541671,'Foil']],
 ['op-don-OP07',[555894,'Foil']],
 ['op-don-OP08',[577568,'Foil']],
 ['op-don-OP09',[604246,'Foil']],
 ['op-don-OP11',[636742,'Foil']],
 ['op-don-OP12',[646574,'Foil']],
 ['op-don-OP13',[660744,'Foil']],
 ['op-optcg-don-card-op18-don-dp13-01',[735286,'Foil']],
 ['op-optcg-don-card-op18-don-dp13-02',[735287,'Foil']],
 ['op-optcg-don-card-op17-don-dp12-02',[715681,'Foil']],
 ['op-optcg-don-card-op17-don-dp12-01',[715682,'Foil']],
 ['op-optcg-don-card-op16-don-dp11-01',[698315,'Foil']],
 ['op-optcg-don-card-op16-don-dp11-02',[698316,'Foil']],
 ['op-optcg-don-card-op15-don-dp10-01',[689810,'Foil']],
 ['op-optcg-don-card-op15-don-dp10-02',[689811,'Foil']],
 ['op-optcg-don-card-op14-don-op14-2',[672736,'Foil']],
 ['op-optcg-don-card-op14-don-op14-1',[672738,'Foil']],
 ['op-optcg-don-card-op12-don-op12-2',[651174,'Foil']],
 ['op-optcg-don-card-op12-don-op12-1',[651175,'Foil']],
 ['op-optcg-don-card-op11-don-op11-1',[636744,'Foil']],
 ['op-optcg-don-card-op11-don-op11-2',[636745,'Foil']],
 ['op-optcg-don-card-op09-don-op9-1',[605126,'Foil']],
 ['op-optcg-don-card-op08-don-op8-1',[576484,'Foil']],
 ['op-optcg-don-card-op08-don-op8-2',[576485,'Foil']],
 ['op-optcg-don-card-op07-don-op7-2',[557078,'Foil']],
 ['op-optcg-don-card-op07-don-op7-1',[557080,'Foil']],
 ['op-optcg-don-card-op06-don-op6-2',[542683,'Foil']],
 ['op-optcg-don-card-op06-don-op6-1',[542684,'Foil']],
 ['op-optcg-don-card-op05-don-op5-2',[530119,'Foil']],
 ['op-optcg-don-card-op05-don-op5-1',[530120,'Foil']],
 ['op-optcg-don-card-i-love-you-dp01-01',[517477,'Foil']],
 ['op-optcg-don-card-preorder-dp01-02',[517478,'Foil']],
 ['op-optcg-don-card-devil-fruits-collection-vol-1-2',[525668,'Foil']],
 ['op-optcg-don-card-devil-fruits-collection-vol-2-1',[593448,'Foil']],
 ['op-optcg-don-card-devil-fruits-collection-vol-2-2',[593449,'Foil']],
 ['op-optcg-don-dodgers-don-dodgers',[696699,'Foil']],
 ['op-optcg-don-card-don-op15',[686651,'Foil']],
 ['op-optcg-don-card-9',[635475,'Foil']],
 ['op-optcg-don-gold-extra-box-eb-03-don-eb03-box-gold',[710746,'Foil']],
 ['op-optcg-don-card-01',[483146,'Normal']],
 ['op-optcg-don-card-event-distribution-01-tournament-pack-vol2',[483145,'Normal']],
]);
for(const c of cards){
 const row=reviewedDon.get(c.id);
 if(!row)continue;
 const [id,finish]=row,product=products.get(id);
 if(c.code!=='DON!!'||c.imageLanguage!=='en'||product?.code!==c.code||
    (c.setId.startsWith('OP')&&product.set!==c.setId)||bindings[c.id]&&bindings[c.id][0]!==id)
   throw Error('Verificare stampa DON!! '+c.id);
 bindings[c.id]=[id,product.group,c.code,'don-scan',finish];
 used.add(id);
}
// Reviewed English OP.TCG pages https://optcg.app/cards/<slug>/.
// Check the edition and the exact TCGplayer finish, not the artwork alone.
// Exclude ambiguous Foil pages where both Textured and Jolly Roger exist.
const reviewedFinishes=[
  // The repeated skull-and-crossbones pattern is visible across the name bar.
  ['op03-056-sanji-s-pilaf-r',586201,'Jolly Roger Foil'],
  ['op05-115-two-hundred-million-volts-amaru-r',586807,'Jolly Roger Foil'],
  ['op04-036-donquixote-family-r',593430,'Jolly Roger Foil'],
  ['op02-117-ice-age-r',593302,'Jolly Roger Foil'],
  ['op03-057-three-thousand-worlds-r',586599,'Jolly Roger Foil'],
  ['op04-056-gum-gum-red-roc-r',586198,'Jolly Roger Foil'],
  ['op05-057-hound-blaze-r',586601,'Jolly Roger Foil'],
  ['op02-089-judgment-of-hell-r',587190,'Jolly Roger Foil'],
  ['p-075-monkey-d-luffy-r1',656216,'Reprint'],
  ['p-073-sabo-r1',656209,'Reprint'],
  ['p-075-monkey-d-luffy',656940,'Pirate Foil'],
  ['p-073-sabo',656938,'Pirate Foil'],
  ['p-074-portgas-d-ace-r1',656212,'Reprint'],
  ['p-074-portgas-d-ace',656939,'Pirate Foil'],
  ['op03-060-kalifa-p2',593309,'Jolly Roger Foil'],
  ['op01-041-kouzuki-momonosuke-p3',586590,'Jolly Roger Foil'],
  ['op04-089-bartolomeo-p2',586603,'Jolly Roger Foil'],
  ['op02-106-tsuru-p4',593299,'Jolly Roger Foil'],
  ['op03-060-kalifa-p1',594329,'Reprint'],
  ['op02-106-tsuru-p3',594323,'Reprint'],
  ['op03-113-charlotte-perospero-p2',594337,'Reprint'],
  ['op03-003-izo-p3',594328,'Reprint'],
  ['op01-006-otama-p2',594291,'Reprint'],
  ['op03-003-izo-p6',586186,'Alternate Art'],
  ['op05-034-baby-5-p2',594343,'Reprint'],
  ['op05-082-shirahoshi-p2',586606,'Jolly Roger Foil'],
  ['op05-034-baby-5-p3',586899,'Jolly Roger Foil'],
  ['op02-018-marco-p3',594319,'Reprint'],
  ['op02-018-marco-p4',586183,'Jolly Roger Foil'],
  ['op03-089-brannew-p5',586719,'Full Art'],
  ['op03-110-charlotte-smoothie-p2',594335,'Reprint'],
  ['op05-015-belo-betty-p2',594346,'Reprint'],
  ['op05-015-belo-betty-p3',586192,'Jolly Roger Foil'],
  ['op01-033-izo-p4',593284,'Full Art'],
  ['op04-100-capone-gang-bege-p2',594350,'Reprint'],
  ['op04-100-capone-gang-bege-p3',586483,'Jolly Roger Foil'],
  ['op03-110-charlotte-smoothie-p3',586595,'Jolly Roger Foil'],
  ['op05-105-satori-p1',594332,'Reprint'],
  ['op05-105-satori-p2',586805,'Jolly Roger Foil'],
  ['op03-108-charlotte-cracker-p2',594333,'Reprint'],
  ['op03-089-brannew-p3',594331,'Reprint'],
  ['op03-089-brannew-p4',586718,'Jolly Roger Foil'],
  ['op05-081-one-legged-toy-soldier-p2',586592,'Jolly Roger Foil'],
  ['op06-003-emporio-ivankov-p3',593483,'Full Art'],
  ['op06-035-hody-jones-p3',593488,'Alternate Art'],
  ['op06-064-vinsmoke-niji-p2',593506,'Jolly Roger Foil'],
  ['op06-066-vinsmoke-yonji-p2',593553,'Jolly Roger Foil'],
  ['op06-068-vinsmoke-reiju-p2',593558,'Jolly Roger Foil'],
  ['op06-091-victoria-cindry-p2',593562,'Jolly Roger Foil'],
  ['op06-100-inuarashi-p2',593564,'Jolly Roger Foil'],
  ['op06-110-nekomamushi-p3',593567,'Jolly Roger Foil'],
  ['op06-114-wyper-p3',593570,'Full Art'],
  ['st01-006-tony-tony-chopper-p8',593575,'Alternate Art'],
  ['st02-004-capone-gang-bege-p4',593579,'Alternate Art'],
  ['st03-013-boa-hancock-p4',593586,'Alternate Art'],
  ['st04-005-queen-p4',593588,'Full Art'],
];
const linked=new Map(JSON.parse(fs.readFileSync('utility/optcg/linked.json')).map(([,slug,id])=>[slug,id]));
const cardsById=new Map(cards.map(c=>[c.id,c]));
for(const [slug,number,finish] of reviewedFinishes){
 const card=cardsById.get(linked.get(slug)),product=products.get(number);
 if(!card||!product||product.code!==card.code||product.set!==card.setId||
    !product.name.endsWith('('+finish+')')||bindings[card.id]&&bindings[card.id][0]!==number)
   throw Error('Verificare finitura PRB '+slug);
 bindings[card.id]=[number,product.group,card.code,'optcg-finish'];
 used.add(number);
}
const candidates={};
for(const c of cards){
 if(bindings[c.id])continue;
 const primary=c.code.split('-')[0];
 const regular=(c.id==='op-'+c.code||c.id==='op-'+primary+'-preview-'+c.code||c.id==='op-complete-en-'+c.code)&&!c.isAlternative;
 const parallel=c.variantLabel?.endsWith(' · '+primary+' · Parallel');
 if(!regular&&!parallel)continue;
 if(!/^(ST|OP|EB)\d\d$/.test(primary)||c.setId!==primary)continue;
 const possible=(index.get(c.code)||[]).filter(p=>(p.set===primary||primary==='EB04'&&['OP14','OP15'].includes(p.set))&&
   (parallel?/\(Parallel\)$/i.test(p.name):!/[[(](?!\d+\)|[A-Z]{2}\d{2}-\d{3}\))/i.test(p.name))&&!/manga|winner|anniversary|topper|pre-release|alternate art|reprint/i.test(p.name));
 if(possible.length!==1)continue;
 (candidates[possible[0].id]??=[]).push([c,possible[0],parallel?'parallel':'base']);
}
for(const group of Object.values(candidates))if(group.length===1)add(...group[0]);
// Only a single matching finish in the same expansion and one possible print.
const editions=Map.groupBy(cards.filter(c=>/^(PRB|OP|ST|EB)\d\d$/.test(c.setId)&&c.code!=='DON!!'),c=>c.setId+':'+c.code);
for(const prints of editions.values()){
 const {setId:set,code}=prints[0];
 const pool=(index.get(code)||[]).filter(p=>p.set===set||set==='EB04'&&['OP14','OP15'].includes(p.set));
 const prb=set.startsWith('PRB');
 if(prb){
  const reprints=prints.filter(c=>/_r\d+$/.test(c.id));
  const products=pool.filter(p=>/\(Reprint\)$/i.test(p.name));
  if(reprints.length===1&&products.length===1&&!bindings[reprints[0].id])add(reprints[0],products[0],'reprint');
 }
 const alt=prints.filter(c=>!/_r\d+$/.test(c.id)&&(c.isAlternative||/_p\d+$/.test(c.id)||/Parallel$/.test(c.variantLabel)));
 if(alt.length!==1||bindings[alt[0].id])continue;
 const special=!prb&&!code.startsWith(set+'-')&&set!=='EB04';
 const options=pool.filter(p=>/\((?:Alternate Art|Parallel|SP|Pirate Foil|Manga|Treasure Rare|Special Rare|Full Art|Alternate Art Manga)\)/i.test(p.name));
 if(options.length!==1)continue;
 const p=options[0];
 if(special&&!/\(SP\)$/i.test(p.name))continue;
 if(!special&&!/\((Alternate Art|Parallel)\)$/i.test(p.name)&&!(prb&&/\(Pirate Foil\)$/i.test(p.name)&&prints.some(c=>/_r\d+$/.test(c.id))))continue;
 if(/winner|manga|anniversary|treasure|pre-release|topper/i.test(p.name))continue;
 add(alt[0],p,'unique-finish');
}
// Match the printed edition, never just the last unassigned product for a code.
const proposals=new Map();
// The generic variant label omits the pack volume and sometimes the prize tier.
const promoEditions=new Map([
 ['P:Store Tournament 2025 Vol. 4','Store Tournament 2025 Vol. 4'],
 ['PCC_BANDAI_CARD_GAMES_FEST_23_24_EDITION:Premium Card Collection -BANDAI CARD GAMES Fest. 23-24 Edition-','Premium Card Collection -BANDAI CARD GAMES Fest. 23-24 Edition-'],
 ['CHAMP_PACK:2023 Championship Finals Event Pack Finalist Ver.', 'CS 2023 Event Pack Finalist Ver.'],
 ['JUDGE:Judge Compensation Judge Pack Vol.8', 'Judge Pack Vol. 8'],
 ['OTHER_PACK:Participation Welcome Pack Vol.1 From December 2024', 'Welcome Pack Vol. 1'],
 ['WINNER_PACK:Beginners Deck Party [ST-31]～[ST-36] Winner Pack', 'Beginners Deck Party [ST-31] - [ST-36]'],
 ['EVENT_PACK:Beginners Deck Party 2026 · Participation', 'Beginners Deck Party [ST-31] - [ST-36]'],
 ['MISC_PROMO:Convention Con Promo 2024', 'Convention Promo 2024'],
]);
for(const c of cards){
 if(bindings[c.id])continue;
 const label=c.variantLabel||'',set=c.setId,origin=c.code.split('-')[0];
 const pool=index.get(c.code)||[];
 let options=[],method='edition';
 const don=c.id.match(/^op-don-(\d+)$/);
 // The gold-border qualifier winner shares its source label with the participant card.
 const promo=c.id==='op-complete-en-OP05-076_p3'&&c.sourceLabel==='Pirates League Store Qualifier'
   ?'2025 Pirates League Store Qualifier Winner':promoEditions.get(set+':'+(c.sourceLabel||label));
 if(promo){
  const suffix='('+promo+')'+(set==='WINNER_PACK'?' (Winner)':'');
  options=pool.filter(p=>p.group===17675&&p.name.endsWith(suffix));method='promo-source';
 }else if(don&&c.code==='DON!!'){
  options=pool.filter(p=>p.id===Number(don[1]));method='don-id';
 }else if(c.code==='DON!!')continue;
 else if(/^PR_OP\d\d$/.test(set)&&label.startsWith('PR:')){
  options=pool.filter(p=>p.set===set.slice(3)+' RE'||p.set===set.slice(3)+' PRE');method='release';
 }else if(set==='LEARNING_DECKS'){
  const group=label.startsWith('Set Sail')?'SD01':'LT01';
  options=pool.filter(p=>p.set===group);method=group;
 }else if(/^(Dash Pack|Demo Deck 2026|Included in Promotion Pack 2022|(?:Winner|Event|Tournament) Pack (?:202\d )?Vol\. ?\d+|English Version 1st Anniversary Set)$/i.test(label)){
  const name=label.replace(/^Included in /,'').replace(/\s/g,'').toLowerCase();
  options=pool.filter(p=>p.name.toLowerCase().replace(/\s/g,'').endsWith('('+name+')'));method='pack';
 }else if(/^PRB0[12]$/.test(set)&&origin!==set){
  const group=pool.filter(p=>p.set===set);
  if(/[-_]r\d*$/.test(c.id)){
   options=group.filter(p=>/\(Reprint\)$/i.test(p.name));method='prb-reprint';
  }else if(/(?:_p\d+|-alt)$/.test(c.id)&&c.isAlternative){
   const others=group.filter(p=>!/\(Reprint\)$/i.test(p.name));
   if(others.length===1&&/\((Alternate Art|SP|Full Art|Jolly Roger Foil|Pirate Foil)\)$/i.test(others[0].name))options=others;
   method='prb-finish';
  }
 }else if(/^(?:OP|ST|PRB|EB)\d\d$/.test(set)){
  const group=pool.filter(p=>p.set===set);
  const own=origin===set||origin==='EB04'&&['OP14','OP15'].includes(set);
  if(own&&!c.isAlternative&&(/^(Standard|The Best|The Best Vol.2)$/.test(label)||/^op-(optcg-|PRB\d+-preview-)/.test(c.id))){
   options=group.filter(p=>!/\((?:Alternate|Parallel|SP|Manga|Treasure|Full Art|Reprint|Wanted|Box Topper|Dash Pack|Special|Gold|Silver|Red |Blue |Foil|Anniversary|Manga Rare|Illustration|TR|SEC|Promo|Leader|Textured|Pirate)/i.test(p.name)&&!/\[/.test(p.name));
   method='edition-base';
  }else if(c.isAlternative&&(label.endsWith(' · '+set+' · Parallel')||/^Alternativa \d+$/.test(label)||label.includes('['+set.replace(/(\d\d)$/,'-$1')+'] · Parallel'))){
   const variants=group.filter(p=>/\((?:Alternate|Parallel|SP|Manga|Treasure|Full Art|Wanted|Special|Gold|Silver|Illustration|TR)/i.test(p.name));
   if(variants.length===1&&/\((?:Alternate Art|Parallel|SP|Wanted Poster)\)$/i.test(variants[0].name))options=variants;
   method='set-parallel';
  }
 }
 if(options.length!==1||used.has(options[0].id))continue;
 const item=options[0];
 if(!proposals.has(item.id))proposals.set(item.id,[]);
 proposals.get(item.id).push([c,item,method]);
}
// Two regional rows may share the same English printing and the same popup.
function printKey(c){
 const image=c.imageVersions?.find(v=>v.language==='en')?.image||(c.imageLanguage==='en'?c.image:null);
 return image?JSON.stringify([c.code,c.setId,c.productVersions?.map(v=>v.productId).sort(),image]):c.id;
}
for(const list of proposals.values()){
 if(list.length>1&&list.every(([c,p,method])=>{
  const deck={'1':'Luffy','2':'Zoro'}[c.sourceLabel];
  return method==='LT01'&&deck&&c.variantLabel==='Learn To Play Deck Set'&&p.name.endsWith('('+deck+' Deck)');
 })){
  // TCGplayer lists the copies in the same deck as one product.
  for(const [c,p] of list)bindings[c.id]=[p.id,p.group,c.code,'deck-copy'];
  continue;
 }
 if(new Set(list.map(([c])=>printKey(c))).size!==1)continue;
 add(...(list.find(([c])=>c.imageLanguage==='en')||list[0]));
}
// Reviewed PRB scans stored under different filenames. Never infer foil from a thumbnail.
const verifiedPrb=new Map([
 ['op-optcg-op06-047-charlotte-pudding-alt',654142],
 ['op-optcg-op06-036-ryuma-p4',593490],
 ['op-optcg-op04-089-bartolomeo-p4',586602],
 ['op-optcg-op03-057-three-thousand-worlds-p3',586598]
]);
for(const c of cards){
 const product=products.get(verifiedPrb.get(c.id));
 if(!product)continue;
 if(product.set!==c.setId||product.code!==c.code||!used.has(product.id))throw Error('Verificare copia PRB '+c.id);
 bindings[c.id]=[product.id,product.group,c.code,'shared-prb'];
}
const prbMarkets=new Map();
for(const [set,market] of Object.entries(JSON.parse(fs.readFileSync('utility/cardmarket-bindings.json')))){
 if(!/^PRB\d\d$/.test(set))continue;
 for(const [id,lang,product] of market.bindings)if(lang==='en')prbMarkets.set(set+':'+id,product);
}
for(const rows of Map.groupBy(cards,printKey).values()){
 const set=rows[0].setId;
 if(/^PRB\d\d$/.test(set)&&rows[0].code!=='DON!!'){
  const ids=new Set(rows.map(c=>bindings[c.id]?.[0]).filter(Boolean));
  const marketIds=new Set(rows.map(c=>prbMarkets.get(set+':'+c.id)).filter(Boolean));
  const product=products.get([...ids][0]);
  if(ids.size===1&&marketIds.size<=1&&product?.set===set){
   for(const c of rows)bindings[c.id]??=[product.id,product.group,c.code,'shared-en-print'];
  }
  continue;
 }
 if(rows.length!==2||new Set(rows.map(c=>c.imageLanguage)).size!==2)continue;
 const primary=rows.find(c=>c.imageLanguage==='en'&&bindings[c.id]);
 if(!primary)continue;
 const alias=rows.find(c=>c.imageLanguage==='ja'&&!bindings[c.id]);
 if(alias&&alias.isAlternative===primary.isAlternative)bindings[alias.id]=[...bindings[primary.id].slice(0,3),'shared-en-print'];
}


// TCGplayer lists both finishes under one product. Never use the normal price here.
const conventionFoil=bindings['op-optcg-p-043-monkey-d-luffy-foil'];
if(conventionFoil?.[0]===552131)conventionFoil[4]='Foil';
for(const id in globalThis.ATLAS_USD.quotes)if(!bindings[id])throw Error('Missing binding '+id);
console.log(Object.entries(Object.groupBy(Object.values(bindings),v=>v[3])).map(([k,v])=>[k,v.length]));
if(process.argv.includes('--apply'))fs.writeFileSync('utility/optcg/tcg-bindings.json',JSON.stringify(bindings,null,2)+'\n');
