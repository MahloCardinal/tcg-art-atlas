// Shared validation for the local server and the static file-picker workflow.
(() => {
  function createObservation(catalog, payload) {
    if (!payload || typeof payload.text !== 'string' || !payload.text.trim() || payload.text.length > 5000) throw new Error('Scrivi un’osservazione di massimo 5000 caratteri.');
    const card=catalog.cards.find(card=>card.id===payload.cardId);
    if (!card) throw new Error('Carta non presente nel catalogo.');
    const setId=payload.setId || card.setId;
    if (!(card.setIds || [card.setId]).includes(setId)) throw new Error('Espansione non associata alla carta.');
    const product=card.productVersions?.find(product=>payload.productId ? (product.productId || product.setId)===payload.productId && product.setId===setId : product.setId===setId);
    if(payload.productId && !product) throw new Error('Prodotto non associato alla carta.');
    const productId=product?.productId || setId;
    const images=card.imageVersions || [{language:card.imageLanguage,image:card.image}];
    const image=images.find(image=>image.language===payload.language && (!product || product.languages.includes(image.language)));
    if (!image) throw new Error('Lingua non disponibile per questa versione.');
    const set=catalog.products?.find(product=>product.game===card.game && product.id===productId) || catalog.sets.find(set=>set.game===card.game && set.id===setId);
    const variantLabel=product ? set?.name || card.variantLabel || 'Standard' : card.variantLabel || 'Standard';
    const imagePath=image.image.slice(image.image.indexOf('cards/'));
    const cardSnapshot={...card,setId,productId,setName:set?.name || setId,variantLabel,imageLanguage:image.language,image:imagePath,
      imageWidth:image.width || card.imageWidth,imageHeight:image.height || card.imageHeight,
      releaseDate:set?.releaseDate,releaseDates:set?.releaseDates};
    if (card.imageVersions) cardSnapshot.imageVersions=card.imageVersions.filter(version=>!product || product.languages.includes(version.language)).map(version=>({...version,image:version.image.slice(version.image.indexOf('cards/'))}));
    const id=payload.id || crypto.randomUUID();
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) throw new Error('Identificatore della segnalazione non valido.');
    return {id,createdAt:new Date().toISOString(),status:'open',cardId:card.id,versionKey:`${card.id}:${productId}`,game:card.game,code:card.code,name:card.name,setId,productId,variantLabel,language:image.language,image:imagePath,cardSnapshot,text:payload.text.trim().replace(/\r\n/g,'\n')};
  }
  function appendObservation(registry, entry) {
    if (!registry || registry.schemaVersion!==1 || !Array.isArray(registry.entries)) throw new Error('Seleziona il file CARD_NOTES.json del progetto.');
    const section=registry;
    const existing=section.entries.find(note=>note.id===entry.id);
    if (existing) {
      if (existing.cardId!==entry.cardId || existing.setId!==entry.setId || existing.productId!==entry.productId || existing.language!==entry.language || existing.text!==entry.text) throw new Error('Identificatore già usato per un’altra osservazione.');
    }
    if (!existing) section.entries.push(entry);
    return existing || entry;
  }
  globalThis.TCG_REVIEW_NOTES=Object.freeze({createObservation,appendObservation});
})();
