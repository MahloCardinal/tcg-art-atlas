import fs from 'node:fs';import {parseHTML} from 'linkedom';
const doc=s=>parseHTML(s).document;
let links=[...doc(fs.readFileSync(fs.existsSync('temp/series.html')?'temp/series.html':'utility/optcg/series.html','utf8')).querySelectorAll('a[href^="/series/"]')].filter(a=>a.querySelector('.s-t')).map(a=>[a.href,a.querySelector('.s-t').textContent,parseInt(a.querySelector('.m-n').textContent)]);
fs.mkdirSync('temp/optcg',{recursive:true});let q=[...links];console.log(q.length);async function worker(){while(q.length){let [url,name,n]=q.shift(),f='temp/optcg/'+url.split('/')[2]+'.json';if(fs.existsSync(f))continue;await new Promise(r=>setTimeout(r,1750));try{let r=await fetch('https://optcg.app'+url,{signal:AbortSignal.timeout(20000)});if(!r.ok){console.log(r.status,url);if(r.status===429)return;continue}let d=doc(await r.text()),cards=[...d.querySelectorAll('a.tile')].slice(0,n).map(x=>[x.querySelector('.t-sub')?.textContent.split(' ·')[0],x.querySelector('.t-name')?.textContent,x.href,x.querySelector('img')?.src]);if(cards.length)fs.writeFileSync(f,JSON.stringify({name,url,n,cards}))}catch(e){console.log(url,e.message)}}}await Promise.all([worker()])


