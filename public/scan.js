function scanCodes(text, game) {
  const value=text.toUpperCase().replace(/[‐‑‒–—−ー]/g,'-');
  if(game==='onepiece'){
    const digits=part=>part.replace(/[OISBLR:]/g,letter=>({O:'0',I:'1',S:'5',B:'8',L:'1',R:'1',':':'1'})[letter]);
    // Rarity and block marks can be recognised as extra characters joined to the number.
    const matches=value.matchAll(/\b(?:(OP|EB|PRB|ST|SD)\s*([0-9OISBL]{2})|(P))\s*[-–—]\s*([0-9OISBLR:][0-9OISBL]{2})/g);
    const promos=[...value.matchAll(/\bP\s*[-.:]?\s*([0-9OISBL]{3})(?!\d)/g)].map(([,number])=>scanCodeKey('P-'+digits(number)));
    return [...new Set([...promos,...[...matches].map(([,prefix,set,promo,number])=>scanCodeKey(`${promo || prefix+digits(set)}-${digits(number)}`))])];
  }
  const pattern=/\b(?:[A-Z]{0,4}\d{1,4}|[A-Z]{1,4}\d{0,3})\s*\/\s*(?:[A-Z]{0,4}\d{1,4}|[A-Z]{1,4}\d{0,3})\b/g;
  const promos=value.match(/\b(?:SWSH|SM|XY|BW|DP|HGSS|SVP|SV|MEP|PR-SV|PR-SW)\s*[- ]?\s*\d{1,4}\b|\b\d{1,4}\s*\/\s*(?:S|SM|XY|SV|M|BW)\s*-\s*P\b/g)||[];
  return [...new Set([...(value.match(pattern)||[]),...promos].map(scanCodeKey))];
}
function scanCodeKey(value) {
  return String(value??'').toUpperCase().replace(/^(SWSH|SM|XY|BW|DP|HGSS|SVP|SV|MEP)\s*-?\s*0*(?=\d)/,'$1').replace(/\s/g,'').replace(/[–—]/g,'-').replace(/\b0+(?=\d)/g,'');
}
function scanMatches(cards, text, game, number) {
  const codes=new Set(scanCodes(text,game));
  const clean=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const words=clean(text), haystack=' '+words+' ';
  const results=[];
  if(words.length<2)return results;
  for(const card of cards) {
    const printed=scanCodeKey(number(card));
    const name=clean(card.name);
    const exact=codes.has(printed)||game==='pokemon'&&[card.code,card.printedNumber,...(card.codes||[])].some(code=>code&&codes.has(scanCodeKey(code)));
    const named=name.length>=3 && haystack.includes(' '+name+' ');
    if(exact || named)results.push({card,rank:(exact?4:0)+(named?2:0)+(!card.isAlternative?1:0)});
  }
  const priority=codes.size && results.some(result=>result.rank>=4);
  const sorted=results.sort((a,b)=>b.rank-a.rank);
  if(!priority)return sorted.slice(0,20).map(result=>result.card);
  const exact=sorted.filter(result=>result.rank>=4).slice(0,16);
  const byName=sorted.filter(result=>result.rank<4).slice(0,4);
  return [...exact,...byName].map(result=>result.card);
}

async function recognizeCardImage(file, game, createClient) {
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

function bindScanner(document, catalog) {
  const dialog=document.getElementById('scan-dialog'), status=document.getElementById('scan-status');
  const results=document.getElementById('scan-results');
  let job=0, game, worker;
  const dispose = promise => { promise?.then(ocr=>ocr.destroy()).catch(()=>{}); };
  function getWorker() {
    return worker ||= import('./scan/lib.js').then(async ({OCRClient})=>{
      const base=new URL('./scan/',location.href);
      const ocr=new OCRClient({workerURL:new URL('tesseract-worker.js',base).href});
      try { await ocr.loadModel(new URL('eng.traineddata',base).href); return ocr; }
      catch(error) { await ocr.destroy(); throw error; }
    });
  }
  function reset() { job++; results.replaceChildren(); status.textContent=''; dispose(worker); worker=undefined; }
  async function search(text, request) {
    status.textContent='Ricerca nel catalogo…';
    const cards=await catalog.load(game);
    if(request!==job || !dialog.open)return;
    const matches=scanMatches(cards,text,game,catalog.number);
    status.textContent=matches.length?'Seleziona la stampa che corrisponde alla tua carta.':'Nessun risultato. Riprova con una foto in cui il codice sia leggibile.';
    for(const card of matches) {
      const row=document.createElement('li'), button=document.createElement('button'), image=document.createElement('img'), label=document.createElement('span');
      button.type='button';
      image.loading='lazy'; image.src=card.image; image.alt='';
      label.dataset.noI18n='';
      label.textContent=[card.name,catalog.number(card),card.variantLabel || card.setName].filter(Boolean).join(' · ');
      button.append(image,label); row.append(button); results.append(row);
      button.addEventListener('click',()=>catalog.open(card));
    }
  }
  function updateScanTitle() {
    const title = document.getElementById('scan-title');
    const label = document.getElementById('scan-game');
    const template = 'Scansiona una carta {game}';
    const [before,after] = (globalThis.TCG_I18N?.t(template) || template).split('{game}');
    label.textContent = game === 'pokemon' ? 'Pokémon' : 'One Piece';
    title.replaceChildren(before,label,after);
  }
  document.addEventListener('tcg:language-change', () => {
    if (dialog.open) updateScanTitle();
  });
  for(const button of document.querySelectorAll('[data-open-scan]'))button.addEventListener('click',()=>{
    document.getElementById('site-menu').open=false;
    document.getElementById('game-picker').open=false;
    if(dialog.open)return;
    game=catalog.game();
    updateScanTitle();
    dialog.showModal();
  });
  dialog.addEventListener('close',reset);
  for(const id of ['scan-camera','scan-image'])document.getElementById(id).addEventListener('change',async event=>{
    const input=event.currentTarget,file=input.files[0];
    input.value='';
    if(!file)return;
    const request=++job, oldWorker=worker;
    worker=undefined;
    dispose(oldWorker);
    results.replaceChildren();
    if(file.size > 25 * 1024 * 1024 || (file.type && !/^image\/(jpeg|png|webp|avif|heic|heif|bmp|gif)$/i.test(file.type))) {
      status.textContent='Scegli una foto in formato compatibile fino a 25 MB.';
      return;
    }
    status.textContent='Lettura della foto…';
    try{
      const text=await recognizeCardImage(file,game,()=>{
        if(request!==job || !dialog.open)throw new Error('Scan chiuso');
        return getWorker();
      });
      if(request!==job || !dialog.open)return;
      await search(text,request).catch(()=>{if(request===job)status.textContent='Catalogo non disponibile. Riprova.';});
    }catch{if(request===job)status.textContent='Impossibile leggere la foto. Riprova con un’altra foto.';}
  });
}
if(typeof document!=='undefined')bindScanner(document,globalThis.TCG_SCAN_CATALOG);
