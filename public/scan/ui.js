import {corners,visualCandidates} from './features.js';
async function recognizeCardImage(file, game, createClient, scanCodes) {
  const bitmap=await createImageBitmap(file);
  let ocr;
  try {
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ocr=await createClient();
    const recognize=async (left,top,width,height,limit)=>{
      const scale=Math.min(3,limit/Math.max(width,height));
      canvas.width=Math.max(1,Math.round(width*scale));
      canvas.height=Math.max(1,Math.round(height*scale));
      ctx.drawImage(bitmap,left,top,width,height,0,0,canvas.width,canvas.height);
      await ocr.loadImage(ctx.getImageData(0,0,canvas.width,canvas.height));
      return ocr.getText();
    };
    const full=await recognize(0,0,bitmap.width,bitmap.height,1500);
    if(scanCodes(full,game).length)return full;
    const bottom=Math.floor(bitmap.height*.84);
    const left=game==='onepiece'?Math.floor(bitmap.width*.48):0;
    const width=bitmap.width-left;
    return full+'\n'+await recognize(left,bottom,width,bitmap.height-bottom,1200);
  } finally { bitmap.close(); }
}

export function resultLabel(c,number,language){
 const origin=c.printOrigin||c.setName||c.setId;
 if(c.code==='DON!!'||c.category==='DON!!'){
  const set=/^DON[! ]*$/i.test(origin)?c.setId:origin;
  return [c.name,set].filter((v,i,a)=>v&&a.indexOf(v)===i).join(' · ');
 }
 return [c.name,number,origin,...(c.variantLabel||'').split(' · '),language?.toUpperCase()]
  .filter((v,i,a)=>v&&a.indexOf(v)===i).join(' · ');
}

export function scanner(dialog,catalog,{scanCodes,scanMatches,scanCodeKey}){
 const $=selector=>dialog.querySelector(selector);
 const preview=$('#scan-preview'),frame=$('#scan-frame'),video=$('video'),canvas=$('canvas');
 const capture=$('#scan-capture'),read=$('#scan-read'),rotate=$('#scan-rotate');
 const status=$('#scan-status'),results=$('#scan-results');
 let game,job=0,points,worker,workerGame,idleTimer,ocr,cancel;
 const handles=Array.from({length:4},(_,i)=>{
  const el=document.createElement('div');
  el.className='scan-corner';
  el.onpointerdown=e=>el.setPointerCapture(e.pointerId);
  el.onpointermove=e=>{
   if(!el.hasPointerCapture(e.pointerId)||read.disabled)return;
   const box=frame.getBoundingClientRect(),clip=x=>Math.max(0,Math.min(1,x));
   const next=points.slice();
   next[i]={x:clip((e.clientX-box.left)/box.width),y:clip((e.clientY-box.top)/box.height)};
   if(next.every((a,j)=>{
    const b=next[(j+1)%4],c=next[(j+2)%4];
    return (b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)>.025;
   })){points=next;draw()}
  };
  frame.append(el);
  return el;
 });
 function draw(){
  $('polygon').setAttribute('points',points.map(p=>[p.x*100,p.y*100].join(',')).join(' '));
  handles.forEach((el,i)=>Object.assign(el.style,{left:points[i].x*100+'%',top:points[i].y*100+'%'}));
 }
 function stop(){
  video.srcObject?.getTracks().forEach(t=>t.stop());
  video.srcObject=null;
 }
 function reset(){
  job++;stop();cancel?.();
  clearTimeout(idleTimer);
  if(worker)idleTimer=setTimeout(()=>{worker?.terminate();worker=null},90000);
  ocr?.then(c=>c.destroy()).catch(()=>{});ocr=null;
  canvas.width=canvas.height=0;
  preview.hidden=true;video.hidden=true;
  results.replaceChildren();status.textContent='';
  read.disabled=rotate.disabled=false;
 }
 function show(live){
  preview.hidden=false;video.hidden=!live;canvas.hidden=live;
  capture.hidden=!live;read.hidden=rotate.hidden=$('#scan-hint').hidden=live;
  for(const el of handles)el.hidden=live;
  if(live){
   points=[{x:.08,y:.06},{x:.92,y:.06},{x:.92,y:.94},{x:.08,y:.94}];
  }else{
   const small=document.createElement('canvas'),scale=320/Math.max(canvas.width,canvas.height);
   small.width=Math.max(1,Math.round(canvas.width*scale));small.height=Math.max(1,Math.round(canvas.height*scale));
   const ctx=small.getContext('2d');
   ctx.drawImage(canvas,0,0,small.width,small.height);
   points=corners(ctx.getImageData(0,0,small.width,small.height));
  }
  draw();
 }
 function paint(src,w,h){
  const scale=Math.min(1,1600/Math.max(w,h));
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  canvas.getContext('2d',{willReadFrequently:true}).drawImage(src,0,0,canvas.width,canvas.height);
  show(false);
 }
 async function camera(selected){
  reset();game=selected;const id=job;
  try{
   const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:1920}}});
   if(id!==job){stream.getTracks().forEach(t=>t.stop());return}
   video.srcObject=stream;show(true);await video.play();
  }catch{if(id===job){reset();$('#scan-camera').click()}}
 }
 capture.onclick=()=>{
  const w=video.videoWidth,h=video.videoHeight;
  if(!w||!h)return;
  const ratio=.75,cw=Math.min(w,h*ratio),ch=cw/ratio;
  canvas.width=Math.round(cw);canvas.height=Math.round(ch);
  canvas.getContext('2d',{willReadFrequently:true}).drawImage(video,(w-cw)/2,(h-ch)/2,cw,ch,0,0,canvas.width,canvas.height);
  const guide=points;
  stop();show(false);
  points=guide;draw();
 };
 async function photo(file,selected){
  reset();game=selected;const id=job;
  if(file.size>25*1024*1024||file.type&&!/^image\/(jpeg|png|webp|avif|heic|heif|bmp|gif)$/i.test(file.type)){
   status.textContent='Scegli una foto in formato compatibile fino a 25 MB.';return;
  }
  const bitmap=await createImageBitmap(file);
  try{if(id===job)paint(bitmap,bitmap.width,bitmap.height)}finally{bitmap.close()}
 }
 rotate.onclick=()=>{
  const tmp=document.createElement('canvas');
  tmp.width=canvas.height;tmp.height=canvas.width;
  const ctx=tmp.getContext('2d');
  ctx.translate(tmp.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(canvas,0,0);
  paint(tmp,tmp.width,tmp.height);
 };
 function compare(){
  if(!globalThis.Worker||location.protocol==='file:')return Promise.resolve({hits:[]});
  return new Promise(resolve=>{
   const {width,height}=canvas,pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
   const timer=setTimeout(()=>cancel?.(),20000);
   const finish=data=>{clearTimeout(timer);cancel=null;resolve(data)};
   cancel=()=>{worker?.terminate();worker=null;finish({hits:[]})};
   try{
    clearTimeout(idleTimer);
    if(workerGame!==game){worker?.terminate();worker=null;workerGame=game}
    worker??=new Worker(new URL('./match.js',import.meta.url),{type:'module'});
    worker.onmessage=e=>finish(e.data);
    worker.onerror=cancel;
    worker.postMessage({game,pixels,width,height,points},[pixels.buffer]);
   }catch{cancel()}
  });
 }
 async function client(){
  const {OCRClient}=await import('./lib.js');
  const c=new OCRClient({workerURL:new URL('./tesseract-worker.js',import.meta.url).href});
  try{await c.loadModel(new URL('./eng.traineddata',import.meta.url).href);return c}
  catch(e){c.destroy();throw e}
 }
 function open(row){
  dialog.close();
  catalog.open(row.card,row.language);
 }
 read.onclick=async()=>{
  const id=++job;
  read.disabled=rotate.disabled=true;
  results.replaceChildren();status.textContent='Lettura della foto…';
  try{
   const [{hits,data},cards]=await Promise.all([compare(),catalog.load(game)]);
   if(id!==job)return;
   const visual=visualCandidates(cards,hits);
   const best=visual[0]?.score||0;
   if(best>.94&&best-(visual[1]?.score||0)>.12){open(visual[0]);return}
   let text='';
   if(best<.88){
    let source=canvas;
    if(data){
     source=document.createElement('canvas');source.width=672;source.height=896;
     source.getContext('2d').putImageData(new ImageData(data,672,896),0,0);
    }
    try{text=await recognizeCardImage(source,game,()=>{if(id!==job)throw Error();return ocr??=client()},scanCodes)}
    catch{if(id===job)ocr=null}
   }
   if(id!==job)return;
   const codes=new Set(scanCodes(text,game));
   const exact=c=>[catalog.number(c),c.code,...(c.codes||[])].some(n=>n&&codes.has(scanCodeKey(n)));
   const rows=visual.filter(r=>r.score>=best-.20||exact(r.card))
    .map(r=>({...r,rank:r.score+(exact(r.card) ? .28 : 0)}));
   for(const c of scanMatches(cards,text,game,catalog.number)){
    if(!rows.some(r=>r.card.id===c.id))rows.push({card:c,image:c.image,language:c.imageLanguage,rank:exact(c) ? .72 : .46});
   }
   rows.sort((a,b)=>b.rank-a.rank);
   status.textContent=rows.length?'Seleziona la stampa che corrisponde alla tua carta.':'Nessun risultato. Riprova con una foto in cui il codice sia leggibile.';
   for(const row of rows.slice(0,16)){
    const c=row.card,li=document.createElement('li'),button=document.createElement('button'),img=document.createElement('img'),label=document.createElement('span');
    img.src=row.image;img.loading='lazy';img.alt='';label.dataset.noI18n='';
    label.textContent=resultLabel(c,catalog.number(c),row.language);
    button.append(img,label);li.append(button);results.append(li);button.onclick=()=>open(row);
   }
   if(rows.length)results.firstElementChild.scrollIntoView({block:'nearest'});
  }catch{if(id===job)status.textContent='Catalogo non disponibile. Riprova.'}
  finally{if(id===job)read.disabled=rotate.disabled=false}
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&video.srcObject)reset()});
 return {reset,camera,photo};
}
