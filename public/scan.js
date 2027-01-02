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


function bindScanner(document,catalog){
  const dialog=document.getElementById('scan-dialog');
  const title=document.getElementById('scan-title');
  const label=document.getElementById('scan-game');
  const games=document.getElementById('scan-games');
  const tools=document.getElementById('scan-tools');
  const status=document.getElementById('scan-status');
  let game,controller,session=0;
  function updateScanTitle() {
    if(!game){
      const question='Quale gioco vuoi scansionare?';
      title.textContent=globalThis.TCG_I18N?.t(question) || question;
      return;
    }
    const template = 'Scansiona una carta {game}';
    const [before,after] = (globalThis.TCG_I18N?.t(template) || template).split('{game}');
    label.textContent = game === 'pokemon' ? 'Pokémon' : 'One Piece';
    title.replaceChildren(before,label,after);
  }
  document.addEventListener('tcg:language-change', () => {
    if (dialog.open) updateScanTitle();
  });
  function selectGame(selected){
    session++;
    controller?.reset();
    status.textContent='';
    game=selected;
    games.hidden=!!game;
    tools.hidden=!game;
    updateScanTitle();
    dialog.scrollTop=0;
  }
  for(const button of document.querySelectorAll('[data-open-scan]'))button.addEventListener('click',()=>{
    if(dialog.open)return;
    document.getElementById('site-menu').open=false;
    selectGame(null);
    dialog.showModal();
    games.querySelector('button').focus();
  });
  for(const button of games.querySelectorAll('[data-scan-for]'))button.addEventListener('click',()=>{
    selectGame(button.dataset.scanFor);
    document.getElementById('scan-live').focus();
  });
  document.getElementById('scan-change-game').addEventListener('click',()=>{
    const previous=game;
    selectGame(null);
    games.querySelector('[data-scan-for="'+previous+'"]').focus();
  });

  async function start(file){
    if(!dialog.open || !game)return;
    const active=session;
    try{
      const {scanner}=await import('./scan/ui.js');
      if(!dialog.open||session!==active)return;
      controller ||= scanner(dialog,catalog,{scanCodes,scanMatches,scanCodeKey});
      if(file)await controller.photo(file,game);
      else await controller.camera(game);
    }catch{if(dialog.open && session===active)status.textContent='Impossibile leggere la foto. Riprova con un’altra foto.'}
  }
  dialog.addEventListener('close',()=>{if(!dialog.open)selectGame(null)});
  document.getElementById('scan-live').addEventListener('click',()=>{
    if(!navigator.mediaDevices?.getUserMedia)document.getElementById('scan-camera').click();
    else start();
  });
  for(const id of ['scan-camera','scan-image'])document.getElementById(id).addEventListener('change',event=>{
    const file=event.target.files?.[0];
    event.target.value='';
    if(file)start(file);
  });
}
if(typeof document!=='undefined')bindScanner(document,globalThis.TCG_SCAN_CATALOG);
