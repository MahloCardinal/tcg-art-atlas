import fs from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {series} from './series-data.mjs';
const exec=promisify(execFile),dir='temp/opwork/';
await fs.mkdir(dir,{recursive:true});
async function get(name,url){
  const file=dir+name;
  await exec(process.platform==='win32'?'curl.exe':'curl',['-fsSL','--max-time','45',url,'-o',file+'.part']);
  const data=await fs.readFile(file+'.part','utf8');
  if(!data.trim())throw Error('Risposta vuota '+name);
  if(name.endsWith('.json'))JSON.parse(data);
  await fs.rename(file+'.part',file);
  return data;
}
const tasks=[];
for(const lang of ['en','fr']){
  const base='https://'+lang+'.onepiece-cardgame.com/cardlist/?series=';
  const page=await get(lang+'.html',base+'569118');
  const ids=new Set(page.match(lang==='en'?/569\d{3}/g:/622\d{3}/g));
  if(ids.size<20)throw Error('Verificare il catalogo '+lang);
  for(const id of ids)tasks.push([lang+id+'.html',base+id]);
}
for(const [prefix,file] of [['sets','allSetCards'],['st','allSTCards']])tasks.push([prefix+'.json','https://www.optcgapi.com/api/'+file+'/']);
const seen=new Set();
for(const c of series.flatMap(s=>s.cards)){
 if(!/^(P-\d{3}|EB06-\d{3})$/.test(c.code)||seen.has(c.code)||!/^\/cards\/[a-z\d-]+\/$/.test(c.url))continue;
 seen.add(c.code);tasks.push([c.code+'.html','https://optcg.app'+c.url]);
}
const base='https://tcgcsv.com/tcgplayer/68/';
const groups=JSON.parse(await get('groups.json',base+'groups')).results;
for(const {groupId} of groups){
 if(!Number.isInteger(groupId))throw Error('Gruppo TCGplayer non valido');
 for(const k of ['products','prices'])tasks.push([groupId+k+'.json',base+groupId+'/'+k]);
}
async function worker(){
 while(tasks.length){
  const [file,url]=tasks.shift();
  await get(file,url);
  await new Promise(resolve=>setTimeout(resolve,300));
 }
}
await Promise.all([worker(),worker(),worker()]);
await get('date.txt','https://tcgcsv.com/last-updated.txt');

