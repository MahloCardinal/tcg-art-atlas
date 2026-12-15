import {createHash} from 'node:crypto';
import fs from 'node:fs';
import sharp from 'sharp';
import {loadCatalog} from '../catalog.mjs';

const hash=b=>createHash('sha256').update(b).digest('hex');
const folder='temp/op-clean';
const report=JSON.parse(fs.readFileSync(folder+'/report.json'));
const entries=new Map(report.map(r=>[r.id,r]));
const catalog=await loadCatalog();
const batch=catalog.cards.filter(c=>c.image.startsWith('cards/onepiece/OPTCG/'));
const manifest='scripts/optcg/processed.json';
if(batch.length!==entries.size || report.length!==entries.size || fs.existsSync(manifest))throw Error('Lotto incompleto o già elaborato');
const pending=[];
for(const c of batch){
  const r=entries.get(c.id),source='public/'+c.image,target=folder+'/output/'+c.image.split('/').pop();
  const data=fs.readFileSync(target);
  const {width,height,format}=await sharp(data).metadata();
  if(!r||hash(fs.readFileSync(source))!==r.source||hash(data)!==r.result||width!==c.imageWidth||height!==c.imageHeight||format!=='webp'||r.mae>7)throw Error('Controllare '+source);
  pending.push([target,source]);
}
console.log(pending.length,'immagini verificate');
if(process.argv.includes('--apply')){
  for(const [target,source]of pending)fs.copyFileSync(target,source);
  fs.writeFileSync(manifest,JSON.stringify(report,null,2)+'\n');
}
