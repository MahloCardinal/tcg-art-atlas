import {mkdirSync,copyFileSync,existsSync} from 'node:fs';
mkdirSync('temp/op-src',{recursive:true});
if(!existsSync('temp/op-index.json')) copyFileSync('utility/optcg/op-index.json','temp/op-index.json');
import fs from 'node:fs';import{createHash}from'node:crypto';import {execFile}from'node:child_process';import{promisify}from'node:util';
const a=JSON.parse(fs.readFileSync('temp/op-index.json')).filter(x=>[569037,569038,24946].includes(x.group));
const q=a.map(({code})=>{if(!/^(ST3[78]|EB06)-\d{3}$/.test(code))throw Error(code);let f=code+'_English_preview'+(code.startsWith('ST')?'_alternate':'')+'.png',key=createHash('md5').update(f).digest('hex');return {code,url:'https://optcgwiki.com/images/'+key[0]+'/'+key.slice(0,2)+'/'+f,file:'wiki'+code+'.png'}});
let results=[];async function worker(){while(q.length){let item=q.shift();try{await promisify(execFile)('curl.exe',['-fsSL','--max-time','20',item.url,'-o','temp/op-src/'+item.file]);results.push(item)}catch(e){if(e.message.includes('429'))q.length=0}await new Promise(r=>setTimeout(r,300))}}
await Promise.all([worker(),worker(),worker()]);console.log(results.length);fs.writeFileSync('temp/wiki-found.json',JSON.stringify(results));
