// Run from the repository root after download-game.mjs. Only produces candidates.
const fs=require('node:fs'),sharp=require('sharp');
const run=require('node:util').promisify(require('node:child_process').execFile);
const bindings=require('./tcg-bindings.json'),used=new Set(Object.values(bindings).map(row=>row[0]));
const read=k=>JSON.parse(fs.readFileSync('temp/opwork/'+k+'.json')).results;
const products=new Map(),cache=new Map();
for(const g of read('groups'))for(const p of read(g.groupId+'products')){
 const code=p.extendedData.find(v=>v.name==='Number')?.value;
 if(!code||used.has(p.productId)||!Number.isSafeInteger(p.productId))continue;
 if(!products.has(code))products.set(code,[]);
 products.get(code).push({group:g.abbreviation,name:p.name,id:p.productId});
}
function thumb(file){
 if(!cache.has(file))cache.set(file,sharp(file).resize(24,34,{fit:'fill'}).removeAlpha().toColourspace('srgb').raw().toBuffer().catch(()=>null));
 return cache.get(file);
}
// Ignore the central SAMPLE lettering. Give greater weight to the upper illustration.
function distance(a,b){
 let sum=0,n=0;
 for(let y=2;y<31;y++)for(let x=1;x<23;x++){
  if(y>=13&&y<=20)continue;
  const weight=y<13?3:1;
  for(let i=0;i<3;i++){const j=(y*24+x)*3+i;sum+=Math.abs(a[j]-b[j])*weight;n+=weight}
 }
 return +(sum/n).toFixed(1);
}
async function main(){
 const {loadCatalog}=await import('../catalog.mjs');
 const cards=(await loadCatalog()).cards.filter(c=>c.game==='onepiece'&&!bindings[c.id]&&(c.imageLanguage==='en'||c.imageVersions?.some(v=>v.language==='en')));
 const dir='temp/thumb/';
 fs.mkdirSync(dir,{recursive:true});
 const ids=[...new Set(cards.flatMap(c=>(products.get(c.code)||[]).map(p=>p.id)))].filter(id=>!fs.existsSync(dir+id+'.jpg'));
 if(process.argv.includes('--download'))await Promise.all(Array.from({length:4},async()=>{
  while(ids.length){
   const id=ids.pop(),file=dir+id+'.jpg';
   try{
    await run(process.platform==='win32'?'curl.exe':'curl',['-fsSL','--max-time','20','-o',file+'.part','https://tcgplayer-cdn.tcgplayer.com/product/'+id+'_in_200x200.jpg']);
    fs.renameSync(file+'.part',file);
   }catch{console.warn('Miniatura non disponibile',id)}
  }
 }));
 const rows=[];
 for(const c of cards){
  const image=c.imageVersions?.find(v=>v.language==='en')?.image||c.image;
  const a=await thumb('public/'+image),matches=[];
  for(const p of products.get(c.code)||[]){
   const b=await thumb(dir+p.id+'.jpg');
   matches.push({...p,distance:a&&b?distance(a,b):null});
  }
  matches.sort((a,b)=>(a.distance??Infinity)-(b.distance??Infinity));
  rows.push({id:c.id,code:c.code,set:c.setId,label:c.variantLabel,image,matches});
 }
 fs.writeFileSync('temp/tcg-compare.json',JSON.stringify(rows,null,2));
 console.log(rows.length,'registrazioni,',rows.filter(r=>r.matches[0]?.distance!=null).length,'con confronti disponibili');
}
main().catch(e=>{console.error(e);process.exitCode=1});
