// Same document format in file mode and on the development server.
(function(root){
  const block=/<script id="review-notes" type="application\/json">([\s\S]*?)<\/script>/;
  function append(html,entry){
    const found=html.match(block);
    if(!found||!html.includes('id="local-observations"'))throw Error('Report non valido');
    const notes=JSON.parse(found[1]);
    const key=['index',entry.game,entry.code,entry.cardId,entry.productId,entry.language,entry.id].join('|');
    notes[key]=entry.text;
    return html.replace(block,()=>'<script id="review-notes" type="application/json">'+JSON.stringify(notes,null,2).replaceAll('<','\\u003c')+'</script>');
  }
  let handle;
  async function send(entry){
    if(location.protocol!=='file:'){
      const r=await fetch('/__local-note',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(entry)});
      if(!r.ok)throw Error('Report non disponibile');
      return;
    }
    if(!root.showOpenFilePicker)throw Error('Usa npm run dev');
    try{
      if(!handle)[handle]=await root.showOpenFilePicker({types:[{description:'Carte da verificare',accept:{'text/html':['.html']}}]});
      if(await handle.requestPermission({mode:'readwrite'})!=='granted')throw Error('Permesso mancante');
      const file=await handle.getFile(),updated=append(await file.text(),entry);
      const stream=await handle.createWritable();await stream.write(updated);await stream.close();
    }catch(error){handle=null;throw error}
  }
  root.ATLAS_LOCAL={append,send,active:typeof location!=='undefined'&&(location.protocol==='file:'||['localhost','127.0.0.1','[::1]'].includes(location.hostname))};
})(globalThis);
