import {tmpdir} from 'node:os';
import {join} from 'node:path';
import fs from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
const run=promisify(execFile),prefix='globalThis.ATLAS_USD=';
export const serializeUsd=data=>prefix+JSON.stringify(data)+';';
export function parseUsd(raw){
 const s=String(raw).trim().replace(/^globalThis\.PK_USD=/,prefix);
 if(!s.startsWith(prefix)||!s.endsWith(';'))throw Error('Formato USD non valido');
 return JSON.parse(s.slice(prefix.length,-1));
}
const bindings=()=>JSON.parse(fs.readFileSync(new URL('./optcg/tcg-bindings.json',import.meta.url)));
export function auditUsd({date,quotes},map=bindings()){
 if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||Object.keys(quotes).length!==Object.keys(map).length)throw Error('Listino USD incompleto');
 let count=0;
 for(const [key,[id]] of Object.entries(map)){
  const [product,price]=quotes[key]||[];
  if(product!==id||!Number.isSafeInteger(id)||price!==null&&!(Number.isFinite(price)&&price>0))throw Error('Prezzo o prodotto USD non valido '+key);
  if(price)count++;
 }
 if(count<Object.keys(map).length*.85)throw Error('Copertura USD insufficiente');
 return count;
}
export function ecbRates(xml){
 const rates={};
 for(const [,day,body] of xml.matchAll(/<Cube\s+time=["'](\d{4}-\d\d-\d\d)["']>([\s\S]*?)<\/Cube>/g)){
  const value=Number(body.match(/currency=["']USD["']\s+rate=["']([\d.]+)["']/)?.[1]);
  if(Number.isFinite(value)&&value>0)rates[day]=value;
 }
 if(!Object.keys(rates).length)throw Error('Cambio BCE assente');
 return rates;
}
export function mergeUsdHistory(data,old){
 const history={...old.history,...data.history};
 for(const snapshot of [old,data]){
  const values={};
  for(const [id,price] of Object.values(snapshot.quotes))if(price>0)values[id]=price;
  history[snapshot.date]=values;
 }
 data.history=Object.fromEntries(Object.entries(history).filter(([date])=>date<=data.date&&Date.parse(date)>=Date.parse(data.date)-32*86400000));
 data.fx={...old.fx,...data.fx};
 data.fx=Object.fromEntries(Object.entries(data.fx).filter(([day,rate])=>Date.parse(day)>=Date.parse(data.date)-90*86400000&&Number.isFinite(rate)&&rate>0));
 return data;
}
export async function refresh(cached){
 const file='public/onepiece-usd.js',map=bindings(),previous=parseUsd(fs.readFileSync(file));
 const get=async(url,name)=>cached?fs.readFileSync('temp/opwork/'+name,'utf8'):download(url);
 const stamp=async()=>(await get('last-updated.txt','date.txt')).trim().slice(0,10);
 const date=await stamp();
 if(date<previous.date||!cached&&(Date.now()-Date.parse(date)>3*86400000||Date.parse(date)>Date.now()))throw Error('Data TCGCSV non valida '+date);
 const groups=[...new Set(Object.values(map).map(v=>v[1]))],prices=new Map();
 await Promise.all(Array.from({length:4},async()=>{
  while(groups.length){
   const g=groups.pop(),rows=JSON.parse(await get('tcgplayer/68/'+g+'/prices',g+'prices.json')).results;
   if(!rows?.length)throw Error('Gruppo vuoto '+g);
   for(const {productId,marketPrice,subTypeName} of rows){
    const key=g+'-'+productId;
    prices.set(key+'-'+subTypeName,marketPrice>0?marketPrice:null);
    if(!prices.has(key)||subTypeName==='Normal')prices.set(key,marketPrice>0?marketPrice:null);
   }
  }
 }));
 if(date!==await stamp())throw Error('Cambio giornata TCGCSV durante il download');
 const quotes={};
 for(const [key,[id,g,,,finish]] of Object.entries(map)){
  const lookup=g+'-'+id+(finish?'-'+finish:'');
  quotes[key]=[id,prices.get(lookup)??null];
 }
 let fx={};
 try{fx=ecbRates(await get('ecb','ecb.xml'))}
 catch(error){console.warn('::warning::Cambio BCE non disponibile. Mantengo i tassi precedenti.',error.message)}
 const data=mergeUsdHistory({date,quotes,fx},previous),count=auditUsd(data,map);
 if(count<Object.values(previous.quotes).filter(v=>v[1]).length*.95)throw Error('Calo anomalo delle quotazioni USD');
 fs.writeFileSync(file+'.new',serializeUsd(data)+'\n');
 fs.renameSync(file+'.new',file);
 console.log({date,products:Object.keys(map).length,count});
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await refresh(process.argv.includes('--cached'));

export async function download(url){
  const dir=fs.mkdtempSync(join(tmpdir(),'atlas-')),target=join(dir,'data');
  try{await run(process.platform==='win32'?'curl.exe':'curl',['-fsSL','--user-agent','TCG-Art-Atlas/0.1.0','-o',target,'--retry','3','--max-time','40',url==='ecb'?'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml':'https://tcgcsv.com/'+url]);return fs.readFileSync(target,'utf8')}finally{fs.rmSync(target,{force:true});fs.rmdirSync(dir)}
 }
