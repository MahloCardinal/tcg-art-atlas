function mergeLibraries(base, local, remote) {
  const original = new Map(base.lists.map(list => [list.id,list]));
  const edited = new Map(local.lists.map(list => [list.id,list]));
  const deleted = new Set(base.lists.filter(list => !edited.has(list.id)).map(list => list.id));
  const guestImports={...remote.guestImports};
  for(const [id,seen] of Object.entries(local.guestImports||{})){
    guestImports[id]=[...new Set([...(guestImports[id]||[]),...seen])];
  }
  const mergeList = other => {
    const mine = edited.get(other.id), before = original.get(other.id);
    if(!mine)return other;
    if(!before && other.id.startsWith('guest-')){
      // A concurrent first import wins for existing cards and all list settings.
      const known=new Set([...other.favorites,...(remote.guestImports?.[other.id]||[])]);
      const additions=mine.favorites.filter(id=>!known.has(id));
      if(!additions.length)return other;
      return addUnseenGuestCards(other,mine,additions);
    }
    const imported=new Set(local.guestImports?.[other.id]||[]);
    for(const id of base.guestImports?.[other.id]||[])imported.delete(id);
    const protectedIds=new Set([...(remote.guestImports?.[other.id]||[]),...other.favorites].filter(id=>imported.has(id)));
    const favorites = new Set(other.favorites);
    const originalIds = new Set(before?.favorites), localIds = new Set(mine.favorites);
    for (const id of originalIds) if (!localIds.has(id)) favorites.delete(id);
    for (const id of localIds) if (!originalIds.has(id) && !protectedIds.has(id)) favorites.add(id);
    // Apply intentional local reordering while retaining remote additions and deletions.
    const common=mine.favorites.filter(id=>originalIds.has(id));
    const prior=(before?.favorites||[]).filter(id=>localIds.has(id));
    if(common.some((id,i)=>prior[i]!==id)){
      const order=mine.favorites.filter(id=>favorites.has(id));
      for(const id of favorites)if(!localIds.has(id))order.push(id);
      favorites.clear();
      for(const id of order)favorites.add(id);
    }
    const notes = {...other.notes};
    for (const key of new Set([...Object.keys(before?.notes || {}),...Object.keys(mine.notes)])) {
      if (mine.notes[key] === before?.notes[key]) continue;
      if (Object.hasOwn(mine.notes,key)) notes[key] = mine.notes[key]; else delete notes[key];
    }
    const personal=mine.kind==='collection'||other.kind==='collection',purchases={...other.purchases};
    if(personal)for(const id of favorites){if(protectedIds.has(id))continue;if(mine.purchases?.[id]!==before?.purchases?.[id])purchases[id]=mine.purchases?.[id]??1;else purchases[id]??=1;}
    const prints={...other.prints};
    if(personal)for(const id of favorites){if(protectedIds.has(id))continue;if(mine.prints?.[id] && JSON.stringify(mine.prints[id])!==JSON.stringify(before?.prints?.[id]))prints[id]=mine.prints[id];}
    const renamed = !before || mine.name !== before.name || mine.customName !== before.customName;
    const label = renamed ? mine : other;
    // Merge independent edits to pockets on different devices.
    let binder=other.binder;
    if(mine.binder){
      binder={...binder,slots:{},pages:{}};
      for(const field of ['size','compact','color']){
        if(!other.binder || mine.binder[field]!==before?.binder?.[field])binder[field]=mine.binder[field];
      }
      for(const size of [2,3]){
        const original=before?.binder?.slots?.[size]||{},local=mine.binder.slots?.[size]||{};
        const merged={...other.binder?.slots?.[size]};
        for(const pos of new Set([...Object.keys(original),...Object.keys(local)])){
          if(original[pos]===local[pos])continue;
          if(local[pos])merged[pos]=local[pos];else delete merged[pos];
        }
        binder.slots[size]=merged;
        const previous=before?.binder?.pages?.[size]||1;
        const here=mine.binder.pages?.[size]||1,there=other.binder?.pages?.[size]||1;
        binder.pages[size]=here===previous?there:there===previous?here:Math.max(here,there);
      }
    }
    return {...other,...(binder?{binder}:{}),...(personal?{prints}:{}),name:label.name,...(label.customName ? {customName:true} : {}),favorites:[...favorites],notes,...(personal?{kind:'collection',purchases:Object.fromEntries([...favorites].map(id=>[id,purchases[id]??1]))}:{})};
  };
  const remoteIds = new Set(remote.lists.map(list => list.id));
  const added=[];
  for(const list of local.lists){
    if(original.has(list.id)||remoteIds.has(list.id)||remote.guestImports?.[list.id])continue;
    if(local.guestImports?.[list.id]){
      const name=guestCopyName([...remote.lists,...added],list);
      added.push({...list,name});
    }else added.push(list);
  }
  const lists = [...added,...remote.lists.filter(list => !deleted.has(list.id)).map(mergeList)];
  if (!lists.length) lists.push({id:'preferiti',name:'Preferiti',favorites:[],notes:{}});
  const currency=local.currency!==base.currency?local.currency:remote.currency;
  const preferred = local.defaultListId !== base.defaultListId ? local.defaultListId : remote.defaultListId;
  const preferredCollection = local.defaultCollectionId !== base.defaultCollectionId ? local.defaultCollectionId : remote.defaultCollectionId;
  const updatedPreferences = (local.preferences?.savedAt || 0) > (base.preferences?.savedAt || 0);
  const preferences = updatedPreferences && local.preferences.savedAt >= (remote.preferences?.savedAt || 0) ? local.preferences : remote.preferences;
  return {schemaVersion:2,listOrder:'newest-first',lists,...(Object.keys(guestImports).length?{guestImports}:{}),defaultListId:lists.some(list => list.kind!=='collection' && list.id===preferred) ? preferred : null,
    defaultCollectionId:lists.some(list=>list.kind==='collection' && list.id===preferredCollection) ? preferredCollection : null,
    ...(currency?{currency}:{}),...(preferences ? {preferences} : {})
  };
}

function libraryChunks(library) {
  const text = JSON.stringify(library);
  if (new TextEncoder().encode(text).length > 8_000_000) throw new Error('Liste troppo grandi per la sincronizzazione. Esporta un backup.');
  const chunks = [];
  for (let offset = 0; offset < text.length;) {
    let end = Math.min(offset + 64000,text.length);
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end-1])) end--;
    chunks.push(text.slice(offset,end)); offset = end;
  }
  return chunks;
}

function readLibraryDocuments(documents) {
  const meta = documents.get('metadata');
  if (!meta) return null;
  if (meta.schemaVersion !== 1 || !Number.isInteger(meta.count) || meta.count < 1 || meta.count > 250) throw new Error('Preferiti online non validi.');
  const parts = Array.from({length:meta.count},(_,index) => documents.get(`chunk_${index}`));
  if (parts.some(part => !part || part.revision !== meta.revision || typeof part.payload !== 'string')) throw new Error('Preferiti online incompleti. Riprova.');
  return JSON.parse(parts.map(part => part.payload).join(''));
}

function firestoreLibraryAdapter(sdk, database, uid, validate) {
  const folder = sdk.collection(database,'users',uid,'favorites');
  const reference = id => sdk.doc(folder,id);
  const decode = snapshot => {
    const value = readLibraryDocuments(new Map(snapshot.docs.map(doc => [doc.id,doc.data()])));
    return value ? validate(value) : null;
  };
  return {
    async read() { return decode(await sdk.getDocsFromServer(folder)); },
    watch(onValue,onError) {
      return sdk.onSnapshot(folder,{includeMetadataChanges:true},snapshot => {
        if (snapshot.metadata.hasPendingWrites || (snapshot.empty && snapshot.metadata.fromCache)) return;
        try {
          onValue(decode(snapshot),!snapshot.metadata.fromCache);
        } catch(error) { onError(error); }
      },onError);
    },
    async save(local, base) {
      return sdk.runTransaction(database,async transaction => {
        const meta = await transaction.get(reference('metadata'));
        const documents = new Map();
        if (meta.exists()) {
          const data = meta.data(); documents.set('metadata',data);
          if (!Number.isInteger(data.count) || data.count < 1 || data.count > 250) throw new Error('Preferiti online non validi.');
          const parts = await Promise.all(Array.from({length:data.count},(_,index) => transaction.get(reference(`chunk_${index}`))));
          parts.forEach(part => { if (part.exists()) documents.set(part.id,part.data()); });
        }
        const remote = readLibraryDocuments(documents);
        const library = validate(remote ? mergeLibraries(base,local,validate(remote)) : local);
        const parts = libraryChunks(library), revision = crypto.randomUUID();
        transaction.set(reference('metadata'),{schemaVersion:1,count:parts.length,revision});
        parts.forEach((payload,index) => transaction.set(reference(`chunk_${index}`),{payload,revision}));
        for (let index = parts.length; index < (documents.get('metadata')?.count || 0); index++) transaction.delete(reference(`chunk_${index}`));
        return library;
      });
    },
  };
}

class AccountLibraries {
  constructor({storage,guestKey,empty,validate,onChange,onStatus = () => {}}) {
    Object.assign(this,{storage,guestKey,empty,validate,onChange,onStatus});
    this.scope = null;
  }
  key(uid) { return uid ? `${this.guestKey}.account.${uid}` : this.guestKey; }
  cache(scope) {
    try {
      this.storage.setItem(this.key(scope.uid),JSON.stringify(scope.value));
      if (scope.uid) this.storage.setItem(this.key(scope.uid)+'.sync',JSON.stringify({base:scope.base,pending:scope.pending}));
      scope.cacheFailed = false;
    } catch { scope.cacheFailed = true; this.onStatus('Memoria locale non disponibile. Esporta un backup delle liste.'); }
  }
  async switchAccount(uid,connect) {
    if (this.scope?.uid === uid) return;
    this.scope?.stop?.();
    const key = this.key(uid);
    let value = this.empty(), base = this.empty(), pending = false, cached = false;
    try {
      const saved = this.storage.getItem(key);
      if (saved) { value = this.validate(JSON.parse(saved)); cached = true; }
      const sync = JSON.parse(this.storage.getItem(key+'.sync') || 'null');
      if (sync?.base) base = this.validate(sync.base);
      pending = !!sync?.pending;
    } catch {}
    const scope = {uid,value,base,pending,ready:!uid || cached,writing:false,connect};
    this.scope = scope;
    this.onChange(value,{uid,loading:!!uid && !cached});
    this.onStatus(uid ? 'Caricamento delle liste dell’account…' : '');
    if (!uid) return;
    try {
      scope.adapter = await connect();
      if (this.scope !== scope) return;
      scope.stop = scope.adapter.watch((remote,fromServer=true) => {
        if (this.scope !== scope || scope.deleting) return;
        if (scope.writing) { scope.refresh = true; return; }
        this.receive(scope,remote,fromServer);
      },error => this.failed(scope,error));
    } catch(error) { this.failed(scope,error); }
  }
  receive(scope,remote,fromServer=true) {
    if (this.scope !== scope) return;
    const server = remote ? this.validate(remote) : this.empty();
    scope.value = scope.pending ? this.validate(mergeLibraries(scope.base,scope.value,server)) : server;
    scope.base = server; scope.ready = true;
    this.cache(scope);
    this.onChange(scope.value,{uid:scope.uid,loading:false,fromServer}); if (!scope.cacheFailed) this.onStatus('');
    if (scope.pending) this.flush(scope);
  }
  failed(scope,error) {
    if (this.scope !== scope) return;
    scope.ready = true;
    this.onChange(scope.value,{uid:scope.uid,loading:false});
    this.onStatus(scope.cacheFailed ? 'Salvataggio non disponibile. Esporta un backup prima di chiudere.' : 'Sincronizzazione non disponibile. Le modifiche restano salvate su questo dispositivo.');
  }
  save(value) {
    const scope = this.scope;
    if (!scope || !scope.ready || scope.deleting) throw new Error('Attendi il caricamento delle liste dell’account.');
    scope.value = this.validate(value); scope.pending = !!scope.uid;
    this.cache(scope);
    if (scope.uid) this.flush(scope);
  }
  retry() {
    const scope = this.scope;
    if (!scope?.uid) return;
    if (scope.adapter) return this.flush();
    this.scope = null;
    return this.switchAccount(scope.uid,scope.connect);
  }
  async deleteAccount(uid,deleteLists,deleteIdentity) {
    const scope=this.scope;
    if (scope?.uid!==uid || !scope.ready || scope.writing || scope.deleting) throw new Error('Attendi la sincronizzazione delle liste e riprova.');
    scope.deleting=true;
    try {
      await deleteLists();
      scope.pending=false;
      scope.value=scope.base=this.empty();
      try {
        this.storage.removeItem(this.key(uid));
        this.storage.removeItem(this.key(uid)+'.sync');
      } catch {}
      if(this.scope===scope)this.onChange(scope.value,{uid,loading:false});
      await deleteIdentity();
    } finally { scope.deleting=false; }
  }
  async flush(scope = this.scope) {
    if (!scope?.uid || !scope.adapter || scope.writing || scope.deleting || !scope.ready || !scope.pending || this.scope !== scope) return;
    scope.writing = true;
    try {
      while (scope.pending && this.scope === scope) {
        const sent = scope.value, saved = await scope.adapter.save(sent,scope.base);
        const unchanged = JSON.stringify(scope.value) === JSON.stringify(sent);
        scope.value = unchanged ? saved : this.validate(mergeLibraries(sent,scope.value,saved));
        scope.base = saved; scope.pending = !unchanged;
        this.cache(scope);
        if (this.scope === scope) { this.onChange(scope.value,{uid:scope.uid,loading:false}); if (!scope.cacheFailed) this.onStatus(''); }
      }
    } catch(error) { this.failed(scope,error); }
    finally {
      scope.writing = false;
      if (scope.refresh && this.scope === scope && scope.adapter.read) {
        scope.refresh = false;
        try { this.receive(scope,await scope.adapter.read()); } catch(error) { this.failed(scope,error); }
      }
    }
  }
}

globalThis.TCG_LIBRARIES = {AccountLibraries,mergeLibraries,libraryChunks,readLibraryDocuments,firestoreLibraryAdapter};
