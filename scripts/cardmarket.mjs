import path from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const SOURCES={products:'https://downloads.s3.cardmarket.com/productCatalog/productList/products_singles_18.json',prices:'https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_18.json'};
export const PRICE_FIELDS=['trend','low','avg','avg1','avg7','avg30'];
export const EDITIONS={en:6772,ja:6987};

// Curated bindings: [local card ID, image language, Cardmarket product ID, edition version].
// A local _p suffix is NOT a Cardmarket V number. Never remap by ID arithmetic,
// name alone, price, or array position during a refresh. Asia products have their
// own IDs; English and Japanese prices are never copied between editions.
// OP18-009 has a separate French product (925834), not an English alternate art.
// Loki silver/gold and Shamrock silver/gold are distinct market products.
export const OP18_BINDINGS=[
  ["op-OP18-preview-OP18-001","en",923665,1],
  ["op-OP17-119_p2","en",923823,1],
  ["op-OP18-001_p1","en",923666,2],
  ["op-OP18-002","en",923667,1],
  ["op-OP18-003","en",923669,1],
  ["op-OP18-004","en",923670,1],
  ["op-OP18-004_p1","en",923671,2],
  ["op-OP18-005","en",923672,1],
  ["op-OP18-006","en",923673,1],
  ["op-OP18-007","en",923674,1],
  ["op-OP18-008","en",923675,1],
  ["op-OP18-009","en",923676,1],
  ["op-OP18-010","en",923677,1],
  ["op-OP18-011","en",923678,1],
  ["op-OP18-011_p1","en",923679,2],
  ["op-OP18-012","en",923680,1],
  ["op-OP18-013","en",923681,1],
  ["op-OP18-014","en",923682,1],
  ["op-OP18-015","en",923683,1],
  ["op-OP18-016","en",923684,1],
  ["op-OP18-017","en",923685,1],
  ["op-OP18-018","en",923686,1],
  ["op-OP18-019","en",923687,1],
  ["op-OP18-020","en",923688,1],
  ["op-OP18-021","en",923689,1],
  ["op-OP18-021_p1","en",923690,2],
  ["op-OP18-022","en",923691,1],
  ["op-OP18-022_p1","en",923692,2],
  ["op-OP18-023","en",923693,1],
  ["op-OP18-024","en",923694,1],
  ["op-OP18-025","en",923695,1],
  ["op-OP18-026","en",923696,1],
  ["op-OP18-027","en",923697,1],
  ["op-OP18-028","en",923698,1],
  ["op-OP18-029","en",923699,1],
  ["op-OP18-029_p1","en",923700,2],
  ["op-OP18-030","en",923701,1],
  ["op-OP18-031","en",923702,1],
  ["op-OP18-031_p1","en",923703,2],
  ["op-OP18-031_p2","en",923704,3],
  ["op-OP18-032","en",923705,1],
  ["op-OP18-033","en",923706,1],
  ["op-OP18-034","en",923707,1],
  ["op-OP18-034_p1","en",923708,2],
  ["op-OP18-035","en",923709,1],
  ["op-OP18-036","en",923710,1],
  ["op-OP18-037","en",923711,1],
  ["op-OP18-038","en",923712,1],
  ["op-OP18-039","en",923713,1],
  ["op-OP18-040","en",923714,1],
  ["op-OP18-041","en",923715,1],
  ["op-OP18-041_p1","en",923716,2],
  ["op-OP18-042","en",923717,1],
  ["op-OP18-043","en",923718,1],
  ["op-OP18-044","en",923719,1],
  ["op-OP18-045","en",923720,1],
  ["op-OP18-046","en",923721,1],
  ["op-OP18-046_p1","en",923722,2],
  ["op-OP18-047","en",923723,1],
  ["op-OP18-048","en",923724,1],
  ["op-OP18-048_p1","en",923725,2],
  ["op-OP18-049","en",923726,1],
  ["op-OP18-049_p1","en",923727,2],
  ["op-OP18-050","en",923728,1],
  ["op-OP18-051","en",923729,1],
  ["op-OP18-051_p1","en",923730,2],
  ["op-OP18-052","en",923731,1],
  ["op-OP18-053","en",923732,1],
  ["op-OP18-054","en",923733,1],
  ["op-OP18-055","en",923734,1],
  ["op-OP18-056","en",923735,1],
  ["op-OP18-057","en",923736,1],
  ["op-OP18-058","en",923737,1],
  ["op-OP18-059","en",923738,1],
  ["op-OP18-060","en",923739,1],
  ["op-OP18-060_p1","en",923740,2],
  ["op-OP18-060_p2","en",923741,3],
  ["op-OP18-061","en",923742,1],
  ["op-OP18-061_p1","en",923743,2],
  ["op-OP18-062","en",923744,1],
  ["op-OP18-063","en",923745,1],
  ["op-OP18-064","en",923746,1],
  ["op-OP18-065","en",923747,1],
  ["op-OP18-065_p1","en",923748,2],
  ["op-OP18-065_p2","en",923749,3],
  ["op-OP18-066","en",923750,1],
  ["op-OP18-067","en",923751,1],
  ["op-OP18-068","en",923752,1],
  ["op-OP18-069","en",923753,1],
  ["op-OP18-070","en",923754,1],
  ["op-OP18-071","en",923755,1],
  ["op-OP18-072","en",923756,1],
  ["op-OP18-073","en",923757,1],
  ["op-OP18-074","en",923758,1],
  ["op-OP18-075","en",923759,1],
  ["op-OP18-076","en",923760,1],
  ["op-OP18-077","en",923761,1],
  ["op-OP18-078","en",923762,1],
  ["op-OP18-079","en",923763,1],
  ["op-OP18-079_p1","en",923764,2],
  ["op-OP18-080","en",923765,1],
  ["op-OP18-081","en",923766,1],
  ["op-OP18-082","en",923767,1],
  ["op-OP18-083","en",923768,1],
  ["op-OP18-083_p1","en",923769,2],
  ["op-OP18-084","en",923770,1],
  ["op-OP18-084_p1","en",923771,2],
  ["op-OP18-085","en",923773,1],
  ["op-OP18-086","en",923774,1],
  ["op-OP18-087","en",923775,1],
  ["op-OP18-088","en",923776,1],
  ["op-OP18-088_p1","en",923777,2],
  ["op-OP18-089","en",923778,1],
  ["op-OP18-090","en",923779,1],
  ["op-OP18-091","en",923780,1],
  ["op-OP18-092","en",923781,1],
  ["op-OP18-093","en",923782,1],
  ["op-OP18-093_p1","en",923783,2],
  ["op-OP18-093_p2","en",923784,3],
  ["op-OP18-094","en",923785,1],
  ["op-OP18-095","en",923786,1],
  ["op-OP18-096","en",923787,1],
  ["op-OP18-096_p1","en",923788,2],
  ["op-OP18-097","en",923789,1],
  ["op-OP18-098","en",923790,1],
  ["op-OP18-099","en",923791,1],
  ["op-OP18-099_p1","en",923792,2],
  ["op-OP18-100","en",923793,1],
  ["op-OP18-100_p1","en",923794,2],
  ["op-OP18-101","en",923795,1],
  ["op-OP18-102","en",923796,1],
  ["op-OP18-103","en",923797,1],
  ["op-OP18-104","en",923798,1],
  ["op-OP18-105","en",923799,1],
  ["op-OP18-106","en",923800,1],
  ["op-OP18-107","en",923801,1],
  ["op-OP18-108","en",923802,1],
  ["op-OP18-109","en",923803,1],
  ["op-OP18-110","en",923804,1],
  ["op-OP18-111","en",923805,1],
  ["op-OP18-112","en",923806,1],
  ["op-OP18-113","en",923807,1],
  ["op-OP18-113_p1","en",923808,2],
  ["op-OP18-114","en",923809,1],
  ["op-OP18-115","en",923810,1],
  ["op-OP18-116","en",923811,1],
  ["op-OP18-117","en",923812,1],
  ["op-OP18-118","en",923813,1],
  ["op-OP18-118_p1","en",923814,2],
  ["op-OP18-119","en",923815,1],
  ["op-OP18-119_p1","en",923816,2],
  ["op-OP13-012_p1","en",923818,1],
  ["op-OP13-113_p2","en",923822,1],
  ["op-OP17-040_p2","en",923820,1],
  ["op-OP18-084_p2","en",923772,3],
  ["op-ST24-004_p1","en",923819,1],
  ["op-ST34-004_p1","en",923821,1],
  ["op-don-735288","en",923826,2],
  ["op-TCG712889","en",923824,2],
  ["op-OP18-preview-OP18-001","ja",926594,1],
  ["op-OP17-119_p2","ja",926592,1],
  ["op-OP18-001_p1","ja",926595,2],
  ["op-OP18-002","ja",926596,1],
  ["op-OP18-003","ja",926597,1],
  ["op-OP18-004","ja",926598,1],
  ["op-OP18-004_p1","ja",926599,2],
  ["op-OP18-005","ja",926600,1],
  ["op-OP18-006","ja",926601,1],
  ["op-OP18-007","ja",926602,1],
  ["op-OP18-008","ja",926603,1],
  ["op-OP18-009","ja",926605,1],
  ["op-OP18-010","ja",926606,1],
  ["op-OP18-011","ja",926607,1],
  ["op-OP18-011_p1","ja",926608,2],
  ["op-OP18-012","ja",926907,1],
  ["op-OP18-013","ja",926908,1],
  ["op-OP18-014","ja",926909,1],
  ["op-OP18-015","ja",926910,1],
  ["op-OP18-016","ja",926911,1],
  ["op-OP18-017","ja",926912,1],
  ["op-OP18-018","ja",926913,1],
  ["op-OP18-019","ja",926914,1],
  ["op-OP18-020","ja",926915,1],
  ["op-OP18-021","ja",926916,1],
  ["op-OP18-021_p1","ja",926917,2],
  ["op-OP18-022","ja",926918,1],
  ["op-OP18-022_p1","ja",926919,2],
  ["op-OP18-023","ja",926920,1],
  ["op-OP18-024","ja",926921,1],
  ["op-OP18-025","ja",926922,1],
  ["op-OP18-026","ja",926923,1],
  ["op-OP18-027","ja",926924,1],
  ["op-OP18-028","ja",926925,1],
  ["op-OP18-029","ja",926926,1],
  ["op-OP18-029_p1","ja",926927,2],
  ["op-OP18-030","ja",926928,1],
  ["op-OP18-031","ja",926929,1],
  ["op-OP18-031_p1","ja",926930,2],
  ["op-OP18-031_p2","ja",926931,3],
  ["op-OP18-032","ja",926932,1],
  ["op-OP18-033","ja",926933,1],
  ["op-OP18-034","ja",926934,1],
  ["op-OP18-034_p1","ja",926935,2],
  ["op-OP18-035","ja",926936,1],
  ["op-OP18-036","ja",926937,1],
  ["op-OP18-037","ja",926938,1],
  ["op-OP18-038","ja",926939,1],
  ["op-OP18-039","ja",926940,1],
  ["op-OP18-040","ja",926941,1],
  ["op-OP18-041","ja",926942,1],
  ["op-OP18-041_p1","ja",926943,2],
  ["op-OP18-042","ja",926944,1],
  ["op-OP18-043","ja",926945,1],
  ["op-OP18-044","ja",926946,1],
  ["op-OP18-045","ja",926947,1],
  ["op-OP18-046","ja",926948,1],
  ["op-OP18-046_p1","ja",926949,2],
  ["op-OP18-047","ja",926950,1],
  ["op-OP18-048","ja",926951,1],
  ["op-OP18-048_p1","ja",926952,2],
  ["op-OP18-049","ja",926953,1],
  ["op-OP18-050","ja",926954,1],
  ["op-OP18-051","ja",926955,1],
  ["op-OP18-051_p1","ja",926956,2],
  ["op-OP18-052","ja",926957,1],
  ["op-OP18-053","ja",926958,1],
  ["op-OP18-054","ja",926959,1],
  ["op-OP18-055","ja",926960,1],
  ["op-OP18-056","ja",926961,1],
  ["op-OP18-057","ja",926962,1],
  ["op-OP18-058","ja",926963,1],
  ["op-OP18-059","ja",926964,1],
  ["op-OP18-060","ja",926965,1],
  ["op-OP18-060_p1","ja",926966,2],
  ["op-OP18-060_p2","ja",926967,3],
  ["op-OP18-061","ja",926968,1],
  ["op-OP18-061_p1","ja",926969,2],
  ["op-OP18-062","ja",926970,1],
  ["op-OP18-063","ja",926971,1],
  ["op-OP18-064","ja",926972,1],
  ["op-OP18-065","ja",926974,1],
  ["op-OP18-065_p1","ja",926975,2],
  ["op-OP18-065_p2","ja",926976,3],
  ["op-OP18-066","ja",926977,1],
  ["op-OP18-067","ja",926978,1],
  ["op-OP18-068","ja",926979,1],
  ["op-OP18-069","ja",926980,1],
  ["op-OP18-070","ja",926981,1],
  ["op-OP18-071","ja",926982,1],
  ["op-OP18-072","ja",926983,1],
  ["op-OP18-073","ja",926984,1],
  ["op-OP18-074","ja",926985,1],
  ["op-OP18-075","ja",926986,1],
  ["op-OP18-076","ja",926987,1],
  ["op-OP18-077","ja",926988,1],
  ["op-OP18-078","ja",926989,1],
  ["op-OP18-079","ja",926990,1],
  ["op-OP18-079_p1","ja",926991,2],
  ["op-OP18-080","ja",926992,1],
  ["op-OP18-081","ja",926993,1],
  ["op-OP18-082","ja",926994,1],
  ["op-OP18-083","ja",926995,1],
  ["op-OP18-083_p1","ja",926996,2],
  ["op-OP18-084","ja",926997,1],
  ["op-OP18-084_p1","ja",926998,2],
  ["op-OP18-085","ja",927000,1],
  ["op-OP18-086","ja",927001,1],
  ["op-OP18-087","ja",927002,1],
  ["op-OP18-088","ja",927003,1],
  ["op-OP18-088_p1","ja",927004,2],
  ["op-OP18-089","ja",927005,1],
  ["op-OP18-090","ja",927006,1],
  ["op-OP18-091","ja",927007,1],
  ["op-OP18-092","ja",927008,1],
  ["op-OP18-093","ja",927009,1],
  ["op-OP18-093_p1","ja",927010,2],
  ["op-OP18-093_p2","ja",927011,3],
  ["op-OP18-094","ja",927012,1],
  ["op-OP18-095","ja",927013,1],
  ["op-OP18-096","ja",927014,1],
  ["op-OP18-096_p1","ja",927015,2],
  ["op-OP18-097","ja",927016,1],
  ["op-OP18-098","ja",927017,1],
  ["op-OP18-099","ja",927018,1],
  ["op-OP18-099_p1","ja",927019,2],
  ["op-OP18-100","ja",927020,1],
  ["op-OP18-100_p1","ja",927021,2],
  ["op-OP18-101","ja",927022,1],
  ["op-OP18-102","ja",927023,1],
  ["op-OP18-103","ja",927024,1],
  ["op-OP18-104","ja",927025,1],
  ["op-OP18-105","ja",927026,1],
  ["op-OP18-106","ja",927027,1],
  ["op-OP18-107","ja",927028,1],
  ["op-OP18-108","ja",927029,1],
  ["op-OP18-109","ja",927030,1],
  ["op-OP18-110","ja",927031,1],
  ["op-OP18-111","ja",927032,1],
  ["op-OP18-112","ja",927033,1],
  ["op-OP18-113","ja",927034,1],
  ["op-OP18-113_p1","ja",927035,2],
  ["op-OP18-114","ja",927036,1],
  ["op-OP18-115","ja",927037,1],
  ["op-OP18-116","ja",927038,1],
  ["op-OP18-117","ja",927039,1],
  ["op-OP18-118","ja",927040,1],
  ["op-OP18-118_p1","ja",927041,2],
  ["op-OP18-119","ja",927042,1],
  ["op-OP18-119_p1","ja",927043,2],
  ["op-OP13-012_p1","ja",926589,1],
  ["op-OP13-113_p2","ja",926590,1],
  ["op-OP17-040_p2","ja",926591,1],
  ["op-OP18-084_p2","ja",926999,3],
  ["op-ST24-004_p1","ja",927045,1],
  ["op-ST34-004_p1","ja",927046,1],
  ["op-OP18-064_p1JP","ja",926973,2]
];

export const UNLISTED=[{cardId:'op-don-735288',productId:'OP18',language:'ja',reason:'Nessun prodotto DON OP18 nella relativa espansione asiatica del catalogo ufficiale.'}];

const positive=value=>typeof value==='number'&&Number.isFinite(value)&&value>0;
export function marketCode(product){return /\((?:((?:OP|ST)\d{2}-\d{3}))\)/.exec(product.name)?.[1]||(/^Don!! \(OP18\)$/i.test(product.name)?'DON!!':'');}
const views=card=>card.imageVersions?.length?card.imageVersions:[{image:card.image,language:card.imageLanguage}];

export function auditMappings(catalog,productsData){
  const cards=new Map(catalog.cards.map(card=>[card.id,card])),products=productsData&&new Map(productsData.products.map(product=>[product.idProduct,product]));
  const seen=new Set();
  for(const[id,language,idProduct,version]of OP18_BINDINGS){
    const key=id+':OP18:'+language,card=cards.get(id);
    if(seen.has(key)||!card||card.game!=='onepiece'||!Number.isInteger(idProduct)||idProduct<=0||!Number.isInteger(version)||version<1)throw Error('Associazione non valida: '+key);
    seen.add(key);
    if(!views(card).some(view=>view.language===language)||!card.productVersions.some(product=>product.productId==='OP18'&&product.languages.includes(language)))throw Error('Stampa/lingua non disponibile: '+key);
    if(products){const product=products.get(idProduct);if(!product||product.idCategory!==1621||product.idExpansion!==EDITIONS[language]||marketCode(product)!==card.code)throw Error('Il catalogo Cardmarket non conferma prodotto/espansione/codice: '+key+' -> '+idProduct);}
  }
  const prints=catalog.cards.filter(card=>card.game==='onepiece'&&card.productVersions.some(product=>product.productId==='OP18')).flatMap(card=>views(card).filter(view=>card.productVersions.some(product=>product.productId==='OP18'&&product.languages.includes(view.language))).map(view=>({cardId:card.id,productId:'OP18',language:view.language})));
  const missing=prints.filter(print=>!seen.has(print.cardId+':OP18:'+print.language));
  for(const print of missing)if(!UNLISTED.some(item=>item.cardId===print.cardId&&item.language===print.language))throw Error('Nuova stampa senza associazione: '+JSON.stringify(print));
  for(const item of UNLISTED)if(!missing.some(print=>print.cardId===item.cardId&&print.language===item.language))throw Error('Esclusione obsoleta: '+item.cardId);
  return{cards:new Set(prints.map(print=>print.cardId)).size,scans:prints.length,mapped:seen.size,english:OP18_BINDINGS.filter(item=>item[1]==='en').length,japanese:OP18_BINDINGS.filter(item=>item[1]==='ja').length,unlisted:missing.map(print=>({...print,reason:UNLISTED.find(item=>item.cardId===print.cardId&&item.language===print.language).reason}))};
}

export function buildGuide(catalog,productsData,pricesData){
  if(productsData.version!==1||pricesData.version!==1||!Array.isArray(productsData.products)||!Array.isArray(pricesData.priceGuides)||!Number.isFinite(Date.parse(pricesData.createdAt)))throw Error('Formato del listino ufficiale non riconosciuto.');
  auditMappings(catalog,productsData);
  const prices=new Map(pricesData.priceGuides.map(price=>[price.idProduct,price]));
  return{schemaVersion:2,game:'onepiece',scope:'OP18',currency:'EUR',metric:'trend',createdAt:pricesData.createdAt,catalogCreatedAt:productsData.createdAt,sources:SOURCES,entries:OP18_BINDINGS.map(([cardId,language,idProduct])=>{
    const price=prices.get(idProduct),entry={cardId,productId:'OP18',language,idProduct,idExpansion:EDITIONS[language],trend:positive(price?.trend)?price.trend:null};
    for(const field of PRICE_FIELDS.filter(field=>field!=='trend'))if(positive(price?.[field]))entry[field]=price[field];
    return entry;
  })};
}

export function languageReport(catalog,guide,language='ja'){
  const cards=new Map(catalog.cards.map(card=>[card.id,card])),entries=guide.entries.filter(entry=>entry.language===language);
  return{language,createdAt:guide.createdAt,associated:entries.length,withTrend:entries.filter(entry=>positive(entry.trend)).length,available:entries.filter(entry=>PRICE_FIELDS.some(field=>positive(entry[field]))).map(entry=>({cardId:entry.cardId,name:cards.get(entry.cardId)?.name,code:cards.get(entry.cardId)?.code,idProduct:entry.idProduct,...Object.fromEntries(PRICE_FIELDS.filter(field=>positive(entry[field])).map(field=>[field,entry[field]]))}))};
}
export function candidateProducts(catalog,productsData,productId='OP18'){
  const cards=catalog.cards.filter(card=>card.game==='onepiece'&&card.productVersions.some(product=>product.productId===productId));
  return [...new Set(cards.map(card=>card.code))].map(code=>({code,cards:cards.filter(card=>card.code===code).map(card=>({cardId:card.id,name:card.name,rarity:card.rarity,images:views(card)})),products:productsData.products.filter(product=>marketCode(product)===code&&(productId!=='OP18'||Object.values(EDITIONS).includes(product.idExpansion))).map(product=>({idProduct:product.idProduct,idExpansion:product.idExpansion,idMetacard:product.idMetacard,name:product.name,dateAdded:product.dateAdded}))}));
}

async function loadCatalog(){const source=(await readFile(path.join(root,'public/catalog.js'),'utf8')).trim(),prefix='globalThis.TCG_ART_ATLAS_CATALOG=';if(!source.startsWith(prefix)||!source.endsWith(';'))throw Error('Formato del catalogo locale non valido');return JSON.parse(source.slice(prefix.length,-1));}
async function download(url){const response=await fetch(url,{signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('Download ufficiale non riuscito: '+response.status);return response.json();}
async function command(){
  const action=process.argv[2]||'audit',catalog=await loadCatalog(),target=path.join(root,'public/cardmarket-prices.json');
  if(action==='refresh'){
    const index=process.argv.indexOf('--source-dir'),sourceDir=index>=0?process.argv[index+1]:null;
    if(index>=0&&!sourceDir)throw Error('Indica la cartella dei file ufficiali cm-products.json e cm-prices.json');
    const[products,prices]=sourceDir?await Promise.all(['products','prices'].map(async name=>JSON.parse(await readFile(path.join(sourceDir,'cm-'+name+'.json'),'utf8')))):await Promise.all([download(SOURCES.products),download(SOURCES.prices)]);
    const guide=buildGuide(catalog,products,prices);
    await writeFile(target,JSON.stringify(guide,null,2)+'\n');
    console.log(JSON.stringify({coverage:auditMappings(catalog,products),japanese:languageReport(catalog,guide)},null,2));
  }else if(action==='audit'){
    const guide=JSON.parse(await readFile(target,'utf8')),coverage=auditMappings(catalog),keys=new Set(guide.entries.map(entry=>entry.cardId+':'+entry.language));
    if(keys.size!==OP18_BINDINGS.length||guide.entries.length!==keys.size)throw Error('Listino incompleto o duplicato');
    for(const[id,language,idProduct]of OP18_BINDINGS){const entry=guide.entries.find(entry=>entry.cardId===id&&entry.language===language);if(!entry||entry.idProduct!==idProduct||entry.idExpansion!==EDITIONS[language])throw Error('Listino diverso dalle associazioni curate: '+id);}
    console.log(JSON.stringify(coverage,null,2));
  }else if(action==='candidates'){
    const index=process.argv.indexOf('--source-dir'),sourceDir=index>=0?process.argv[index+1]:null,productId=process.argv[3]&&!process.argv[3].startsWith('--')?process.argv[3]:'OP18';
    const products=sourceDir?JSON.parse(await readFile(path.join(sourceDir,'cm-products.json'),'utf8')):await download(SOURCES.products);
    console.log(JSON.stringify(candidateProducts(catalog,products,productId),null,2));
  }else if(action==='report'){
    const language=process.argv[3]||'ja',guide=JSON.parse(await readFile(target,'utf8'));console.log(JSON.stringify(languageReport(catalog,guide,language),null,2));
  }else throw Error('Usa refresh [--source-dir cartella], audit, report [ja|en] o candidates [set] [--source-dir cartella]');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))command().catch(error=>{console.error(error.message);process.exitCode=1;});
