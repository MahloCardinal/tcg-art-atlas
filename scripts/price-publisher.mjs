// Updates only the two public price files, reusing every other live Hosting asset.
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {loadCatalog} from './catalog.mjs';
import {auditPokemonGuide} from './cardmarket-pokemon.mjs';
import {curatedBindings} from './cardmarket.mjs';
import {hostingApi,configureUploads,live,manifest,publish,samePriceBindings,SITE,REPOSITORY,REPOSITORY_ID} from './hosting.mjs';
import {cleanupHostingVersions} from './firebase.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const PRICE_FILES=['/cardmarket-prices.json','/cardmarket-pokemon-prices.json'];
export async function priceCommit(previous,commit,guides,readOnline){
  const baseline=previous.labels?.github_commit;
  if(previous.labels?.github_repository!==REPOSITORY_ID||!/^[a-f0-9]{40}$/.test(baseline||''))throw Error('Base Hosting non verificata.');
  if(baseline!==commit)for(let i=0;i<PRICE_FILES.length;i++){
    if(!samePriceBindings(JSON.stringify(guides[i]),await readOnline(PRICE_FILES[i])))throw Error('Pubblicare prima gli abbinamenti nuovi: il listino online contiene prodotti diversi.');
  }
  // Documentation-only commits must not stop daily updates. Keep the actual
  // serving application's commit label; require identical online bindings.
  return baseline;
}
export function pricePlan(previous,files,commit,guides){
  if(previous.labels?.github_commit!==commit||previous.labels?.github_repository!==REPOSITORY_ID)throw Error('Pubblicare prima il commit del sito: i prezzi devono usare gli abbinamenti online.');
  const updated={...files},payloads=new Map(),changed=[];let bytes=0;
  for(let i=0;i<PRICE_FILES.length;i++){
    const raw=Buffer.from(JSON.stringify(guides[i])+'\n'),packed=gzipSync(raw,{level:9}),digest=createHash('sha256').update(packed).digest('hex');
    if(files[PRICE_FILES[i]]!==digest){updated[PRICE_FILES[i]]=digest;payloads.set(digest,packed);changed.push(PRICE_FILES[i]);bytes+=raw.length;}
  }
  return {plan:{schemaVersion:1,repository:REPOSITORY,repositoryId:REPOSITORY_ID,site:SITE,target:commit,baseline:commit,previousVersion:previous.name,previousConfig:previous.config,config:previous.config,files:updated,changed,removed:[],payloads:[...payloads.keys()],upperBytes:Number(previous.versionBytes)+bytes},payloads};
}
async function main(){
  const guides=await Promise.all(PRICE_FILES.map(file=>readFile(path.join(root,'public',file.slice(1)),'utf8').then(JSON.parse)));
  const catalog=await loadCatalog();auditPokemonGuide(catalog,guides[1]);
  const expected=curatedBindings(),keys=new Map(guides[0].entries.map(e=>[e.cardId+':'+e.productId+':'+e.language,e.idProduct]));
  if(keys.size!==expected.length||expected.some(e=>keys.get(e.cardId+':'+e.productId+':'+e.language)!==e.idProduct))throw Error('Listino One Piece diverso dagli abbinamenti');
  if(!process.argv.includes('--apply')){console.log(JSON.stringify({files:PRICE_FILES,entries:guides.map(g=>g.entries.length),databasePermissionsRequired:false}));return;}
  const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),api=await hostingApi(),previous=await live(api,{statistics:true}),files=await manifest(api,previous);
  const baseline=await priceCommit(previous,commit,guides,async file=>{const response=await fetch('https://'+SITE+'.web.app'+file,{cache:'no-store',signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('Listino online non disponibile: '+response.status);return response.text();});
  for(const [i,guide] of guides.entries()){
    const response=await fetch('https://'+SITE+'.web.app'+PRICE_FILES[i],{cache:'no-store'});
    if(!response.ok)throw Error('Storico prezzi non disponibile: '+response.status);
    const previousGuide=await response.json();
    const history=previousGuide.history || (guide.createdAt.slice(0,10)<='2027-01-10' ? JSON.parse(await readFile(path.join(root,'public/data/history_'+guide.game+'.json'),'utf8')) : {});
    for(const snapshot of [previousGuide,guide]){
      const date=snapshot.createdAt.slice(0,10), rows={};
      for(const row of snapshot.entries)if(row.trend>0||row.low>0)rows[row.idProduct]=[row.trend||null,row.low||null];
      history[date]=rows;
    }
    const cutoff=Date.parse(guide.createdAt.slice(0,10))-32*86400000;
    guide.history=Object.fromEntries(Object.entries(history).filter(([date])=>Date.parse(date)>=cutoff));
  }
  const {plan,payloads}=pricePlan(previous,files,baseline,guides);
  await configureUploads(api);
  const result=await publish(api,plan,{readPayload:digest=>payloads.get(digest),verifyOnline:async()=>{
    for(let i=0;i<PRICE_FILES.length;i++){const response=await fetch('https://'+SITE+'.web.app'+PRICE_FILES[i],{cache:'no-store'});if(!response.ok||JSON.stringify(await response.json())!==JSON.stringify(guides[i]))throw Error('Listino pubblicato diverso: '+PRICE_FILES[i]);}
  },cleanup:()=>cleanupHostingVersions(api.client)});
  console.log(JSON.stringify(result));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1;});
