import {mkdirSync,copyFileSync,existsSync} from 'node:fs';
mkdirSync('temp/op-src',{recursive:true});
if(!existsSync('temp/op-index.json')) copyFileSync('scripts/optcg/op-index.json','temp/op-index.json');
import fs from 'node:fs';import{execFile}from'node:child_process';import{promisify}from'node:util';
const run=promisify(execFile),items=JSON.parse(fs.readFileSync('temp/op-index.json'));
const q=items.filter(x=>process.argv.slice(2).includes(String(x.group))&&!fs.existsSync('temp/op-src/'+x.file));
let n=0,fail=0;
async function worker(){while(q.length){
 const x=q.shift();if(!/^https:\/\/(en\.onepiece-cardgame\.com\/images\/cardlist\/card\/|tcgplayer-cdn\.tcgplayer\.com\/product\/)[\w.?-]+$/.test(x.url)||!/^[\w-]+\.(png|jpg)$/.test(x.file))throw Error('invalid');
 try{await run('curl.exe',['-fsS','--max-time','15',x.url,'-o','temp/op-src/'+x.file]);n++}catch(e){if(++fail<=3)console.log(e.message);if(/429/.test(e.message))q.length=0}
 await new Promise(r=>setTimeout(r,140))
}}
await Promise.all([worker(),worker(),worker(),worker()]);console.log({n,fail})
