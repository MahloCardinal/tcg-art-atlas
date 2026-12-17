// Inlined in the standalone report. No server or network request is needed.
export function readNotes(html){
  const block=html.match(/<script id="review-notes" type="application\/json">([\s\S]*?)<\/script>/);
  if(!block)return {};
  const data=JSON.parse(block[1]);
  if(!data||Array.isArray(data)||Object.values(data).some(x=>typeof x!=='string'))throw Error('Commenti non validi');
  return data;
}

export function startNotes(){
  const el=id=>document.getElementById(id);
  const payload=el('review-notes');
  const notes=JSON.parse(payload.textContent);
  const storage='atlas-draft:'+location.pathname;
  const message=el('save-status');
  const fields=[...document.querySelectorAll('textarea[data-note]')];
  let handle,dirty=false;
  try{
    const draft=JSON.parse(localStorage.getItem(storage));
    if(draft&&Object.keys(draft).length){
      Object.assign(notes,draft);
      dirty=true;
      message.textContent='Bozze locali recuperate. Salva nel file per condividerle.';
    }
  }catch{}
  const initial=JSON.parse(payload.textContent);
  const active=new Set(fields.map(f=>f.dataset.note));
  const detached=Object.keys(notes).filter(k=>!active.has(k)&&notes[k]);
  if(detached.length){
    const area=el('other-notes');
    area.hidden=false;
    for(const key of detached){
      const label=document.createElement('label'),field=document.createElement('textarea');
      field.dataset.note=key;
      const local=key.startsWith('index|');
      label.textContent=local?key.split('|').slice(1,-1).join(' · '):key;
      label.append(field);
      (local?el('local-observations'):area).append(label);
      fields.push(field);
    }
  }
  for(const field of fields){
    const key=field.dataset.note;
    field.value=notes[key]||'';
    field.oninput=()=>{
      notes[key]=field.value;
      dirty=true;
      try{
        const changes=Object.fromEntries(Object.entries(notes).filter(([k,v])=>v!==(initial[k]||'')));
        localStorage.setItem(storage,JSON.stringify(changes));
        message.textContent='Bozza locale. Salva il file per far leggere i commenti.';
      }catch{message.textContent='Salva il file prima di uscire. Archivio locale non disponibile.'}
    };
  }
  window.addEventListener('beforeunload',event=>{
    if(dirty){event.preventDefault();event.returnValue=true;}
  });
  const button=el('save-html');
  button.onclick=async()=>{
    button.disabled=true;
    const filename='cardmarket-da-verificare.html';
    const saved=Object.fromEntries(Object.entries(notes).filter(([,v])=>v.trim()));
    const snapshot=JSON.stringify(saved,null,2);
    try{
      if(window.showSaveFilePicker&&!handle){
        try{handle=await window.showSaveFilePicker({suggestedName:filename,types:[{description:'HTML',accept:{'text/html':['.html']}}]})}
        catch(e){if(e.name==='AbortError')return}
      }
      const copy=document.documentElement.cloneNode(true);
      copy.querySelector('#review-notes').textContent=snapshot.replaceAll('<','\\u003c');
      copy.querySelector('#save-html').disabled=false;
      copy.querySelector('#save-status').textContent='';
      copy.querySelector('#other-notes').replaceChildren();
      copy.querySelector('#local-observations').replaceChildren();
      copy.querySelector('#other-notes').hidden=true;
      for(const field of copy.querySelectorAll('textarea'))field.textContent='';
      const blob=new Blob(['<!doctype html>\n',copy.outerHTML],{type:'text/html;charset=utf-8'});
      if(handle){
        const previous=await (await handle.getFile()).text();
        if(previous){
          const block=previous.match(/<script id="review-notes" type="application\/json">([\s\S]*?)<\/script>/);
          if(!block)throw Error('File diverso dal report');
          for(const [key,value] of Object.entries(JSON.parse(block[1]))){
            if(key.startsWith('index|')&&!(key in notes))saved[key]=value;
          }
          copy.querySelector('#review-notes').textContent=JSON.stringify(saved,null,2).replaceAll('<','\\u003c');
        }
        const stream=await handle.createWritable();
        await stream.write('<!doctype html>\n'+copy.outerHTML);
        await stream.close();
        for(const k in initial)delete initial[k];
        Object.assign(initial,saved);
        message.textContent='File salvato.';
      }else{
        const a=document.createElement('a');
        a.href=URL.createObjectURL(blob);a.download=filename;a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),60000);
        message.textContent='Sostituisci il file in utility con la copia scaricata.';
      }
      dirty=fields.some(f=>f.value.trim()!==(saved[f.dataset.note]||'').trim());
      if(!dirty&&handle)try{localStorage.removeItem(storage)}catch{}
      if(dirty)message.textContent='Altre modifiche in attesa di salvataggio.';
    }catch{handle=null;message.textContent='Salvataggio non riuscito. Riprova scegliendo il file del progetto.'}
    finally{button.disabled=false}
  };
}
