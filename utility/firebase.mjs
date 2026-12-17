import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function decodeFirestoreValue(value){
  for(const key of ['stringValue','timestampValue','booleanValue'])if(key in value)return value[key];
  if('integerValue' in value)return Number(value.integerValue);
  if('doubleValue' in value)return value.doubleValue;
  if('nullValue' in value)return null;
  if(value.arrayValue)return(value.arrayValue.values||[]).map(decodeFirestoreValue);
  if(value.mapValue)return Object.fromEntries(Object.entries(value.mapValue.fields||{}).map(([key,item])=>[key,decodeFirestoreValue(item)]));
  throw new Error('Tipo Firestore non supportato.');
}
export async function readObservations(client,{all=false}={}){
  const query={from:[{collectionId:'cardObservations'}]};
  // Sort locally so the reader does not require a composite Firestore index.
  const result=await client.post('/projects/tcg-art-atlas/databases/(default)/documents:runQuery',{structuredQuery:query});
  const notes=result.body.filter(row=>row.document).map(({document})=>({
    ...Object.fromEntries(Object.entries(document.fields||{}).map(([key,value])=>[key,decodeFirestoreValue(value)])),
    id:document.name.split('/').at(-1),
    documentName:document.name,updateTime:document.updateTime,
  })).filter(note=>all||note.status!=='resolved');
  notes.sort((a,b)=>(Date.parse(a.createdAt)||0)-(Date.parse(b.createdAt)||0)||a.id.localeCompare(b.id));
  return{project:'tcg-art-atlas',fetchedAt:new Date().toISOString(),status:all?'all':'open',count:notes.length,notes};
}
export async function firebaseClient(urlPrefix,apiVersion='v1'){
  const require=createRequire(import.meta.url);
  let cli=process.env.TCG_FIREBASE_TOOLS_MODULE;
  if(!cli){
    const options={encoding:'utf8',stdio:['ignore','pipe','pipe']};
    try{
      const modules=process.platform==='win32'
        ? execFileSync('cmd.exe',['/d','/c','npm root --global'],options)
        : execFileSync('npm',['root','--global'],options);
      cli=path.join(modules.trim(),'firebase-tools');
    }catch{throw new Error('Serve Firebase CLI 15.36.0: npm install --global firebase-tools@15.36.0');}
  }
  let auth,requireAuth,Client;
  try{
    auth=require(path.join(cli,'lib/auth.js'));
    ({requireAuth}=require(path.join(cli,'lib/requireAuth.js')));
    ({Client}=require(path.join(cli,'lib/apiv2.js')));
  }catch{throw new Error('Serve Firebase CLI 15.36.0: npm install --global firebase-tools@15.36.0');}
  // Reuse the existing Firebase CLI session; credentials never enter the repository.
  const options={project:'tcg-art-atlas',projectRoot:root,nonInteractive:true};
  const account=auth.getProjectDefaultAccount(root);
  if(account)auth.setActiveAccount(options,account);
  await requireAuth(options);
  return new Client({urlPrefix,apiVersion,auth:true});
}
async function notesCommand(){
  try{
    const client=await firebaseClient('https://firestore.googleapis.com');
    const result=await readObservations(client,{all:process.argv.includes('--all')});
    console.log(JSON.stringify(result,null,2));
  }catch(error){
    if(error.status===403)throw new Error('L’account Firebase non può leggere le osservazioni. Usa un account amministrativo autorizzato con firebase login.');
    throw new Error('Lettura delle osservazioni non riuscita. Verifica firebase login e la connessione. '+(error.message||''));
  }
}
export async function cleanupHostingVersions(client){
  const base='/projects/tcg-art-atlas/sites/tcg-art-atlas';
  async function list(resource,key){
    const entries=[];let pageToken='';
    do{const result=await client.get(base+'/'+resource,{queryParams:{pageSize:100,pageToken}});entries.push(...(result.body[key]||[]));pageToken=result.body.nextPageToken||'';}while(pageToken);
    return entries;
  }
  const channels=await list('channels','channels');
  const live=channels.find(channel=>channel.name.endsWith('/channels/live'));
  if(!live?.release?.version?.name)throw new Error('Nessuna versione live identificabile: pulizia annullata.');
  const versions=await list('versions','versions');
  const active=versions.find(version=>version.name===live.release.version.name);
  const cutoff=Date.parse(active?.createTime);
  if(!Number.isFinite(cutoff))throw new Error('Data della versione live assente: pulizia annullata.');
  if(live.retainedReleaseCount!==1)await client.patch(base+'/channels/live',{retainedReleaseCount:1},{queryParams:{updateMask:'retainedReleaseCount'}});
  const deleted=[];
  for(const version of versions){
    if(!['CREATED','FINALIZED','EXPIRED'].includes(version.status)||!Number.isFinite(Date.parse(version.createTime))||Date.parse(version.createTime)>=cutoff)continue;
    if(!version.name.startsWith(base.slice(1)+'/versions/'))throw new Error('Versione di un sito diverso: pulizia annullata.');
    // Recheck all channels before each deletion; never remove a serving version.
    const currentChannels=await list('channels','channels');
    if(currentChannels.some(channel=>channel.release?.version?.name===version.name))continue;
    try{await client.delete('/'+version.name);deleted.push(version.name);}
    catch(error){if(error.status!==404)throw error;}
  }
  return{site:'tcg-art-atlas',liveVersion:active.name,deleted};
}
async function cleanupHostingCommand(){
  const client=await firebaseClient('https://firebasehosting.googleapis.com','v1beta1');
  console.log(JSON.stringify(await cleanupHostingVersions(client),null,2));
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{if(process.argv.includes('--notes'))await notesCommand();else if(process.argv.includes('--hosting-cleanup'))await cleanupHostingCommand();else throw new Error('Specifica --notes o --hosting-cleanup');}catch(error){console.error(error.message);process.exitCode=1;}}
