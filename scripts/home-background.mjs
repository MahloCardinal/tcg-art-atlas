// Rebuild the single homepage background from existing catalog artwork.
// Optional development tool: pass an installed playwright-core module path.
import http from 'node:http';
import path from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const modulePath=process.argv[2];
if(!modulePath)throw Error('Indica il percorso del modulo playwright-core/index.mjs.');
const {chromium}=await import(pathToFileURL(path.resolve(modulePath)).href);
const raw=(await readFile(path.join(root,'public/catalog.js'),'utf8')).trim();
const catalog=JSON.parse(raw.slice('globalThis.TCG_ART_ATLAS_CATALOG='.length,-1));
const chosen=[],seen=new Set();
const names={pokemon:['Pikachu','Charizard','Mew','Gengar','Lugia','Umbreon','Celebi','Dragonite','Gardevoir','Raichu','Blastoise','Venusaur'],onepiece:['Luffy','Zoro','Nami','Ace','Sanji','Robin','Law','Shanks','Yamato','Sabo','Hancock','Chopper']};
for(let round=0;round<2;round++)for(const game of['pokemon','onepiece'])for(const name of names[game]){
  const card=catalog.cards.find(card=>card.game===game&&card.name.includes(name)&&!card.id.includes('-v-')&&(game!=='onepiece'||card.variantLabel?.includes('Parallel'))&&!seen.has(card.artworkGroup||card.id)&&(card.imageVersions||[{image:card.image,language:card.imageLanguage}]).some(v=>v.language==='en'));
  if(card){seen.add(card.artworkGroup||card.id);const view=(card.imageVersions||[{image:card.image,language:card.imageLanguage}]).find(v=>v.language==='en');chosen.push(view.image);}
}
const server=http.createServer(async(req,res)=>{
  try{
    const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=path.resolve(root,'public','.'+name);
    if(!file.startsWith(path.join(root,'public')+path.sep))throw Error('Percorso non valido');
    res.setHeader('content-type','image/webp');res.end(await readFile(file));
  }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true,args:['--no-proxy-server']});
  const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});
  const origin='http://127.0.0.1:'+server.address().port;
  await page.setContent(`<html><head><style>*{box-sizing:border-box}body{margin:0;width:1600px;height:1000px;overflow:hidden;background:radial-gradient(ellipse at 75% 30%,#42474d,#181d25 75%)}.table{position:absolute;width:1750px;display:grid;grid-template-columns:repeat(8,190px);gap:22px;left:300px;top:-475px;transform:perspective(1500px) rotateX(42deg) rotateY(-12deg) rotateZ(-24deg);transform-origin:50% 50%}.table img{width:190px;height:266px;object-fit:cover;border-radius:10px;box-shadow:5px 13px 15px #000b}.shade{position:absolute;inset:0;background:linear-gradient(90deg,#161920d9,transparent 58%),linear-gradient(0deg,#16192088,transparent 60%);pointer-events:none}</style></head><body><div class="table">${Array.from({length:64},(_,i)=>`<img src="${origin}/${encodeURI(chosen[i%chosen.length])}" alt="">`).join('')}</div><div class="shade"></div></body></html>`,{waitUntil:'load'});
  await page.evaluate(()=>Promise.all([...document.images].map(image=>image.decode())));
  const session=await page.context().newCDPSession(page);
  const result=await session.send('Page.captureScreenshot',{format:'webp',quality:60,captureBeyondViewport:false});
  const bytes=Buffer.from(result.data,'base64');
  if(bytes.length>250000)throw Error('Sfondo troppo pesante: '+bytes.length);
  await writeFile(path.join(root,'public/home-background.webp'),bytes);
  console.log(JSON.stringify({cards:chosen.length,width:1600,height:1000,bytes:bytes.length}));
}finally{
  await browser?.close();await new Promise(resolve=>server.close(resolve));
}
