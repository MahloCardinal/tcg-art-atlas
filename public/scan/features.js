export const recordSize=118;
export function imageKey(path){
 let h=2166136261;
 for(let i=0;i<path.length;i++)h=Math.imul(h^path.charCodeAt(i),16777619);
 return h>>>0;
}
// 12 × 16 luminance cells and 3 × 4 RGB regions, four bits per channel.
export function signature(pixels,stride=4){
 const sums=new Float32Array(228);
 for(let y=0,i=0;y<128;y++)for(let x=0;x<96;x++,i+=stride){
  const k=192+3*((y>>5)*3+(x>>5));
  const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
  sums[(y>>3)*12+(x>>3)]+=(r+2*g+b)/256;
  sums[k]+=r/1024;sums[k+1]+=g/1024;sums[k+2]+=b/1024;
 }
 const out=new Uint8Array(114);
 for(let i=0;i<228;i+=2)out[i/2]=(sums[i]>>4)*16+(sums[i+1]>>4);
 return out;
}

function unpack(bytes,start,out){
 for(let i=0;i<114;i++){
  const b=bytes[start+i];
  out[2*i]=b>>4;out[2*i+1]=b&15;
 }
}
export function nearest(buffer,query,game){
 if(!buffer.byteLength||buffer.byteLength%recordSize)throw Error('Invalid scan index');
 const view=new DataView(buffer),bytes=new Uint8Array(buffer);
 const a=new Uint8Array(228),b=new Uint8Array(228),short=[];
 unpack(query,0,a);
 const end=game==='pokemon'?84:132;
 // Normalized correlation makes the final ranking less sensitive to exposure.
 function correlation(from,to){
  let x=0,y=0,xx=0,yy=0,xy=0;
  for(let i=from;i<to;i++){
   x+=a[i];y+=b[i];xx+=a[i]*a[i];yy+=b[i]*b[i];xy+=a[i]*b[i];
  }
  const n=to-from;
  return (xy*n-x*y)/Math.sqrt(Math.max(1,(xx*n-x*x)*(yy*n-y*y)));
 }
 for(let pos=0;pos<bytes.length;pos+=recordSize){
  unpack(bytes,pos+4,b);
  const score=.48*correlation(0,192)+.36*correlation(12,end)+.16*correlation(192,228);
  if(short.length===24&&score<=short[23].score)continue;
  let i=short.length;
  while(i&&short[i-1].score<score)i--;
  short.splice(i,0,{key:view.getUint32(pos,true),score});
  if(short.length>24)short.pop();
 }
 return short;
}

// Map the unit square onto a convex quadrilateral via a projective transform.
export function rectify(src,w,h,points,width,height){
 const [a,b,c,d]=points;
 const dx=b.x-c.x,dy=b.y-c.y,ex=d.x-c.x,ey=d.y-c.y;
 const sx=a.x-b.x+c.x-d.x,sy=a.y-b.y+c.y-d.y;
 const det=dx*ey-ex*dy;
 if(Math.abs(det)<.001)throw Error('Invalid corners');
 const g=(sx*ey-ex*sy)/det,f=(dx*sy-sx*dy)/det;
 const out=new Uint8ClampedArray(width*height*4);
 for(let y=0,k=0;y<height;y++)for(let x=0;x<width;x++){
  const u=(x+.5)/width,v=(y+.5)/height,z=1+g*u+f*v;
  const px=(a.x+(b.x*(1+g)-a.x)*u+(d.x*(1+f)-a.x)*v)/z;
  const py=(a.y+(b.y*(1+g)-a.y)*u+(d.y*(1+f)-a.y)*v)/z;
  const i=4*(Math.min(h-1,Math.max(0,Math.floor(py*h)))*w+Math.min(w-1,Math.max(0,Math.floor(px*w))));
  out[k++]=src[i];out[k++]=src[i+1];out[k++]=src[i+2];out[k++]=255;
 }
 return out;
}

// Fit four independent lines near a centered portrait card. Keep the guide
// if contrast is weak or the detected quadrilateral is implausible.
export function corners({data,width:w,height:h}){
 const ratio=w/h,full=Math.abs(ratio-.716)<.018;
 const bw=Math.min(1,.716/ratio)*(full?1:.86),bh=bw*ratio/.716;
 const x=(1-bw)/2,y=(1-bh)/2;
 const fallback=[{x,y},{x:1-x,y},{x:1-x,y:1-y},{x,y:1-y}];
 function line(vertical,far){
  const center=vertical?x:y,span=vertical?bh:bw;
  let best=0,result;
  for(let offset=Math.max(.01,center-.17);offset<Math.min(.4,center+.23);offset+=.005){
   for(let slope=-.24;slope<=.241;slope+=.02){
    let score=0,texture=0;
    for(let i=-16;i<=16;i++){
     const along=.5+i*span/40,across=(far?1-offset:offset)+slope*(along-.5);
     if(across<.01||across>.99)continue;
     const j=(Math.floor((vertical?along:across)*h)*w+Math.floor((vertical?across:along)*w))*4;
     const step=vertical?4:4*w;
     let diff=0;
     const outside=far?step:-step;
     for(let c=0;c<3;c++){
      diff+=Math.abs(data[j+c-step]-data[j+c+step]);
      if(across>.05&&across<.95)texture+=Math.min(50,Math.abs(data[j+c+outside*2]-data[j+c+outside*6]));
     }
     score+=Math.min(150,diff);
    }
    score=(score-.52*texture)*(1-Math.abs(center-offset)*1.5);
    if(score>best){best=score;result=[(far?1-offset:offset)-slope*.5,slope]}
   }
  }
  return best>2000?result:null;
 }
 if(full)return fallback;
 const l=line(true,false),r=line(true,true),t=line(false,false),b=line(false,true);
 if(!l||!r||!t||!b)return fallback;
 function cross([a,m],[b,n]){
  const x=(a+m*b)/(1-m*n);
  return {x,y:b+n*x};
 }
 const points=[cross(l,t),cross(r,t),cross(r,b),cross(l,b)];
 const aspect=ratio*(points[1].x-points[0].x+points[2].x-points[3].x)/(points[3].y-points[0].y+points[2].y-points[1].y);
 return aspect>.56&&aspect<.87&&points.every(p=>p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1)?points:fallback;
}

export function visualCandidates(cards,hits){
 const scores=new Map(hits.filter(h=>h.score>=.42).map(h=>[h.key,h.score]));
 const found=new Map();
 if(!scores.size)return [];
 for(const card of cards){
  for(const version of card.imageVersions?.length?card.imageVersions:[{image:card.image,language:card.imageLanguage}]){
   const image=version.image;
   const path=decodeURIComponent(image.slice(image.lastIndexOf('cards/')).split('?')[0]);
   const score=scores.get(imageKey(path));
   if(score===undefined)continue;
   const key=[card.code,card.setId,path,card.printOrigin].join('|');
   if(!found.has(key))found.set(key,{card,score,image,language:version.language});
  }
 }
 return [...found.values()].sort((a,b)=>b.score-a.score);
}
