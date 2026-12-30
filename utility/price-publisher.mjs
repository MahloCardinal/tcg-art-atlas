// Updates only the public price files, reusing every other live Hosting asset.
import {parseUsd,serializeUsd,auditUsd,mergeUsdHistory} from './tcgplayer.mjs';
const encode=(i,data)=>i===3?serializeUsd(data).replace("ATLAS_USD","PK_USD"):i===2?serializeUsd(data):JSON.stringify(data);
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {gzipSync} from 'node:zlib';
import {createHash,randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {loadCatalog} from './catalog.mjs';
import {auditPokemonGuide} from './cardmarket-pokemon.mjs';
import {auditGuide} from './cardmarket.mjs';
import {hostingApi,configureUploads,live,manifest,publish,samePriceBindings,SITE,REPOSITORY,REPOSITORY_ID} from './hosting.mjs';
import {cleanupHostingVersions} from './firebase.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const PRICE_FILES=['/cardmarket-prices.json','/cardmarket-pokemon-prices.json','/onepiece-usd.js','/pokemon-usd.js'];
export async function priceCommit(previous,commit,guides,readOnline){
  const baseline=previous.labels?.github_commit;
  if(previous.labels?.github_repository!==REPOSITORY_ID||!/^[a-f0-9]{40}$/.test(baseline||''))throw Error('Base Hosting non verificata.');
  if(baseline!==commit)for(let i=0;i<PRICE_FILES.length;i++){
    if(!samePriceBindings(encode(i,guides[i]),await readOnline(PRICE_FILES[i])))throw Error('Pubblicare prima gli abbinamenti nuovi: il listino online contiene prodotti diversi.');
  }
  // Documentation-only commits must not stop daily updates. Keep the actual
  // serving application's commit label; require identical online bindings.
  return baseline;
}
export function pricePlan(previous,files,commit,guides,keepOnline=false){
  if(previous.labels?.github_commit!==commit||previous.labels?.github_repository!==REPOSITORY_ID)throw Error('Pubblicare prima il commit del sito: i prezzi devono usare gli abbinamenti online.');
  const updated={...files},payloads=new Map(),contentHashes=new Map(),changed=[];let bytes=0;
  for(let i=0;i<PRICE_FILES.length;i++){
    if((i>=2&&keepOnline===true)||keepOnline?.has?.(i))continue;
    const raw=Buffer.from(encode(i,guides[i])+'\n'),packed=gzipSync(raw,{level:9}),digest=createHash('sha256').update(packed).digest('hex');
    contentHashes.set(PRICE_FILES[i],createHash('sha256').update(raw).digest('hex'));
    if(files[PRICE_FILES[i]]!==digest){updated[PRICE_FILES[i]]=digest;payloads.set(digest,packed);changed.push(PRICE_FILES[i]);bytes+=raw.length;}
  }
  return {plan:{schemaVersion:1,repository:REPOSITORY,repositoryId:REPOSITORY_ID,site:SITE,target:commit,baseline:commit,previousVersion:previous.name,previousConfig:previous.config,config:previous.config,files:updated,changed,removed:[],payloads:[...payloads.keys()],upperBytes:Number(previous.versionBytes)+bytes},payloads,contentHashes};
}

export async function verifyPublishedPrices(contentHashes,version,{
  fetchFile=fetch,
  retryDelays=[1500,3000,6000,12000],
}={}) {
  const verificationId=version.split('/').at(-1)+'-'+randomUUID();
  for (const [file,expected] of contentHashes) {
    let lastError;
    for (const [attempt,wait] of [0,...retryDelays].entries()) {
      if (wait) await delay(wait);
      const url=new URL(file,`https://${SITE}.web.app`);
      // Use a fresh cache key even if an edge still serves the previous release.
      url.searchParams.set('verify',`${verificationId}-${attempt}`);
      try {
        const response=await fetchFile(url,{cache:'no-store',signal:AbortSignal.timeout(25000)});
        if (!response.ok) {
          await response.body?.cancel();
          throw Error(`HTTP ${response.status}`);
        }
        const actual=createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
        if (actual===expected) {
          lastError=undefined;
          break;
        }
        lastError=Error(`SHA-256 ricevuto ${actual.slice(0,12)}, atteso ${expected.slice(0,12)}`);
      } catch (error) {
        lastError=error;
      }
    }
    if (lastError) throw Error(`Verifica del listino ${file} sulla release ${version} fallita dopo ${retryDelays.length+1} tentativi: ${lastError.message}`,{cause:lastError});
  }
}
async function main(){
  const guides=await Promise.all(PRICE_FILES.map(file=>readFile(path.join(root,'public',file.slice(1)),'utf8').then(file.endsWith('.js')?parseUsd:JSON.parse)));
  const catalog=await loadCatalog();auditPokemonGuide(catalog,guides[1]);
  auditGuide(catalog,guides[0]);auditUsd(guides[2]);
  const bindings=JSON.parse(await readFile(path.join(root,'utility/pokemon-usd-bindings.json'),'utf8'));
  auditUsd(guides[3],bindings);
  for(const [key,[,,finish]] of Object.entries(bindings))if(guides[3].quotes[key][2]!==finish)throw Error('Finitura non valida '+key);
  if(!process.argv.includes('--apply')){console.log(JSON.stringify({files:PRICE_FILES,entries:guides.map(g=>g.entries?.length??Object.keys(g.quotes).length),databasePermissionsRequired:false}));return;}
  const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),api=await hostingApi(),previous=await live(api,{statistics:true}),files=await manifest(api,previous);
  const baseline=await priceCommit(previous,commit,guides,async file=>{const response=await fetch('https://'+SITE+'.web.app'+file,{cache:'no-store',signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('Listino online non disponibile: '+response.status);return response.text();});
  const keepOnline=new Set();
  if(process.env.KEEP_USD==='true')keepOnline.add(2);
  if(process.env.KEEP_PK_USD==='true')keepOnline.add(3);
  for(const [i,guide] of guides.entries()){
    if(keepOnline.has(i))continue;
    const response=await fetch('https://'+SITE+'.web.app'+PRICE_FILES[i],{cache:'no-store'});
    if(!response.ok)throw Error('Storico prezzi non disponibile: '+response.status);
    if(i>=2){
      const old=parseUsd(await response.text());
      if(old.date>guide.date)keepOnline.add(i);else mergeUsdHistory(guide,old);
      continue;
    }
    const previousGuide=await response.json();
    if(Date.parse(previousGuide.createdAt)>Date.parse(guide.createdAt)){
      console.warn('::warning::Listino Cardmarket meno recente, mantengo online '+PRICE_FILES[i]);
      keepOnline.add(i);
      continue;
    }
    const history=previousGuide.history || (guide.createdAt.slice(0,10)<='2027-01-10' ? JSON.parse(await readFile(path.join(root,'public/data/history_'+guide.game+'.json'),'utf8')) : {});
    for(const snapshot of [previousGuide,guide]){
      const date=snapshot.createdAt.slice(0,10), rows={};
      for(const row of snapshot.entries)if(row.trend>0||row.low>0)rows[row.idProduct]=[row.trend||null,row.low||null];
      history[date]=rows;
    }
    const cutoff=Date.parse(guide.createdAt.slice(0,10))-32*86400000;
    guide.history=Object.fromEntries(Object.entries(history).filter(([date])=>Date.parse(date)>=cutoff));
  }
  const {plan,payloads,contentHashes}=pricePlan(previous,files,baseline,guides,keepOnline);
  await configureUploads(api);
  const result=await publish(api,plan,{
    readPayload:digest=>payloads.get(digest),
    verifyOnline:(_plan,version)=>verifyPublishedPrices(contentHashes,version),
    cleanup:()=>cleanupHostingVersions(api.client),
  });
  if (result.skipped) await verifyPublishedPrices(contentHashes,previous.name);
  console.log(JSON.stringify(result));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1;});
