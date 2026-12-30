import {parseUsd} from './tcgplayer.mjs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify,isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import {gzip} from 'node:zlib';
import assert from 'node:assert/strict';
import {firebaseClient,cleanupHostingVersions} from './firebase.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const execute=promisify(execFile),compress=promisify(gzip);
export const SITE='tcg-art-atlas',REPOSITORY='MahloCardinal/tcg-art-atlas',REPOSITORY_ID='1470312290';
export const HOSTING_STORAGE_LIMIT=9_500_000_000;
const base='/projects/'+SITE+'/sites/'+SITE;
const planFile=path.join(root,'.firebase/incremental-plan.json');
const reserved=new Set(['/__/firebase/init.js','/__/firebase/init.json']);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export const blobHash=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const textFile=name=>/\.(?:html|js|json|css|svg|txt|xml|webmanifest)$/.test(name);
export const matchesBlob=(bytes,oid,name)=>blobHash(bytes)===oid||(textFile(name)&&blobHash(Buffer.from(bytes.toString('utf8').replace(/\r\n/g,'\n')))===oid);
export const managedPriceFile=name=>['/cardmarket-prices.json','/cardmarket-pokemon-prices.json','/onepiece-usd.js','/pokemon-usd.js'].includes(name);
// Git owns the associations. Daily releases can have newer quotes than the Git snapshot.
export function reconcilePrices(name,local,online){
  const usd=name.endsWith('-usd.js'),parse=usd?parseUsd:JSON.parse;
  const next=parse(local),live=parse(online);
  const date=g=>Date.parse(usd?g.date:g.createdAt);
  assert.ok(Number.isFinite(date(next))&&Number.isFinite(date(live)),'Data listino non valida: '+name);
  if(usd){
    if(date(live)>date(next)){
      const byProduct=new Map(Object.values(live.quotes).map(([id,value,finish])=>[JSON.stringify([id,finish]),value]));
      for(const row of Object.values(next.quotes))row[1]=byProduct.get(JSON.stringify([row[0],row[2]]))??null;
      next.date=live.date;
    }
    next.fx={...next.fx,...live.fx};
  }else{
    assert.equal(next.game,live.game);
    if(date(live)>date(next)){
      const byProduct=new Map(live.entries.map(row=>[row.idProduct,row]));
      for(const row of next.entries){
        const quote=byProduct.get(row.idProduct);
        for(const field of ['trend','low','avg','avg1','avg7','avg30'])row[field]=quote?.[field]??null;
      }
      next.createdAt=live.createdAt;
    }
  }
  if(live.history)next.history={...next.history,...live.history};
  const prefix=usd?String(local).split('=',1)[0]+'=':'';
  return Buffer.from(prefix+JSON.stringify(next)+(usd?';':'')+'\n');
}
export function samePriceBindings(local,online){
  try{
    if(/^globalThis\.(ATLAS|PK)_USD=/.test(String(local))){
      const ids=s=>Object.fromEntries(Object.entries(parseUsd(s).quotes).map(([key,[id,,finish]])=>[key,[id,finish]]));
      return isDeepStrictEqual(ids(local),ids(online));
    }
    const first=JSON.parse(local),second=JSON.parse(online);
    const identity=guide=>({schemaVersion:guide.schemaVersion,game:guide.game,currency:guide.currency,scope:guide.scope,entries:guide.entries.map(({cardId,productId,language,idProduct,idExpansion,sourceName})=>({cardId,productId,language,idProduct,idExpansion,sourceName})).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))});
    return isDeepStrictEqual(identity(first),identity(second));
  }catch{return false;}
}
const sha=value=>{assert.match(value||'',/^[a-f0-9]{40}$/,'Commit Git non valido');return value;};
async function git(args,options={}){
  return(await execute('git',args,{cwd:root,maxBuffer:160*1024*1024,encoding:'buffer',...options})).stdout;
}
async function commit(ref='HEAD'){return sha((await git(['rev-parse','--verify',ref+'^{commit}'])).toString().trim());}
async function ensureCommit(ref){
  sha(ref);
  try{await git(['cat-file','-e',ref+'^{commit}']);}
  catch{await git(['fetch','--no-tags','--depth=1','--filter=blob:none','origin',ref]);}
}
export function publishedPath(name){
  if(!name.startsWith('public/'))return null;
  const relative=name.slice(7),parts=relative.split('/');
  assert.ok(relative&&!parts.some(part=>!part||part==='..'||part.includes('\\')||/[\x00-\x1f]/.test(part)),'Percorso pubblico non valido');
  if(parts[0]==='__'||parts.some(part=>part.startsWith('.')||part==='node_modules'))return null;
  return'/'+relative;
}
export function parseTree(buffer){
  const tree={};
  for(const record of buffer.toString('utf8').split('\0').filter(Boolean)){
    const match=record.match(/^(\d+) (\w+) ([a-f0-9]{40})\t([\s\S]+)$/);assert.ok(match,'Albero Git non valido');
    const target=publishedPath(match[4]);if(!target)continue;
    assert.ok(['100644','100755'].includes(match[1])&&match[2]==='blob','Link simbolici e sottomoduli non sono pubblicabili');
    assert.ok(!Object.hasOwn(tree,target),'Percorso duplicato');tree[target]=match[3];
  }
  assert.ok(tree['/index.html']&&tree['/catalog.js'],'Il sito deve contenere index.html e catalog.js');
  return tree;
}
async function treeAt(ref){return parseTree(await git(['ls-tree','-r','-z',sha(ref),'--','public/']));}
export function servingConfig(config){
  const hosting=config.hosting;assert.equal(hosting.site,SITE);assert.equal(hosting.public,'public');
  const allowed=['site','public','predeploy','headers','ignore','cleanUrls','trailingSlash'];
  for(const key of Object.keys(hosting))assert.ok(allowed.includes(key),'Configurazione Hosting da supportare prima del deploy: '+key);
  assert.ok(!hosting.ignore?.length,'Usare il filtro pubblico di hosting.mjs; ignore personalizzati richiedono un aggiornamento esplicito');
  const result={headers:(hosting.headers||[]).map(entry=>({glob:entry.source,headers:Object.fromEntries(entry.headers.map(header=>[header.key,header.value]))}))};
  if(hosting.cleanUrls!==undefined)result.cleanUrls=hosting.cleanUrls;
  if(hosting.trailingSlash!==undefined)result.trailingSlashBehavior=hosting.trailingSlash?'ADD':'REMOVE';
  return result;
}
export function makePlan(previousTree,currentTree,previousFiles){
  assert.deepEqual(Object.keys(previousFiles).filter(name=>!reserved.has(name)).sort(),Object.keys(previousTree).sort(),'Il contenuto Firebase non coincide con il commit di base: eseguire hosting:inizializza');
  const files=Object.fromEntries(Object.entries(previousFiles).filter(([name])=>reserved.has(name))),changed=[],removed=[];
  for(const[name,oid]of Object.entries(currentTree)){
    if(previousTree[name]===oid){assert.match(previousFiles[name],/^[a-f0-9]{64}$/);files[name]=previousFiles[name];}
    else changed.push(name);
  }
  for(const name of Object.keys(previousTree))if(!Object.hasOwn(currentTree,name))removed.push(name);
  return{files,changed,removed};
}
export function compatibleImageMigration(baseline,migrating,target){
  return Object.keys(baseline).filter(name=>/^\/(cards|logos)\/.+\.webp$/.test(name)&&migrating[name]&&migrating[name]!==baseline[name])
    .every(name=>!Object.hasOwn(target,name)||target[name]===migrating[name]);
}
export async function hostingApi(){
  const token=process.env.GOOGLE_OAUTH_ACCESS_TOKEN;
  if(!token){
    const client=await firebaseClient('https://firebasehosting.googleapis.com','v1beta1');
    return{request:async(method,route,body,query={})=>{
      const options={queryParams:Object.fromEntries(Object.entries(query).filter(([,value])=>value!==undefined&&value!==''))};
      const result=method==='GET'?await client.get(route,options):method==='DELETE'?await client.delete(route,options):await client[method.toLowerCase()](route,body,options);
      return result.body;
    },client};
  }
  async function request(method,route,body,query={}){
    const url=new URL('https://firebasehosting.googleapis.com/v1beta1'+route);
    for(const[key,value]of Object.entries(query))if(value!==undefined&&value!=='')url.searchParams.set(key,value);
    for(let attempt=0;;attempt++){
      const response=await fetch(url,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(60000)});
      if(response.ok)return response.status===204?{}:response.json();
      if([429,500,502,503,504].includes(response.status)&&attempt<4){await new Promise(resolve=>setTimeout(resolve,1000*2**attempt));continue;}
      const error=await response.json().catch(()=>({}));throw new Error(`Firebase HTTP ${response.status}: ${error.error?.message||response.statusText}`);
    }
  }
  const client={get:async(route,options={})=>({body:await request('GET',route,undefined,options.queryParams)}),patch:async(route,body,options={})=>({body:await request('PATCH',route,body,options.queryParams)}),delete:async route=>({body:await request('DELETE',route)})};
  return{request,client};
}
export async function live(api,{statistics=false}={}){
  let version=(await api.request('GET',base+'/channels/live')).release.version;
  if(statistics)for(let attempt=0;;attempt++){
    if(version.fileCount!=null&&version.versionBytes!=null)return version;
    version={...version,...await api.request('GET','/'+version.name)};
    if(version.fileCount!=null&&version.versionBytes!=null)return version;
    if(attempt>=59)throw Error('Statistiche della release Firebase non ancora disponibili; riprovare il workflow.');
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  return version;
}
export async function manifest(api,version){
  const files={};let pageToken;
  do{
    const page=await api.request('GET','/'+version.name+'/files',undefined,{status:'ACTIVE',pageSize:1000,pageToken});
    for(const file of page.files||[]){assert.match(file.hash,/^[a-f0-9]{64}$/);assert.ok(!Object.hasOwn(files,file.path),'File duplicato nel manifesto');files[file.path]=file.hash;}
    pageToken=page.nextPageToken;
  }while(pageToken);
  // Channel summaries can omit fresh statistics. Pagination is authoritative;
  // callers additionally compare every path/hash with the expected inventory.
  if(version.fileCount!=null)assert.equal(Object.keys(files).length,Number(version.fileCount),'Manifesto Firebase incompleto');return files;
}
async function mapLimit(values,limit,callback){
  let index=0;
  await Promise.all(Array.from({length:Math.min(limit,values.length)},async()=>{while(index<values.length){const i=index++;await callback(values[i],i);}}));
}
export function gzipMatches(bytes,expected){
  for(const os of[0,3,10,255]){const candidate=Buffer.from(bytes);candidate[9]=os;if(hash(candidate)===expected)return true;}
  return false;
}
async function blob(oid){const bytes=await git(['cat-file','blob',sha(oid)]);assert.equal(blobHash(bytes),oid,'Contenuto Git non corrispondente');return bytes;}
async function changedBlob(oid,name,target){
  if(!process.env.GITHUB_ACTIONS||!name.startsWith('/cards/'))return blob(oid);
  // Avoid one Git fetch per missing scan and a second multi-GB object database
  // on the runner. Public immutable bytes are still checked against the Git OID.
  const url=`https://raw.githubusercontent.com/${REPOSITORY}/${sha(target)}/public${name.split('/').map(encodeURIComponent).join('/')}`;
  for(let attempt=0;;attempt++){
    const response=await fetch(url,{signal:AbortSignal.timeout(60000)});
    if(response.ok){const bytes=Buffer.from(await response.arrayBuffer());assert.equal(blobHash(bytes),oid,'Immagine diversa dall’oggetto Git: '+name);return bytes;}
    if([429,500,502,503,504].includes(response.status)&&attempt<4){await new Promise(resolve=>setTimeout(resolve,1000*2**attempt));continue;}
    throw Error('Download della scansione Git fallito: '+name+' HTTP '+response.status);
  }
}
export async function prepare(api,{target,readBlob=changedBlob,savePayload=async()=>{},materialize=async()=>{}}){
  const previous=await live(api,{statistics:true}),baseline=previous.labels?.github_commit;
  assert.equal(previous.labels?.github_repository,REPOSITORY_ID,'Base incrementale assente: eseguire npm run hosting:inizializza');
  await ensureCommit(baseline);
  const previousTree=await treeAt(baseline),currentTree=await treeAt(target),previousFiles=await manifest(api,previous);
  let migrationSource;
  if(previous.labels?.asset_migration_target&&previous.labels.asset_migration_target!==target){
    migrationSource=previous.labels.asset_migration_target;await ensureCommit(migrationSource);
    assert.ok(compatibleImageMigration(previousTree,await treeAt(migrationSource),currentTree),'Migrazione interrotta: il nuovo commit modifica o ripristina scansioni del target precedente. Completare prima '+migrationSource);
  }
  const plan=makePlan(previousTree,currentTree,previousFiles),payloads={},payloadPaths={};let changedBytes=0,prepared=0;
  const scans = plan.changed.filter(name => name.startsWith('/cards/'));
  const bulk = process.env.GITHUB_ACTIONS && readBlob === changedBlob && scans.length > 1000;
  if (bulk) {
    // Stream the immutable archive to tar. Keep only the changed card files on disk.
    const prefix = 'tcg-art-atlas-' + sha(target);
    await mkdir(path.dirname(planFile), {recursive:true});
    const names = scans.map(name => prefix + '/public' + name);
    await writeFile(path.join(root, '.firebase/archive-files'), names.join('\0') + '\0');
    const url = 'https://codeload.github.com/' + REPOSITORY + '/tar.gz/' + target;
    await execute('bash', ['-o', 'pipefail', '-c',
      'curl --fail --silent --show-error --location "$1" | tar -xz --strip-components=1 --null -T .firebase/archive-files',
      'archive', url], {cwd:root});
  }
  await mapLimit(plan.changed,32,async name=>{
    const extracted = bulk && name.startsWith('/cards/');
    let bytes = extracted ? await readFile(path.join(root,'public',name.slice(1))) : await readBlob(currentTree[name],name,target);
    if(managedPriceFile(name)&&previousFiles[name]){
      const response=await fetch('https://'+SITE+'.web.app'+name+'?baseline='+previous.name.split('/').at(-1),{cache:'no-store',signal:AbortSignal.timeout(60000)});
      assert.ok(response.ok,'Listino online non disponibile: '+name+' HTTP '+response.status);
      bytes=reconcilePrices(name,bytes,await response.text());
      (plan.priceHashes??={})[name]=hash(bytes);
    }
    if (extracted) assert.equal(blobHash(bytes),currentTree[name],'Scansione diversa dal commit: '+name);
    changedBytes+=bytes.length;
    if(name.endsWith('.webp')){assert.equal(bytes.toString('ascii',0,4),'RIFF',name);assert.equal(bytes.toString('ascii',8,12),'WEBP',name);assert.equal(bytes.readUInt32LE(4)+8,bytes.length,name);}
    const compressed=await compress(bytes,{level:9}),digest=hash(compressed);plan.files[name]=digest;
    await savePayload(digest,compressed,name);payloads[digest]=compressed.length;
    if(name.startsWith('/cards/')){if(!extracted)await materialize(name,bytes);payloadPaths[digest]=name;}
    if(++prepared%1000===0)console.log(JSON.stringify({prepared,total:plan.changed.length}));
  });
  const configuration=JSON.parse((await blob((await git(['rev-parse',target+':firebase.json'])).toString().trim())).toString('utf8'));
  const config=servingConfig(configuration);
  const upperBytes=Number(previous.versionBytes)+changedBytes;
  return{schemaVersion:1,repository:REPOSITORY,repositoryId:REPOSITORY_ID,site:SITE,target,baseline,previousVersion:previous.name,previousConfig:previous.config,config,...plan,payloads:Object.keys(payloads),payloadSizes:payloads,payloadPaths,...(migrationSource?{migrationSource}:{}),stagedMigration:upperBytes>HOSTING_STORAGE_LIMIT,upperBytes};
}
export function validatePlan(plan){
  assert.equal(plan.schemaVersion,1);assert.equal(plan.repository,REPOSITORY);assert.equal(plan.repositoryId,REPOSITORY_ID);assert.equal(plan.site,SITE);sha(plan.target);sha(plan.baseline);
  assert.match(plan.previousVersion,new RegExp('^projects/'+SITE+'/sites/'+SITE+'/versions/[a-zA-Z0-9-]+$'));
  for(const[name,digest]of Object.entries(plan.files)){if(!reserved.has(name))assert.equal(publishedPath('public'+name),name);assert.match(digest,/^[a-f0-9]{64}$/);}
  assert.ok(plan.files['/index.html']&&plan.files['/catalog.js']);
  assert.ok(Number.isFinite(plan.upperBytes)&&plan.upperBytes>0,'Dimensioni del piano non valide');
  if(plan.migrationSource)sha(plan.migrationSource);
  if(plan.stagedMigration)assert.ok(plan.payloads.every(digest=>Number.isInteger(plan.payloadSizes?.[digest])&&plan.payloadSizes[digest]>0),'Migrazione senza dimensioni dei payload');
}
export async function publish(api,plan,{readPayload,verifyHead=async()=>{},verifyOnline=async()=>{},cleanup=async()=>{}}={}){
  validatePlan(plan);await verifyHead();
  const expected=plan.previousVersion;
  assert.equal((await live(api)).name,expected,'La release online è cambiata: rigenerare il piano');
  if(!plan.changed.length&&!plan.removed.length&&isDeepStrictEqual(plan.config,plan.previousConfig))return{skipped:true,reason:'Nessuna modifica ai file pubblici o alla configurazione Hosting'};
  if(plan.assetMigrationTarget)sha(plan.assetMigrationTarget);
  const created=await api.request('POST',base+'/versions',{status:'CREATED',config:plan.config,labels:{github_commit:plan.target,github_repository:REPOSITORY_ID,'deployment-tool':'github-incremental',...(plan.assetMigrationTarget?{asset_migration_target:plan.assetMigrationTarget}:{})}});
  assert.ok(created.name.startsWith(base.slice(1)+'/versions/'),'Versione creata su un sito inatteso');
  try{
  const entries=Object.entries(plan.files),required=new Set();
  for(let offset=0;offset<entries.length;offset+=1000){
    const result=await api.request('POST','/'+created.name+':populateFiles',{files:Object.fromEntries(entries.slice(offset,offset+1000))});
    for(const digest of result.uploadRequiredHashes||[]){
      assert.match(digest,/^[a-f0-9]{64}$/);
      assert.ok(plan.payloads.includes(digest),'Firebase richiede un file invariato non disponibile: ripristinare la base prima di pubblicare');required.add(digest);
    }
    if(result.uploadUrl){const url=new URL(result.uploadUrl);assert.equal(url.protocol,'https:');assert.equal(url.hostname,'upload-firebasehosting.googleapis.com');plan.uploadUrl=result.uploadUrl;}
  }
  assert.ok(!required.size||plan.uploadUrl,'URL caricamento assente');
  let uploaded=0;
  await mapLimit([...required],50,async digest=>{
    const bytes=await readPayload(digest);assert.equal(hash(bytes),digest,'Payload alterato');
    await api.upload(plan.uploadUrl+'/'+digest,bytes);
    if(++uploaded%500===0)console.log(JSON.stringify({uploaded,total:required.size}));
  });
  await api.request('PATCH','/'+created.name,{status:'FINALIZED'},{updateMask:'status'});
  assert.equal((await live(api)).name,expected,'Un altro deploy è intervenuto: nuova versione non pubblicata');
  await verifyHead();
  await api.request('POST',base+'/channels/live/releases',{message:'GitHub '+plan.target+' — incrementale'},{versionName:created.name});
  await verifyOnline(plan,created.name);
  await cleanup();
  return{version:created.name,uploaded:required.size,reused:Object.keys(plan.files).length-plan.changed.length,changed:plan.changed.length,removed:plan.removed.length};
  }catch(error){
    // A failed staging version is disposable; a serving version is always protected.
    if((await live(api)).name!==created.name)await api.request('DELETE','/'+created.name).catch(()=>{});
    throw error;
  }
}
export function imageMigrationBatch(plan,files,budget){
  const changed=[];let bytes=0;
  for(const name of plan.changed){
    if(!/^\/(cards|logos)\/.+\.webp$/.test(name)||!files[name]||files[name]===plan.files[name])continue;
    const size=plan.payloadSizes?.[plan.files[name]];
    assert.ok(Number.isInteger(size)&&size>0,'Dimensioni payload mancanti: '+name);
    if(size>budget)continue;
    if(bytes+size>budget)break;
    changed.push(name);bytes+=size;
  }
  return{changed,bytes};
}
// Recompressions keep the old application and file inventory usable. Publish
// existing scans in bounded batches, clean old releases, then switch the code.
// If interrupted, the old commit plus asset_migration_target records the state;
// the next plan reuses verified live hashes and resumes without extra uploads.
export async function publishSafely(api,plan,options={},limits={}){
  const storageLimit=limits.storageLimit??HOSTING_STORAGE_LIMIT,maxBatch=limits.maxBatch??450_000_000,reserve=limits.reserve??100_000_000;
  if(plan.upperBytes<=storageLimit)return publish(api,plan,options);
  validatePlan(plan);await options.verifyHead?.();
  assert.ok(plan.payloads.every(digest=>Number.isInteger(plan.payloadSizes?.[digest])&&plan.payloadSizes[digest]>0),'Rigenerare il piano con le dimensioni dei payload prima della migrazione');
  let current=await live(api,{statistics:true});assert.equal(current.name,plan.previousVersion,'La release online è cambiata: rigenerare il piano');
  assert.equal(current.labels?.github_commit,plan.baseline,'Base della migrazione diversa dal commit verificato');
  if(current.labels?.asset_migration_target)assert.ok([plan.target,plan.migrationSource].includes(current.labels.asset_migration_target),'Riprendere prima il commit della migrazione interrotta');
  let files=await manifest(api,current),releases=0,uploaded=0;
  for(;;){
    const remaining=plan.changed.filter(name=>files[name]!==plan.files[name]);
    const remainingBytes=remaining.reduce((total,name)=>total+(plan.payloadSizes?.[plan.files[name]]||0),0);
    const upperBytes=Number(current.versionBytes)+remainingBytes;
    if(upperBytes<=storageLimit){
      const final={...plan,previousVersion:current.name,previousConfig:current.config,changed:remaining,upperBytes};
      const result=await publish(api,final,options);return{...result,uploaded:uploaded+(result.uploaded||0),intermediateReleases:releases};
    }
    const budget=Math.min(maxBatch,storageLimit-Number(current.versionBytes)-reserve),batch=imageMigrationBatch(plan,files,budget);
    assert.ok(batch.changed.length,'Spazio gratuito insufficiente per una sostituzione a lotti. Nessun file attivo è stato eliminato.');
    const updated={...files};for(const name of batch.changed)updated[name]=plan.files[name];
    const stage={...plan,target:plan.baseline,assetMigrationTarget:plan.target,previousVersion:current.name,previousConfig:current.config,config:current.config,files:updated,changed:batch.changed,removed:[],upperBytes:Number(current.versionBytes)+batch.bytes};
    const result=await publish(api,stage,{...options,verifyOnline:async()=>{
      const online=await live(api);assert.deepEqual(await manifest(api,online),updated,'Inventario della migrazione diverso dai payload verificati');
    }});
    uploaded+=result.uploaded||0;releases++;current=await live(api,{statistics:true});assert.equal(current.name,result.version,'Un altro deploy è intervenuto durante la migrazione');files=await manifest(api,current);
    console.log(JSON.stringify({imageMigration:releases,images:batch.changed.length,versionBytes:current.versionBytes}));
  }
}
export async function configureUploads(api){
  api.upload=async(url,bytes)=>{
    // The URL is provided by Hosting and validated above; OAuth stays on Google's upload endpoint.
    const token=process.env.GOOGLE_OAUTH_ACCESS_TOKEN;
    if(!token){
      // Local Firebase CLI uses its own authenticated upload implementation.
      const {createRequire}=await import('node:module');const require=createRequire(import.meta.url);
      const globalRoot=(await execute(process.platform==='win32'?'npm.cmd':'npm',['root','--global'],{shell:process.platform==='win32'})).stdout.trim();
      const {Client}=require(path.join(process.env.TCG_FIREBASE_TOOLS_MODULE||path.join(globalRoot,'firebase-tools'),'lib/apiv2.js'));
      const uploadClient=new Client({urlPrefix:'https://upload-firebasehosting.googleapis.com',auth:true});
      const response=await uploadClient.request({method:'POST',path:new URL(url).pathname,body:bytes,headers:{'Content-Type':'application/octet-stream'},responseType:'stream',resolveOnHTTPError:true});
      response.body?.resume?.();
      if(response.status>=400)throw new Error('Caricamento Firebase fallito: HTTP '+response.status);
      return;
    }
    for(let attempt=0;;attempt++){
      const result=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream'},body:bytes,signal:AbortSignal.timeout(120000)});
      if(result.ok)return;
      if([429,500,502,503,504].includes(result.status)&&attempt<4){await new Promise(resolve=>setTimeout(resolve,1000*2**attempt));continue;}
      throw new Error('Caricamento Firebase fallito: HTTP '+result.status);
    }
  };
}
async function verifyOnline(plan,api){
  const tree=await treeAt(plan.target);
  // Hosting verifies uploaded SHA-256 digests. Check the complete manifest rather
  // than downloading gigabytes of scans again against the free transfer quota.
  assert.deepEqual(await manifest(api,await live(api)),plan.files,'Inventario online diverso dal piano');
  const names=[...new Set(['/index.html','/app.js','/catalog.js',...plan.changed.filter(name=>!name.endsWith('.webp'))])];
  await mapLimit(names,6,async name=>{
    const version=plan.priceHashes?.[name]?'?price='+plan.priceHashes[name]:'';
    const response=await fetch('https://'+SITE+'.web.app'+name.split('/').map(encodeURIComponent).join('/')+version,{cache:'no-store',signal:AbortSignal.timeout(60000)});
    assert.ok(response.ok,'File online non disponibile: '+name);
    const bytes=Buffer.from(await response.arrayBuffer());
    if(managedPriceFile(name)&&plan.priceHashes?.[name])assert.equal(hash(bytes),plan.priceHashes[name],'Listino online diverso dal piano: '+name);
    else assert.ok(matchesBlob(bytes,tree[name],name),'File online diverso dal commit: '+name);
  });
  await mapLimit(plan.removed,6,async name=>{
    const response=await fetch('https://'+SITE+'.web.app'+name.split('/').map(encodeURIComponent).join('/'),{cache:'no-store',signal:AbortSignal.timeout(60000)});
    assert.equal(response.status,404,'File eliminato ancora disponibile: '+name);
  });
}
async function bootstrap(api){
  const target=await commit(),current=await live(api),tree=await treeAt(target),files=await manifest(api,current);
  assert.equal((await git(['status','--porcelain','--','public/','firebase.json'])).length,0,'Il bootstrap richiede public/ e firebase.json senza modifiche locali');
  assert.deepEqual(Object.keys(files).filter(name=>!reserved.has(name)).sort(),Object.keys(tree).sort(),'Inventario locale diverso da Firebase');
  assert.deepEqual(servingConfig(JSON.parse(await readFile(path.join(root,'firebase.json'),'utf8'))),current.config,'Configurazione locale diversa da Firebase');
  let checked=0;const mismatches=[];
  await mapLimit(Object.keys(tree),8,async name=>{
    let bytes=await readFile(path.join(root,'public',name.slice(1)));
    assert.ok(matchesBlob(bytes,tree[name],name),'File locale diverso da Git: '+name);
    const candidates=[bytes];
    if(textFile(name)){const normalized=Buffer.from(bytes.toString('utf8').replace(/\r\n/g,'\n'));if(!normalized.equals(bytes))candidates.push(normalized);}
    let matched=false;for(const candidate of candidates)if(gzipMatches(await compress(candidate,{level:9}),files[name])){matched=true;break;}
    if(!matched)mismatches.push(name);
    if(++checked%5000===0)console.log('Bootstrap verificato: '+checked+'/'+Object.keys(tree).length);
  });
  // Differences in gzip/zlib versions are resolved against the actual served bytes, never by inventing hashes.
  await mapLimit(mismatches,6,async name=>{
    const response=await fetch('https://'+SITE+'.web.app'+name.split('/').map(encodeURIComponent).join('/'),{cache:'no-store',signal:AbortSignal.timeout(60000)});assert.ok(response.ok,'File online assente: '+name);
    const bytes=Buffer.from(await response.arrayBuffer());
    const updatedPrices=managedPriceFile(name)&&current.labels?.github_commit===target&&current.labels?.github_repository===REPOSITORY_ID&&samePriceBindings(await readFile(path.join(root,'public',name.slice(1))),bytes);
    assert.ok(matchesBlob(bytes,tree[name],name)||updatedPrices,'Contenuto online diverso da Git: '+name);
  });
  assert.equal((await live(api)).name,current.name,'La release è cambiata durante il bootstrap');
  await api.request('PATCH','/'+current.name,{labels:{...current.labels,github_commit:target,github_repository:REPOSITORY_ID}},{updateMask:'labels'});
  console.log(JSON.stringify({initialized:current.name,commit:target,verified:checked,downloadedForVerification:mismatches.length}));
}
async function main(){
  const mode=process.argv[2];assert.ok(['plan','deploy','bootstrap'].includes(mode),'Specificare plan, deploy o bootstrap');
  const api=await hostingApi();
  if(mode==='bootstrap')return bootstrap(api);
  if(mode==='plan'){
    const target=await commit(process.env.GITHUB_SHA||'HEAD');
    assert.equal((await git(['status','--porcelain','--','public/','firebase.json'])).length,0,'Prima del piano registrare in Git le modifiche a public/ e firebase.json');
    if(process.env.GITHUB_ACTIONS){assert.equal(process.env.GITHUB_REPOSITORY,REPOSITORY);assert.equal(process.env.GITHUB_REF,'refs/heads/main');}
    const plan=await prepare(api,{target,savePayload:async(digest,bytes,name)=>{if(name.startsWith('/cards/'))return;await mkdir(path.join(root,'.firebase/payloads'),{recursive:true});await writeFile(path.join(root,'.firebase/payloads',digest+'.gz'),bytes);},materialize:async(name,bytes)=>{const target=path.join(root,'public',name.slice(1));await mkdir(path.dirname(target),{recursive:true});await writeFile(target,bytes);}});
    await mkdir(path.dirname(planFile),{recursive:true});await writeFile(planFile,JSON.stringify(plan));
    console.log(JSON.stringify({files:Object.keys(plan.files).length,reused:Object.keys(plan.files).length-plan.changed.length,changed:plan.changed,removed:plan.removed,baseline:plan.baseline,target:plan.target}));return;
  }
  const plan=JSON.parse(await readFile(planFile,'utf8'));await configureUploads(api);
  validatePlan(plan);
  assert.equal((await live(api)).name,plan.previousVersion,'La release online è cambiata: rigenerare il piano');
  await cleanupHostingVersions(api.client);
  const result=await publishSafely(api,plan,{readPayload:async digest=>plan.payloadPaths?.[digest]?compress(await readFile(path.join(root,'public',plan.payloadPaths[digest].slice(1))),{level:9}):readFile(path.join(root,'.firebase/payloads',digest+'.gz')),verifyHead:async()=>assert.equal(await commit(),plan.target,'HEAD è cambiato dopo i test'),verifyOnline:final=>verifyOnline(final,api),cleanup:()=>cleanupHostingVersions(api.client)});
  console.log(JSON.stringify(result));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1;});
