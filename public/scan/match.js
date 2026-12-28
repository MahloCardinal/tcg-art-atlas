import {nearest,signature,rectify} from './features.js';
let index;
function downsample(data){
 if(typeof OffscreenCanvas==='undefined'){
  const small=new Uint8ClampedArray(96*128*4);
  for(let y=0;y<128;y++)for(let x=0;x<96;x++){
   let r=0,g=0,b=0;
   for(let j=0;j<7;j++)for(let i=0;i<7;i++){
    const p=((y*7+j)*672+x*7+i)*4;
    r+=data[p];g+=data[p+1];b+=data[p+2];
   }
   const k=(y*96+x)*4;
   small[k]=r/49;small[k+1]=g/49;small[k+2]=b/49;
  }
  return small;
 }
 const canvas=new OffscreenCanvas(96,128),small=canvas.getContext('2d');
 const src=new OffscreenCanvas(672,896);
 src.getContext('2d').putImageData(new ImageData(data,672,896),0,0);
 small.imageSmoothingQuality='high';
 small.drawImage(src,0,0,96,128);
 return small.getImageData(0,0,96,128).data;
}
self.onmessage=async({data:{game,pixels,width,height,points}})=>{
 try{
  const data=rectify(pixels,width,height,points,672,896);
  const query=signature(downsample(data));
  let hits=[];
  try{
   index??=await fetch(new URL(game+'.bin',import.meta.url)).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()});
   hits=nearest(index,query,game);
  }catch{index=null}
  self.postMessage({hits,data},[data.buffer]);
 }catch{self.postMessage({hits:[]})}
};
