import {loadCatalog} from './catalog.mjs';
import path from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const additionalMarkets=JSON.parse(await readFile(path.join(root,'scripts/cardmarket-bindings.json'),'utf8'));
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
  ["op-don-735289","en",923826,null],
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
  ["op-don-735288","en",923825,1],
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

// OP17 bindings were checked by code, edition and artwork, with separate EN/JP IDs.
// Kaido OP17-062: local p1 = normal AA (V2), p2 = Manga (V3), p3 = Super AA (V4).
// Several third-party previews reuse the base art for Pandaman and Kaido variants.
// Rocks Pirates DON V1 is 904350 in English; 904167 is the different V2 printing.
// The four DON scans here are the base printings, not the gold/foil alternatives.
export const OP17_EDITIONS={en:6492,ja:6723};
export const OP17_BINDINGS=[
  ["op-don-710859","ja",911339,null],
  ["op-don-710860","ja",911335,null],
  ["op-don-711421","ja",911333,null],
  ["op-don-710859","en",904164,null],
  ["op-don-710860","en",904162,null],
  ["op-don-711421","en",904166,null],
  ["op-OP13-028_p2","en",904152,1],
  ["op-OP17-preview-OP17-001","en",903879,1],
  ["op-EB04-061_p2","en",904160,1],
  ["op-OP17-001_p1","en",903880,2],
  ["op-OP17-002","en",903881,1],
  ["op-OP17-003","en",903882,1],
  ["op-OP17-004","en",903883,1],
  ["op-OP17-005","en",903884,1],
  ["op-OP17-005_p1","en",903885,2],
  ["op-OP17-005_p2","en",903886,3],
  ["op-OP17-006","en",903887,1],
  ["op-OP17-006_p1","en",903888,2],
  ["op-OP17-007","en",903889,1],
  ["op-OP17-008","en",903890,1],
  ["op-OP17-009","en",903891,1],
  ["op-OP17-010","en",903892,1],
  ["op-OP17-011","en",903893,1],
  ["op-OP17-012","en",903894,1],
  ["op-OP17-013","en",903895,1],
  ["op-OP17-014","en",903896,1],
  ["op-OP17-015","en",903897,1],
  ["op-OP17-016","en",903898,1],
  ["op-OP17-017","en",903899,1],
  ["op-OP17-018","en",903900,1],
  ["op-OP17-019","en",903901,1],
  ["op-OP17-020","en",903902,1],
  ["op-OP17-020_p1","en",903903,2],
  ["op-OP17-021","en",903904,1],
  ["op-OP17-022","en",903905,1],
  ["op-OP17-022_p1","en",903906,2],
  ["op-OP17-022_p2","en",903907,3],
  ["op-OP17-023","en",903908,1],
  ["op-OP17-024","en",903909,1],
  ["op-OP17-025","en",903910,1],
  ["op-OP17-025_p1","en",903911,2],
  ["op-OP17-026","en",903912,1],
  ["op-OP17-027","en",903913,1],
  ["op-OP17-027_p1","en",903914,2],
  ["op-OP17-028","en",903915,1],
  ["op-OP17-029","en",903916,1],
  ["op-OP17-030","en",903917,1],
  ["op-OP17-031","en",903918,1],
  ["op-OP17-031_p1","en",903919,2],
  ["op-OP17-032","en",903920,1],
  ["op-OP17-033","en",903921,1],
  ["op-OP17-034","en",903922,1],
  ["op-OP17-035","en",903923,1],
  ["op-OP17-036","en",903924,1],
  ["op-OP17-037","en",903925,1],
  ["op-OP17-037_p1","en",903926,2],
  ["op-OP17-038","en",903927,1],
  ["op-OP17-039","en",903928,1],
  ["op-OP17-039_p1","en",903929,2],
  ["op-OP17-040","en",904022,1],
  ["op-OP17-040_p1","en",904023,2],
  ["op-OP17-041","en",904024,1],
  ["op-OP17-042","en",904027,1],
  ["op-OP17-043","en",904029,1],
  ["op-OP17-044","en",904030,1],
  ["op-OP17-045","en",904032,1],
  ["op-OP17-045_p1","en",904033,2],
  ["op-OP17-046","en",904034,1],
  ["op-OP17-046_p1","en",904035,2],
  ["op-OP17-047","en",904036,1],
  ["op-OP17-048","en",904037,1],
  ["op-OP17-048_p1","en",904038,2],
  ["op-OP17-049","en",904039,1],
  ["op-OP17-049_p1","en",904040,2],
  ["op-OP17-050","en",904041,1],
  ["op-OP17-051","en",904042,1],
  ["op-OP17-052","en",904043,1],
  ["op-OP17-053","en",904044,1],
  ["op-OP17-054","en",904045,1],
  ["op-OP17-054_p1","en",904046,2],
  ["op-OP17-055","en",904047,1],
  ["op-OP17-056","en",904048,1],
  ["op-OP17-057","en",904049,1],
  ["op-OP17-058","en",904050,1],
  ["op-OP17-058_p1","en",904051,2],
  ["op-OP17-059","en",904053,1],
  ["op-OP17-060","en",904054,1],
  ["op-OP17-061","en",904055,1],
  ["op-OP17-061_p1","en",904056,2],
  ["op-OP17-062","en",904057,1],
  ["op-OP17-062_p1","en",904058,2],
  ["op-OP17-062_p2","en",904059,3],
  ["op-OP17-062_p3","en",904060,4],
  ["op-OP17-063","en",904061,1],
  ["op-OP17-063_p1","en",904062,2],
  ["op-OP17-064","en",904063,1],
  ["op-OP17-065","en",904064,1],
  ["op-OP17-066","en",904065,1],
  ["op-OP17-067","en",904066,1],
  ["op-OP17-068","en",904067,1],
  ["op-OP17-069","en",904068,1],
  ["op-OP17-070","en",904069,1],
  ["op-OP17-070_p1","en",904086,2],
  ["op-OP17-071","en",904087,1],
  ["op-OP17-072","en",904088,1],
  ["op-OP17-073","en",904089,1],
  ["op-OP17-074","en",904090,1],
  ["op-OP17-075","en",904091,1],
  ["op-OP17-076","en",904092,1],
  ["op-OP17-077","en",904093,1],
  ["op-OP17-078","en",904094,1],
  ["op-OP17-079","en",904095,1],
  ["op-OP17-079_p1","en",904096,2],
  ["op-OP17-079_p2","en",904097,3],
  ["op-OP17-080","en",904098,1],
  ["op-OP17-080_p1","en",904099,2],
  ["op-OP17-081","en",904100,1],
  ["op-OP17-082","en",904101,1],
  ["op-OP17-083","en",904102,1],
  ["op-OP17-084","en",904103,1],
  ["op-OP17-085","en",904104,1],
  ["op-OP17-086","en",904105,1],
  ["op-OP17-087","en",904106,1],
  ["op-OP17-087_p1","en",904107,2],
  ["op-OP17-088","en",904108,1],
  ["op-OP17-088_p1","en",904109,2],
  ["op-OP17-089","en",904110,1],
  ["op-OP17-090","en",904111,1],
  ["op-OP17-091","en",904112,1],
  ["op-OP17-092","en",904113,1],
  ["op-OP17-093","en",904114,1],
  ["op-OP17-093_p1","en",904115,2],
  ["op-OP17-094","en",904116,1],
  ["op-OP17-095","en",904117,1],
  ["op-OP17-096","en",904118,1],
  ["op-OP17-097","en",904119,1],
  ["op-OP17-098","en",904120,1],
  ["op-OP17-099","en",904121,1],
  ["op-OP17-099_p1","en",904122,2],
  ["op-OP17-100","en",904123,1],
  ["op-OP17-101","en",904124,1],
  ["op-OP17-102","en",904125,1],
  ["op-OP17-103","en",904126,1],
  ["op-OP17-104","en",904127,1],
  ["op-OP17-105","en",904128,1],
  ["op-OP17-106","en",904129,1],
  ["op-OP17-107","en",904130,1],
  ["op-OP17-107_p1","en",904131,2],
  ["op-OP17-108","en",904132,1],
  ["op-OP17-109","en",904133,1],
  ["op-OP17-110","en",904134,1],
  ["op-OP17-111","en",904135,1],
  ["op-OP17-112","en",904136,1],
  ["op-OP17-112_p1","en",904137,2],
  ["op-OP17-112_p2","en",904138,3],
  ["op-OP17-113","en",904139,1],
  ["op-OP17-114","en",904140,1],
  ["op-OP17-114_p1","en",904141,2],
  ["op-OP17-115","en",904142,1],
  ["op-OP17-116","en",904143,1],
  ["op-OP17-117","en",904144,1],
  ["op-OP17-118","en",904145,1],
  ["op-OP17-118_p1","en",904146,2],
  ["op-OP17-118_p2","en",904147,3],
  ["op-OP17-119","en",904148,1],
  ["op-OP17-119_p1","en",904149,2],
  ["op-EB04-007_p2","en",904150,1],
  ["op-OP12-056_p2","en",904151,1],
  ["op-OP14-108_p3","en",904153,1],
  ["op-OP16-098_p2","en",904154,1],
  ["op-ST27-005_p1","en",904157,1],
  ["op-ST31-004_p1","en",904158,1],
  ["op-ST32-002_p1","en",904159,1],
  ["op-don-712747","en",904163,1],
  ["op-don-712748","en",904161,1],
  ["op-don-712749","en",904350,1],
  ["op-don-712750","en",904165,1],
  ["op-P-084_p1","en",904155,1],
  ["op-P-107_p1","en",904156,1],
  ["op-OP13-028_p2","ja",904800,1],
  ["op-OP17-preview-OP17-001","ja",904803,1],
  ["op-EB04-061_p2","ja",904798,1],
  ["op-OP17-001_p1","ja",904804,2],
  ["op-OP17-002","ja",904805,1],
  ["op-OP17-003","ja",904806,1],
  ["op-OP17-004","ja",904807,1],
  ["op-OP17-005","ja",904808,1],
  ["op-OP17-005_p1","ja",904809,2],
  ["op-OP17-005_p2","ja",904810,3],
  ["op-OP17-006","ja",904811,1],
  ["op-OP17-006_p1","ja",904812,2],
  ["op-OP17-007","ja",904813,1],
  ["op-OP17-008","ja",904814,1],
  ["op-OP17-009","ja",904815,1],
  ["op-OP17-010","ja",904816,1],
  ["op-OP17-011","ja",904817,1],
  ["op-OP17-012","ja",904818,1],
  ["op-OP17-013","ja",904819,1],
  ["op-OP17-014","ja",904820,1],
  ["op-OP17-015","ja",904821,1],
  ["op-OP17-016","ja",904822,1],
  ["op-OP17-017","ja",904823,1],
  ["op-OP17-018","ja",904824,1],
  ["op-OP17-019","ja",904825,1],
  ["op-OP17-020","ja",904826,1],
  ["op-OP17-020_p1","ja",904827,2],
  ["op-OP17-021","ja",904828,1],
  ["op-OP17-022","ja",904829,1],
  ["op-OP17-022_p1","ja",904830,2],
  ["op-OP17-022_p2","ja",904831,3],
  ["op-OP17-023","ja",904832,1],
  ["op-OP17-024","ja",904833,1],
  ["op-OP17-025","ja",904834,1],
  ["op-OP17-025_p1","ja",904835,2],
  ["op-OP17-026","ja",904836,1],
  ["op-OP17-027","ja",904837,1],
  ["op-OP17-027_p1","ja",904838,2],
  ["op-OP17-028","ja",904839,1],
  ["op-OP17-029","ja",904840,1],
  ["op-OP17-030","ja",904841,1],
  ["op-OP17-031","ja",904842,1],
  ["op-OP17-031_p1","ja",904843,2],
  ["op-OP17-032","ja",904844,1],
  ["op-OP17-033","ja",904845,1],
  ["op-OP17-034","ja",904847,1],
  ["op-OP17-035","ja",904848,1],
  ["op-OP17-036","ja",904849,1],
  ["op-OP17-037","ja",904850,1],
  ["op-OP17-037_p1","ja",904851,2],
  ["op-OP17-038","ja",904852,1],
  ["op-OP17-039","ja",904853,1],
  ["op-OP17-039_p1","ja",904854,2],
  ["op-OP17-040","ja",904855,1],
  ["op-OP17-041","ja",904856,1],
  ["op-OP17-042","ja",904857,1],
  ["op-OP17-043","ja",904858,1],
  ["op-OP17-044","ja",904859,1],
  ["op-OP17-045","ja",904860,1],
  ["op-OP17-045_p1","ja",904861,2],
  ["op-OP17-046","ja",904862,1],
  ["op-OP17-046_p1","ja",904863,2],
  ["op-OP17-047","ja",904864,1],
  ["op-OP17-048","ja",904865,1],
  ["op-OP17-048_p1","ja",904866,2],
  ["op-OP17-049","ja",904867,1],
  ["op-OP17-049_p1","ja",904868,2],
  ["op-OP17-050","ja",904869,1],
  ["op-OP17-051","ja",904870,1],
  ["op-OP17-052","ja",904871,1],
  ["op-OP17-053","ja",904872,1],
  ["op-OP17-054","ja",904873,1],
  ["op-OP17-054_p1","ja",904874,2],
  ["op-OP17-055","ja",904875,1],
  ["op-OP17-056","ja",904876,1],
  ["op-OP17-057","ja",904877,1],
  ["op-OP17-058","ja",904878,1],
  ["op-OP17-058_p1","ja",904879,2],
  ["op-OP17-059","ja",904880,1],
  ["op-OP17-060","ja",904881,1],
  ["op-OP17-061","ja",904882,1],
  ["op-OP17-061_p1","ja",904883,2],
  ["op-OP17-062","ja",904884,1],
  ["op-OP17-062_p1","ja",904885,2],
  ["op-OP17-062_p2","ja",904886,3],
  ["op-OP17-062_p3","ja",904887,4],
  ["op-OP17-063","ja",904888,1],
  ["op-OP17-063_p1","ja",904889,2],
  ["op-OP17-064","ja",904890,1],
  ["op-OP17-065","ja",904891,1],
  ["op-OP17-066","ja",904892,1],
  ["op-OP17-067","ja",904893,1],
  ["op-OP17-068","ja",904894,1],
  ["op-OP17-069","ja",904895,1],
  ["op-OP17-070","ja",904896,1],
  ["op-OP17-070_p1","ja",904897,2],
  ["op-OP17-071","ja",904898,1],
  ["op-OP17-072","ja",904899,1],
  ["op-OP17-073","ja",904900,1],
  ["op-OP17-074","ja",904901,1],
  ["op-OP17-075","ja",904902,1],
  ["op-OP17-076","ja",904903,1],
  ["op-OP17-077","ja",904904,1],
  ["op-OP17-078","ja",904905,1],
  ["op-OP17-079","ja",904906,1],
  ["op-OP17-079_p1","ja",904907,2],
  ["op-OP17-079_p2","ja",904908,3],
  ["op-OP17-080","ja",904909,1],
  ["op-OP17-080_p1","ja",904910,2],
  ["op-OP17-081","ja",904911,1],
  ["op-OP17-082","ja",904912,1],
  ["op-OP17-083","ja",904918,1],
  ["op-OP17-084","ja",904920,1],
  ["op-OP17-085","ja",904921,1],
  ["op-OP17-086","ja",904923,1],
  ["op-OP17-087","ja",904924,1],
  ["op-OP17-087_p1","ja",904926,2],
  ["op-OP17-088","ja",904927,1],
  ["op-OP17-088_p1","ja",904928,2],
  ["op-OP17-089","ja",904930,1],
  ["op-OP17-090","ja",904931,1],
  ["op-OP17-091","ja",904933,1],
  ["op-OP17-092","ja",904944,1],
  ["op-OP17-093","ja",904946,1],
  ["op-OP17-093_p1","ja",904948,2],
  ["op-OP17-094","ja",904950,1],
  ["op-OP17-095","ja",904951,1],
  ["op-OP17-096","ja",904954,1],
  ["op-OP17-097","ja",904956,1],
  ["op-OP17-098","ja",904957,1],
  ["op-OP17-099","ja",904959,1],
  ["op-OP17-099_p1","ja",904960,2],
  ["op-OP17-100","ja",904963,1],
  ["op-OP17-101","ja",904964,1],
  ["op-OP17-102","ja",904966,1],
  ["op-OP17-103","ja",904967,1],
  ["op-OP17-104","ja",904969,1],
  ["op-OP17-105","ja",904971,1],
  ["op-OP17-106","ja",904972,1],
  ["op-OP17-107","ja",904973,1],
  ["op-OP17-107_p1","ja",904974,2],
  ["op-OP17-108","ja",904976,1],
  ["op-OP17-109","ja",904977,1],
  ["op-OP17-110","ja",904979,1],
  ["op-OP17-111","ja",904981,1],
  ["op-OP17-112","ja",904983,1],
  ["op-OP17-112_p1","ja",904984,2],
  ["op-OP17-112_p2","ja",904985,3],
  ["op-OP17-113","ja",904986,1],
  ["op-OP17-114","ja",904987,1],
  ["op-OP17-114_p1","ja",904988,2],
  ["op-OP17-115","ja",904989,1],
  ["op-OP17-116","ja",904990,1],
  ["op-OP17-117","ja",904991,1],
  ["op-OP17-118","ja",904992,1],
  ["op-OP17-118_p1","ja",904993,2],
  ["op-OP17-118_p2","ja",904994,3],
  ["op-OP17-119","ja",904995,1],
  ["op-OP17-119_p1","ja",904996,2],
  ["op-EB04-007_p2","ja",904797,1],
  ["op-OP12-056_p2","ja",904799,1],
  ["op-OP14-108_p3","ja",904801,1],
  ["op-OP16-098_p2","ja",904802,1],
  ["op-ST27-005_p1","ja",904997,1],
  ["op-ST31-004_p1","ja",904998,1],
  ["op-ST32-002_p1","ja",904999,1],
  ["op-OP17-033_p1JP","ja",904846,2],
  ["op-don-712747","ja",911338,1],
  ["op-don-712748","ja",911334,1],
  ["op-don-712749","ja",911336,1],
  ["op-don-712750","ja",911332,1],
  ["op-P-084_p1","ja",905030,1],
  ["op-P-107_p1","ja",905029,1]
];
export const SET_MARKETS={OP18:{editions:EDITIONS,bindings:OP18_BINDINGS},OP17:{editions:OP17_EDITIONS,bindings:OP17_BINDINGS},...additionalMarkets};
export const curatedBindings=()=>Object.entries(SET_MARKETS).flatMap(([productId,{bindings}])=>bindings.map(([cardId,language,idProduct,version])=>({cardId,productId,language,idProduct,version})));

export const UNLISTED=[
  {cardId:'op-optcg-op18-119-saint-shamrock-p1',productId:'OP18',language:'en',reason:'Saint Shamrock con bordo dorato, distinto dalla versione alternativa già quotata.'},
  {cardId:'op-optcg-don-card-don-4',productId:'OP17',language:'en',reason:'Rocks con bordo dorato, abbinamento distinto da verificare.'},
  {cardId:'op-don-735288',productId:'OP18',language:'ja',reason:'Nessun prodotto DON OP18 nella relativa espansione asiatica del catalogo ufficiale.'},...Object.entries(additionalMarkets).flatMap(([productId,market])=>market.unlisted.map(row=>({...row,productId})))];

const positive=value=>typeof value==='number'&&Number.isFinite(value)&&value>0;
export function marketCode(product,market){
  const code=/\(\s*((?:OP|ST|EB|PRB)\d{2}-\d{3}|P-\d{3})\s*\)/.exec(product.name)?.[1]||(/^Don!!(?:\s*\(|$)/i.test(product.name)?'DON!!':'');
  const correction=market?.codeCorrections?.[product.idProduct];
  if(!correction||code===correction.code)return code;
  if(product.name!==correction.catalogName||!correction.reason?.trim()||!/^https:\/\/www\.cardmarket\.com\/[a-z]+\/OnePiece\/Products\/Singles\//.test(correction.source)||!/^((OP|ST|EB|PRB)\d{2}-\d{3}|P-\d{3})$/.test(correction.code))throw Error('Correzione del codice CM non confermata: '+product.idProduct);
  return correction.code;
}
const views=card=>card.imageVersions?.length?card.imageVersions:[{image:card.image,language:card.imageLanguage}];
// Product scans use distinct Cardmarket directories for each regional edition.
const scanEditions={
  5262:['en','STP'],
  5267:['en','PB-XX'],6625:['ja','PB-JP'],
  5303:['en','UP'],5510:['ja','UP-JP'],5230:['en','P'],5511:['ja','P-JP'],
  5805:['en','PRB01'],5804:['ja','PRB01-JP'],6242:['en','PRB02'],6233:['ja','PRB02-JP']
};
export function marketEdition(market,language,idProduct,cardId){
  const external=market.externalProducts?.[idProduct];
  if(!external)return market.editions[language];
  const [region,folder]=scanEditions[external.idExpansion]||[];
  const scan=region===language && external.source===`https://product-images.s3.cardmarket.com/1621/${folder}/${idProduct}/${idProduct}.jpg`;
  const detail=/^https:\/\/www\.cardmarket\.com\/[a-z]+\/OnePiece\/Products\/Singles\//.test(external.source||'');
  if(!Number.isInteger(external.idExpansion)||external.idExpansion<=0||!external.cardIds?.includes(cardId)||!external.languages?.includes(language)||!external.reason?.trim()||!(detail||scan))throw Error('Provenienza CM esterna non confermata: '+idProduct+':'+cardId+':'+language);
  return external.idExpansion;
}
export function marketSearches(card,market,language){
  const search=(name,edition)=>{const url=new URL('https://www.cardmarket.com/it/OnePiece/Products/Search');url.searchParams.set('searchString',name);if(edition)url.searchParams.set('idExpansion',edition);return url.href;};
  return{byCodeAndSet:search(card.code,market?.editions[language]),byName:search(card.name)};
}
function exclusionReview(market,cardId,language){
  const reviews=(market.exclusionReviews||[]).filter(row=>row.language===language&&row.cardIds?.includes(cardId));
  if(reviews.length>1)throw Error('Verifica CM duplicata: '+cardId+':'+language);
  const review=reviews[0];if(!review)return;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(review.checkedAt)||!Number.isFinite(Date.parse(review.checkedAt))||!review.reason?.trim()||!review.sources?.length||!review.sources.every(url=>/^https:\/\/www\.cardmarket\.com\/[a-z]+\/OnePiece\/(Products\/(Search(?:\?|$)|Singles\/)|Cards\/)/.test(url)))throw Error('Verifica CM non documentata: '+cardId+':'+language);
  return review;
}

export function auditMappings(catalog,productsData,productId='OP18'){
  return auditProducts(catalog,productsData,[productId])[productId];
}

// Share indexes within a single run, never across revisions of the input catalog.
export function auditProducts(catalog,productsData,productIds=Object.keys(SET_MARKETS)){
  const cards=new Map(),byProduct=new Map(productIds.map(id=>[id,new Set()]));
  for(const card of catalog.cards){
    if(card.game!=='onepiece')continue;
    cards.set(card.id,card);
    for(const product of card.productVersions)byProduct.get(product.productId)?.add(card);
  }
  const products=productsData&&new Map(productsData.products.map(product=>[product.idProduct,product]));
  return Object.fromEntries(productIds.map(id=>[id,auditProduct(id,cards,byProduct.get(id),products)]));
}

function auditProduct(productId,cards,productCards,products){
  const market=SET_MARKETS[productId];if(!market)throw Error('Espansione Cardmarket non configurata: '+productId);
  const exclusions=UNLISTED.filter(item=>item.productId===productId);
  const scopedCards=market.scopedCardIds&&new Set(market.scopedCardIds);
  if(scopedCards&&(!scopedCards.size||scopedCards.size!==market.scopedCardIds.length||[...scopedCards].some(id=>!cards.get(id)?.productVersions?.some(product=>product.productId===productId))))throw Error('Copertura Cardmarket parziale non valida: '+productId);
  const seen=new Set(),marketIds=new Map();
  for(const[id,language,idProduct,version]of market.bindings){
    const key=id+':'+productId+':'+language,card=cards.get(id);
    if(seen.has(key)||!card||card.game!=='onepiece'||!Number.isInteger(idProduct)||idProduct<=0||(version!==null&&(!Number.isInteger(version)||version<1))||!Number.isInteger(market.editions[language])||market.editions[language]<=0)throw Error('Associazione non valida: '+key);
    seen.add(key);
    if(marketIds.has(idProduct)){
      const previous=marketIds.get(idProduct),evidence=market.sharedProducts?.[idProduct],shared=evidence?.cardIds;
      const sharedLanguage=evidence?.languages?.includes(previous.language)&&evidence.languages.includes(language)&&marketEdition(market,previous.language,idProduct,previous.id)===marketEdition(market,language,idProduct,id)&&evidence.reason?.trim()&&/^https:\/\/www\.cardmarket\.com\//.test(evidence.source||'');
      if(!shared?.includes(previous.id)||!shared.includes(id)||(previous.language!==language&&!sharedLanguage)||previous.code!==card.code)throw Error('Prodotto Cardmarket associato a più stampe non verificate: '+idProduct);
    }
    marketIds.set(idProduct,{id,language,code:card.code});
    if((scopedCards&&(!scopedCards.has(id)||card.imageLanguage!==language))||!views(card).some(view=>view.language===language)||!card.productVersions.some(product=>product.productId===productId&&product.languages.includes(language)))throw Error('Stampa/lingua non disponibile: '+key);
    const edition=marketEdition(market,language,idProduct,id);
    if(products){const product=products.get(idProduct);if(!product||product.idCategory!==1621||product.idExpansion!==edition||marketCode(product,market)!==card.code)throw Error('Il catalogo Cardmarket non conferma prodotto/espansione/codice: '+key+' -> '+idProduct);}
  }
  const prints=[...productCards].filter(card=>!scopedCards||scopedCards.has(card.id)).flatMap(card=>views(card).filter(view=>card.productVersions.some(product=>product.productId===productId&&product.languages.includes(view.language))&&(!scopedCards||card.imageLanguage===view.language)).map(view=>({cardId:card.id,productId,language:view.language})));
  const missing=prints.filter(print=>!seen.has(print.cardId+':'+productId+':'+print.language));
  for(const print of missing)if(!exclusions.some(item=>item.cardId===print.cardId&&item.language===print.language))throw Error('Nuova stampa senza associazione: '+JSON.stringify(print));
  for(const item of exclusions){if(!item.reason?.trim())throw Error('Esclusione senza motivazione: '+item.cardId);if(!missing.some(print=>print.cardId===item.cardId&&print.language===item.language))throw Error('Esclusione obsoleta: '+item.cardId);}
  for(const review of market.exclusionReviews||[])for(const id of review.cardIds){if(!exclusions.some(item=>item.cardId===id&&item.language===review.language))throw Error('Verifica CM obsoleta: '+id);exclusionReview(market,id,review.language);}
  return{productId,cards:new Set(prints.map(print=>print.cardId)).size,scans:prints.length,mapped:seen.size,english:market.bindings.filter(item=>item[1]==='en').length,japanese:market.bindings.filter(item=>item[1]==='ja').length,unlisted:missing.map(print=>({...print,reason:exclusions.find(item=>item.cardId===print.cardId&&item.language===print.language).reason}))};
}

export function auditGuide(catalog,guide){
  const coverage=auditProducts(catalog),bindings=curatedBindings();
  const entries=new Map(guide.entries.map(entry=>[entry.cardId+':'+entry.productId+':'+entry.language,entry]));
  if(entries.size!==bindings.length||guide.entries.length!==entries.size)throw Error('Listino incompleto o duplicato');
  for(const{cardId,productId,language,idProduct}of bindings){
    const entry=entries.get(cardId+':'+productId+':'+language);
    if(!entry||entry.idProduct!==idProduct||entry.idExpansion!==marketEdition(SET_MARKETS[productId],language,idProduct,cardId))throw Error('Listino diverso dalle associazioni curate: '+cardId);
  }
  return coverage;
}

export function buildGuide(catalog,productsData,pricesData,summary){
  if(productsData.version!==1||pricesData.version!==1||!Array.isArray(productsData.products)||!Array.isArray(pricesData.priceGuides)||!Number.isFinite(Date.parse(pricesData.createdAt)))throw Error('Formato del listino ufficiale non riconosciuto.');
  const coverage=auditProducts(catalog,productsData);
  if(summary)summary.coverage=coverage;
  const prices=new Map(pricesData.priceGuides.map(price=>[price.idProduct,price]));
  return{schemaVersion:2,game:'onepiece',scope:Object.keys(SET_MARKETS).sort().join(','),currency:'EUR',metric:'trend-or-low',createdAt:pricesData.createdAt,catalogCreatedAt:productsData.createdAt,sources:SOURCES,entries:curatedBindings().map(({cardId,productId,language,idProduct})=>{
    const price=prices.get(idProduct),entry={cardId,productId,language,idProduct,idExpansion:marketEdition(SET_MARKETS[productId],language,idProduct,cardId),trend:positive(price?.trend)?price.trend:null};
    for(const field of PRICE_FIELDS.filter(field=>field!=='trend'))if(positive(price?.[field]))entry[field]=price[field];
    return entry;
  })};
}

export function languageReport(catalog,guide,language='ja',productId){
  const cards=new Map(catalog.cards.map(card=>[card.id,card])),entries=guide.entries.filter(entry=>entry.language===language&&(!productId||entry.productId===productId));
  return{language,...(productId?{productId}:{}),createdAt:guide.createdAt,associated:entries.length,withTrend:entries.filter(entry=>positive(entry.trend)).length,available:entries.filter(entry=>PRICE_FIELDS.some(field=>positive(entry[field]))).map(entry=>({cardId:entry.cardId,productId:entry.productId,name:cards.get(entry.cardId)?.name,code:cards.get(entry.cardId)?.code,idProduct:entry.idProduct,...Object.fromEntries(PRICE_FIELDS.filter(field=>positive(entry[field])).map(field=>[field,entry[field]]))}))};
}
export function missingReport(catalog,selection='families',guide){
  const cards=new Map(catalog.cards.map(card=>[card.id,card]));
  const productIds=Object.keys(SET_MARKETS).filter(id=>{
    if(selection==='all')return true;
    if(selection==='families')return /^(ST|EB|PRB)\d/.test(id);
    return ['ST','EB','PRB'].includes(selection)?id.startsWith(selection):id===selection;
  });
  if(!productIds.length)throw Error('Prodotto o famiglia non configurata: '+selection);
  const coverage=auditProducts(catalog,undefined,productIds);
  const entries=productIds.flatMap(productId=>coverage[productId].unlisted.map(item=>{
    const card=cards.get(item.cardId),market=SET_MARKETS[productId],details=market.unlisted?.find(row=>row.cardId===item.cardId&&row.language===item.language),review=exclusionReview(market,item.cardId,item.language);
    return{...item,...details,status:review?'no_product':details?.candidateProductIds?.length?'unverified':'unlisted',checkedAt:review?.checkedAt||details?.checkedAt,sources:[...new Set([...(review?.sources||[]),...(details?.sources||[])])],name:card.name,code:card.code,variantLabel:card.variantLabel,rarity:card.rarity,searches:marketSearches(card,market,item.language)};
  }));
  for(const entry of guide?.entries||[]){
    if(!productIds.includes(entry.productId)||PRICE_FIELDS.some(field=>positive(entry[field])))continue;
    const card=cards.get(entry.cardId);
    entries.push({cardId:card.id,productId:entry.productId,language:entry.language,status:'no_price',name:card.name,code:card.code,variantLabel:card.variantLabel,rarity:card.rarity,idProduct:entry.idProduct,checkedAt:guide.createdAt?.slice(0,10),sources:[guide.sources?.prices||SOURCES.prices],reason:'Prodotto verificato; il listino ufficiale non contiene Trend, minimo o medie di vendita positivi.'});
  }
  return{products:productIds.length,...(guide?{createdAt:guide.createdAt}:{}),count:entries.length,byStatus:Object.fromEntries(['unlisted','unverified','no_product','no_price'].map(status=>[status,entries.filter(row=>row.status===status).length])),byProduct:Object.fromEntries(productIds.map(id=>[id,entries.filter(row=>row.productId===id).length])),entries};
}
export function candidateProducts(catalog,productsData,productId='OP18'){
  const cards=catalog.cards.filter(card=>card.game==='onepiece'&&card.productVersions.some(product=>product.productId===productId));
  const nameKey=value=>value.replace(/\s*\((?:(?:OP|ST|EB|PRB)\d{2}-\d{3}|P-\d{3})\)\s*$/,'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,''),summary=product=>({idProduct:product.idProduct,idExpansion:product.idExpansion,idMetacard:product.idMetacard,name:product.name,dateAdded:product.dateAdded});
  return [...new Set(cards.map(card=>card.code))].map(code=>{
    const prints=cards.filter(card=>card.code===code),names=new Set(prints.map(card=>nameKey(card.name)));
    return{code,cards:prints.map(card=>({cardId:card.id,name:card.name,rarity:card.rarity,images:views(card)})),products:productsData.products.filter(product=>product.idCategory===1621&&marketCode(product,SET_MARKETS[productId])===code&&(!SET_MARKETS[productId]||Object.values(SET_MARKETS[productId].editions).includes(product.idExpansion)||SET_MARKETS[productId].externalProducts?.[product.idProduct]?.idExpansion===product.idExpansion)).map(summary),nameCandidates:productsData.products.filter(product=>product.idCategory===1621&&names.has(nameKey(product.name))).map(summary)};
  });
}


async function download(url){const response=await fetch(url,{signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('Download ufficiale non riuscito: '+response.status);return response.json();}
async function command(){
  const action=process.argv[2]||'audit',catalog=await loadCatalog(),target=path.join(root,'public/cardmarket-prices.json');
  if(action==='refresh'){
    const index=process.argv.indexOf('--source-dir'),sourceDir=index>=0?process.argv[index+1]:null;
    if(index>=0&&!sourceDir)throw Error('Indica la cartella dei file ufficiali cm-products.json e cm-prices.json');
    const[products,prices]=sourceDir?await Promise.all(['products','prices'].map(async name=>JSON.parse(await readFile(path.join(sourceDir,'cm-'+name+'.json'),'utf8')))):await Promise.all([download(SOURCES.products),download(SOURCES.prices)]);
    const summary={},guide=buildGuide(catalog,products,prices,summary);
    await writeFile(target,JSON.stringify(guide,null,2)+'\n');
    const totals={};
    for(const id of Object.keys(SET_MARKETS))totals[id]={en:{associated:0,withTrend:0},ja:{associated:0,withTrend:0}};
    for(const entry of guide.entries){
      const count=totals[entry.productId][entry.language];
      count.associated++;
      if(positive(entry.trend))count.withTrend++;
    }
    console.log(JSON.stringify({createdAt:guide.createdAt,coverage:summary.coverage,prices:totals},null,2));
  }else if(action==='audit'){
    const guide=JSON.parse(await readFile(target,'utf8'));
    console.log(JSON.stringify(auditGuide(catalog,guide),null,2));
  }else if(action==='candidates'){
    const index=process.argv.indexOf('--source-dir'),sourceDir=index>=0?process.argv[index+1]:null,productId=process.argv[3]&&!process.argv[3].startsWith('--')?process.argv[3]:'OP18';
    const products=sourceDir?JSON.parse(await readFile(path.join(sourceDir,'cm-products.json'),'utf8')):await download(SOURCES.products);
    console.log(JSON.stringify(candidateProducts(catalog,products,productId),null,2));
  }else if(action==='report'){
    const language=process.argv[3]||'ja',guide=JSON.parse(await readFile(target,'utf8'));console.log(JSON.stringify(languageReport(catalog,guide,language,process.argv[4]),null,2));
  }else if(action==='missing'){
    const guide=JSON.parse(await readFile(target,'utf8'));
    console.log(JSON.stringify(missingReport(catalog,process.argv[3]||'families',guide),null,2));
  }else throw Error('Usa refresh [--source-dir cartella], audit, report [ja|en], missing [ST|EB|PRB|prodotto|all] o candidates [set] [--source-dir cartella]');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))command().catch(error=>{console.error(error.message);process.exitCode=1;});
