// Card observations are private, immutable submissions stored in Firestore.
(() => {
  function createObservation(catalog, payload) {
    if (!payload || typeof payload.text !== 'string' || !payload.text.trim() || payload.text.length > 5000) throw new Error('Scrivi un’osservazione di massimo 5000 caratteri.');
    const card=catalog.cards.find(card=>card.id===payload.cardId);
    if (!card) throw new Error('Carta non presente nel catalogo.');
    const setId=payload.setId || card.setId;
    if (!(card.setIds || [card.setId]).includes(setId)) throw new Error('Espansione non associata alla carta.');
    const product=card.productVersions?.find(product=>(product.productId || product.setId)===payload.productId && product.setId===setId);
    if (!product) throw new Error('Prodotto non associato alla carta.');
    const productId=product.productId || setId;
    const images=card.imageVersions || [{language:card.imageLanguage,image:card.image}];
    const image=images.find(image=>image.language===payload.language && product.languages.includes(image.language));
    if (!image) throw new Error('Lingua non disponibile per questa versione.');
    const source=catalog.products?.find(product=>product.game===card.game && product.id===productId) || catalog.sets.find(set=>set.game===card.game && set.id===setId);
    const imagePath=image.image.slice(image.image.indexOf('cards/'));
    const id=payload.id || crypto.randomUUID();
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) throw new Error('Identificatore della segnalazione non valido.');
    return {schemaVersion:1,id,status:'open',cardId:card.id,versionKey:`${card.id}:${productId}`,game:card.game,code:card.code,name:card.name,setId,productId,variantLabel:source?.name || card.variantLabel || 'Standard',language:image.language,image:imagePath,text:payload.text.trim().replace(/\r\n/g,'\n')};
  }

  async function saveObservation(sdk, database, auth, entry) {
    const uid=auth.currentUser?.uid;
    if (!uid) throw new Error('Accedi con Google per inviare un’osservazione. Il testo resta disponibile.');
    const reference=sdk.doc(database,'cardObservations',entry.id);
    await sdk.runTransaction(database,async transaction=>{
      const existing=await transaction.get(reference);
      if (auth.currentUser?.uid!==uid) throw new Error('Account cambiato: premi di nuovo Invia.');
      if (existing.exists()) {
        const saved=existing.data();
        // A retry after a lost response must not create a second submission.
        if (saved.authorUid!==uid || ['cardId','setId','productId','language','text'].some(key=>saved[key]!==entry[key])) throw new Error('Questa segnalazione è già stata usata per un altro invio.');
        return;
      }
      transaction.set(reference,{...entry,authorUid:uid,createdAt:sdk.serverTimestamp()});
    });
    return {id:entry.id};
  }

  function errorMessage(error) {
    const messages={
      'permission-denied':'Invio non autorizzato. Accedi con Google e riprova. Il testo resta disponibile.',
      'unauthenticated':'Accedi con Google per inviare un’osservazione. Il testo resta disponibile.',
      'unavailable':'Connessione non disponibile. Riprova: il testo resta disponibile.',
      'deadline-exceeded':'Invio non confermato. Riprova: il testo resta disponibile.',
      'aborted':'Invio non confermato. Riprova: il testo resta disponibile.',
    };
    return error?.code ? messages[error.code] || 'Invio non riuscito. Riprova: il testo resta disponibile.' : error?.message || 'Invio non riuscito. Il testo resta disponibile.';
  }
  globalThis.TCG_REVIEW_NOTES=Object.freeze({createObservation,saveObservation,errorMessage});
})();
