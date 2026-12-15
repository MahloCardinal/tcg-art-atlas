import sharp from 'sharp';
import fs from 'node:fs';
import {loadCatalog} from '../catalog.mjs';
const catalog=await loadCatalog(), all=catalog.cards.filter(c=>c.game==='onepiece');
import {createHash} from 'node:crypto';
const hash=buf=>createHash('sha256').update(buf).digest('hex');
const folder='temp/op-clean', prefix='cards/onepiece/OPTCG/';
fs.mkdirSync(folder,{recursive:true});
const cards=all.filter(c=>c.image.startsWith(prefix)), index=new Map(), samples=new Map();
for(const c of all){
  if(!index.has(c.code))index.set(c.code,new Set());
  for(const v of c.imageVersions||[c])if(!v.image.startsWith(prefix))index.get(c.code).add(v.image);
}
const patch=async path=>{
  const img=sharp('public/'+path),{width:w,height:h}=await img.metadata();
  return img.extract({left:0,top:0,width:w,height:Math.round(w*150/515)}).resize(258,75,{fit:'fill'}).removeAlpha().raw().toBuffer();
};
const cache=folder+'/matches.json';
if(!fs.existsSync(cache)){
  const queue=[...new Set(cards.flatMap(c=>[c.image,...index.get(c.code)]))];
  async function worker(){while(queue.length){const path=queue.pop();samples.set(path,await patch(path))}}
  await Promise.all(Array.from({length:6},worker));
  const result={};
  for(const c of cards){
    const a=samples.get(c.image);let best={err:Infinity};
    for(const path of index.get(c.code)){
      const b=samples.get(path);
      for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
        let err=0,n=0;
        for(let y=8;y<60;y+=3)for(let x=69;x<189;x+=3){
          if(y>=19&&y<=41&&x>=90&&x<=166)continue;
          const i=(258*y+x)*3,j=i+(258*dy+dx)*3;
          for(let k=0;k<3;k++){err+=Math.abs(a[i+k]-b[j+k]);n++}
        }
        if(err/n<best.err)best={err:err/n,path,dx,dy};
      }
    }
    result[c.id]=best;
  }
  fs.writeFileSync(cache,JSON.stringify(result,null,2));
}
const matches=JSON.parse(fs.readFileSync(cache));
console.log([5,10,15,20,25].map(t=>[t,Object.values(matches).filter(m=>m.path&&m.err<t).length]));
const queue=cards.slice(), records=[];
const manifest='scripts/optcg/processed.json';
if(fs.existsSync(manifest))throw Error('Batch già elaborato. Verificare processed.json prima di ripetere.');
const refine=process.argv.includes('--refine');
const output=folder+'/output';
fs.mkdirSync(output,{recursive:true});
async function load(){
  while(queue.length){
    const c=queue.pop(),w=c.imageWidth,h=Math.round(w*110/515),m=matches[c.id];
    const raw=folder+'/'+c.id+'.raw';
    if(!fs.existsSync(raw)){
      const a=await sharp('public/'+c.image).extract({left:0,top:0,width:w,height:h}).removeAlpha().raw().toBuffer();
      let b=Buffer.alloc(0);
      if(m.path&&m.err<26){
        const src=sharp('public/'+m.path),{width}=await src.metadata();
        b=await src.extract({left:0,top:0,width,height:Math.round(width*110/515)}).resize(w,h,{fit:'fill'}).removeAlpha().raw().toBuffer();
      }
      fs.writeFileSync(raw,Buffer.concat([a,b]));
    }
    const buf=fs.readFileSync(raw),a=buf.subarray(0,w*h*3),b=buf.subarray(a.length);
    let offset=0,err=Infinity;
    if(b.length){
      for(let y=-7;y<=7;y++)for(let x=-7;x<=7;x++){
        const off=(y*w+x)*3;
        let diff=0,n=0;
        for(let j=14;j<100;j+=3)for(let i=147;i<367;i+=3){
          if(i>=184&&i<=329&&j>=39&&j<=81)continue;
          const p=(Math.round(j*w/515)*w+Math.round(i*w/515))*3;
          for(let k=0;k<3;k++){diff+=Math.abs(a[p+k]-b[p+k+off]);n++}
        }
        if(diff/n<err){err=diff/n;offset=off}
      }
    }
    records.push({c,w,a,b,offset,err});
  }
}
await Promise.all(Array.from({length:5},load));
records.sort((a,b)=>a.c.id.localeCompare(b.c.id));
console.log([515,251,500,408].map(w=>[w,records.filter(r=>r.w===w&&r.err<16).length]));
const clamp=(x,lo=0,hi=255)=>Math.max(lo,Math.min(x,hi));
function train(w){
  const rows=records.filter(r=>r.w===w&&r.err<16), model=new Float32Array(w* Math.ceil(w*100/515)*6);
  for(let y=Math.floor(38*w/515);y<82*w/515;y++)for(let x=Math.floor(183*w/515);x<332*w/515;x++){
    for(let k=0;k<3;k++){
      const i=(y*w+x)*3+k;
      let alpha=0,add=0;
      for(const tol of [100,24,10]){
        let xx=0,xy=0,s=0,t=0,n=0;
        for(const r of rows){
          const v=r.b[i+r.offset],delta=r.a[i]-v;
          const weight=1/((5+r.err)*(1+((delta+alpha*v-add)/tol)**2));
          n+=weight;s+=v*weight;t+=delta*weight;xx+=v*v*weight;xy+=delta*v*weight;
        }
        alpha=clamp((s*t/n-xy)/(xx-s*s/n),-.06,.72);
        add=(t+alpha*s)/n;
      }
      if(Math.abs(add-128*alpha)+Math.abs(alpha)*80<2)continue;
      model[i*2]=alpha;model[i*2+1]=add;
    }
  }
  return model;
}
const large=train(515),small=train(251);
function clean(r){
  const {w,a,b,offset,err}=r, out=Buffer.from(a);
  const W=w===251?251:515,model=W===251?small:large;
  const x0=Math.floor(185*w/515),x1=Math.ceil(329*w/515),y0=Math.floor(40*w/515),y1=Math.ceil(80*w/515);
  // Subpixel alignment against the local gradient, independently of the card background.
  let dx=0,dy=0,scale=1;
  if(w!==W || Math.abs(r.c.imageHeight/w-719/515)>.012){
    let best=Infinity;
    for(const z of [1,.99,1.01,.98,1.02])for(let yoff=-2;yoff<=2;yoff+=.5)for(let xoff=-1.5;xoff<=1.5;xoff+=.5){
      let loss=0;
      for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
        const i=(y*w+x)*3+1, j=(Math.round((y+.5+yoff)*W/w-.5)*W+Math.round((x+.5+xoff-w/2)*W/w*z+W/2-.5))*6+2;
        const grad=a[i+3]-a[i];
        const diff=model[j+7]-model[j+1]-(model[j+6]-model[j])*a[i];
        loss+=Math.abs(grad-diff*.65);
      }
      if(loss<best){best=loss;dx=xoff;dy=yoff;scale=z}
    }
  }
  const mask=new Float32Array(a.length/3);
  let before=0,after=0,n=0;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)for(let k=0;k<3;k++){
    const i=(y*w+x)*3+k,px=(x+.5+dx-w/2)*W/w*scale+W/2-.5,py=(y+.5+dy)*W/w-.5;
    const u=Math.floor(px),v=Math.floor(py),fx=px-u,fy=py-v,j=((v*W+u)*3+k)*2;
    const read=p=>(1-fy)*((1-fx)*model[p]+fx*model[p+6])+fy*((1-fx)*model[p+6*W]+fx*model[p+6*W+6]);
    const alpha=read(j),add=read(j+1);
    mask[i/3|0]=Math.max(mask[i/3|0],alpha,Math.abs(add)/255);
    const value=clamp((a[i]-add)/(1-alpha));
    out[i]=Math.round(value);
    if(b.length){
      before+=Math.abs(a[i]-b[i+offset]);after+=Math.abs(value-b[i+offset]);n++;
    }
  }
  r.before=before/n;r.after=after/n;
  if(r.after<Math.min(23,r.before*.84)&&err<17){
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
      const f=clamp(Math.min(x-x0,x1-x-1,y-y0,y1-y-1)*515/w/5,0,1);
      const i=(y*w+x)*3;
      for(let k=i;k<i+3;k++)out[k]=Math.round(f*b[k+offset]+(1-f)*a[k]);
    }
    r.matched=true;
  }
  if(!r.matched){
    // Compression introduces ringing at the edges of the lettering.
    // Diffuse compression noise inside the translucent ink, anchored to unaffected pixels.
    const floats=Float32Array.from(out),weights=new Float32Array(mask.length);
    for(let y=y0+1;y<y1-1;y++)for(let x=x0+1;x<x1-1;x++){
      const p=y*w+x;
      let m=0;
      for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++)m=Math.max(m,mask[p+u+v*w]);
      weights[p]=clamp((m-.02)*8,0,1);
    }
    for(let pass=0;pass<58;pass++)for(let y=y0+1;y<y1-1;y++)for(let x=x0+1;x<x1-1;x++){
      const p=y*w+x;
      if(!weights[p])continue;
      for(let k=p*3;k<p*3+3;k++){
        const avg=(floats[k-3]+floats[k+3]+floats[k-3*w]+floats[k+3*w])/4;
        const t=weights[p]*.999;
        floats[k]=t*avg+(1-t)*out[k];
      }
    }
    // Retain high-contrast illustration details where the fitted mask is at native scale.
    for(let y=y0+1;y<y1-1;y++)for(let x=x0+1;x<x1-1;x++){
      const i=(y*w+x)*3;
      if(!weights[i/3])continue;
      let detail=0;
      if(w===W && Math.abs(r.c.imageHeight/w-719/515)<.012){
        const diffs=[];
        for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
          const j=i+(v*w+u)*3;
          diffs.push(.299*(out[j]-floats[j])+.587*(out[j+1]-floats[j+1])+.114*(out[j+2]-floats[j+2]));
        }
        diffs.sort((a,b)=>a-b);
        detail=(diffs[4]*.5+(.299*(out[i]-floats[i])+.587*(out[i+1]-floats[i+1])+.114*(out[i+2]-floats[i+2]))*.5);
        detail*=clamp((Math.abs(detail)-10)/23,0,.92);
      }
      for(let k=i;k<i+3;k++)out[k]=Math.round(clamp(floats[k]+detail));
    }
  }
  return out;
}
const strips=[],report=[];
const audit=JSON.parse(fs.readFileSync('temp/optcg-audit.json'));
const lookup=new Map(audit.map(c=>[c.id,c]));

for(const [i,r] of records.entries()){
  const out=clean(r),w=r.w;
  const source='public/'+r.c.image,target=output+'/'+r.c.image.split('/').pop();
  if(refine && r.matched && fs.existsSync(target)){
    report.push(JSON.parse(fs.readFileSync(folder+'/report.json')).find(row=>row.id===r.c.id));
    continue;
  }
  const original=fs.readFileSync(source);
  const pixels=await sharp(original).removeAlpha().raw().toBuffer();
  if(!pixels.subarray(0,r.a.length).equals(r.a))throw Error('Cache obsoleta: '+source);
  out.copy(pixels);
  await sharp(pixels,{raw:{width:w,height:r.c.imageHeight,channels:3}}).webp({quality:93,effort:3}).toFile(target);
  const decoded=await sharp(target).removeAlpha().raw().toBuffer();
  let error=0,n=0;
  if(r.matched){
    for(let y=Math.ceil(46*w/515);y<73*w/515;y++)for(let x=Math.ceil(192*w/515);x<321*w/515;x++){
      const p=3*(y*w+x);
      for(let k=p;k<p+3;k++){error+=Math.abs(decoded[k]-r.b[k+r.offset]);n++}
    }
  }
  report.push({id:r.c.id,source:hash(original),result:hash(fs.readFileSync(target)),reference:r.matched?matches[r.c.id].path:null,mae:n?+(error/n).toFixed(2):null,sample:lookup.get(r.c.id).sample});

  {
    const input=await sharp(decoded.subarray(0,out.length),{raw:{width:w,height:out.length/w/3,channels:3}}).resize(515,110,{fit:'fill'}).extract({left:174,top:30,width:166,height:60}).png().toBuffer();
    let j=strips.length%96;strips.push({input,left:j%8*167,top:Math.floor(j/8)*61});
  }
}
console.log('refs',records.filter(r=>r.matched).length);
for(let i=0;i<strips.length;i+=96)await sharp({create:{width:1336,height:732,channels:3,background:'white'}}).composite(strips.slice(i,i+96)).png().toFile(folder+'/check-'+i+'.png');
fs.writeFileSync(folder+'/report.json',JSON.stringify(report,null,2));
