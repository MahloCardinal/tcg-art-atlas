// Varianti, immagini per lingua e aggiornamento del dettaglio della carta.

function popupLanguages(images) {
  const choices = images.filter(image => image.language !== 'fr');
  const rank = language => language === 'en' ? 0 : language === 'ja' ? 1 : 2;
  return (choices.length ? choices : [...images]).sort((a,b)=>rank(a.language)-rank(b.language));
}
const cardLanguageFlags = {
  en: '<path fill="#163878" d="M0 0h60v40H0z"/><path stroke="#fff" stroke-width="9" d="m0 0 60 40M0 40 60 0"/><path stroke="#cf243a" stroke-width="4" d="m0 0 60 40M0 40 60 0"/><path stroke="#fff" stroke-width="14" d="M30 0v40M0 20h60"/><path stroke="#cf243a" stroke-width="8" d="M30 0v40M0 20h60"/>',
  ja: '<circle cx="30" cy="20" r="12" fill="#bc002d"/>',
  it: '<path fill="#009246" d="M0 0h20v40H0z"/><path fill="#ce2b37" d="M40 0h20v40H40z"/>',
  fr: '<path fill="#002654" d="M0 0h20v40H0z"/><path fill="#ed2939" d="M40 0h20v40H40z"/>',
  de: '<path d="M0 0h60v14H0z"/><path fill="#d00" d="M0 14h60v13H0z"/><path fill="#ffce00" d="M0 27h60v13H0z"/>',
  es: '<path fill="#aa151b" d="M0 0h60v40H0z"/><path fill="#f1bf00" d="M0 10h60v20H0z"/><path fill="#aa151b" d="M14 15h8v9l-4 3-4-3z"/>',
  pt: '<path fill="#d00" d="M0 0h60v40H0z"/><path fill="#046a38" d="M0 0h24v40H0z"/><circle cx="24" cy="20" r="7" fill="#ffcc00"/><path fill="#d00" d="M20 15h8v8l-4 3-4-3z"/>',
  ko: '<g transform="rotate(32 30 20)"><circle cx="30" cy="20" r="9" fill="#cd2e3a"/><path fill="#0047a0" d="M21 20a9 9 0 0 0 18 0 4.5 4.5 0 0 1-9 0 4.5 4.5 0 0 0-9 0"/><path stroke="#20232d" stroke-width="1.6" d="M14 14v12m3-12v12m-6-12v12m32-12v12m3-12v12m3-12v12"/></g>',
  pl: '<path fill="#dc143c" d="M0 20h60v20H0z"/>',
  nl: '<path fill="#ae1c28" d="M0 0h60v13H0z"/><path fill="#21468b" d="M0 27h60v13H0z"/>',
  'zh-hant': '<path fill="#fe0000" d="M0 0h60v40H0z"/><path fill="#000095" d="M0 0h30v20H0z"/><circle fill="#fff" cx="15" cy="10" r="5"/>',
};
function cardLanguageFlag(language) {
  const flag = cardLanguageFlags[language];
  return flag
    ? `<svg viewBox="0 0 60 40" aria-hidden="true"><path fill="#fff" d="M0 0h60v40H0z"/>${flag}</svg>`
    : `<span aria-hidden="true">${/^[a-z]{2}$/.test(language) ? language.toUpperCase() : '—'}</span>`;
}
function pokemonPrintTypes(card) {
  const names = {holo:'Holo',reverse:'Reverse holo',firstEdition:'1° edizione',wPromo:'W Promo'};
  const values = [...new Set([...(card.printings || [card]).flatMap(print=>print.finishes || []), ...(card.editions || [])])].filter(value=>value && !['normal','standard','non_holo','non holo','non-holo'].includes(normalize(value)));
  return values.map(value=>names[value] || value).join(' · ');
}

// A new array is produced whenever another catalog chunk becomes available.
const variantsByCatalog = new WeakMap();
function cardVariants(cards, card) {
  let groups = variantsByCatalog.get(cards);
  if (!groups) {
    groups = new Map();
    for (const other of cards) {
      const key = cardArtworkKey(other);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(other);
    }
    variantsByCatalog.set(cards, groups);
  }
  return [...(groups.get(cardArtworkKey(card)) || [])]
    .sort((a, b) => Number(a.game === 'onepiece' && a.isAlternative) - Number(b.game === 'onepiece' && b.isAlternative) || (a.releaseDate || '').localeCompare(b.releaseDate || '') || a.id.localeCompare(b.id));
}
// A scan can be reused by several products without hiding those product editions.
function cardProductImages(card, setId) {
  const images = languageImages(card);
  const product = card.productVersions?.find(version => (version.productId || version.setId) === setId) || card.productVersions?.find(version=>version.setId===setId);
  return product ? images.filter(image => product.languages.includes(image.language)) : images;
}
function mergePopupLanguages(versions) {
  const signatures = new Map();
  const signatureFor = version => JSON.stringify([
    version.printGroup?.startsWith('regional:') ? null : version.productId || version.setId,
    version.printGroup || version.translationGroup || version.imageVersions.map(image=>`${image.language}:${image.image}`).sort(),
  ]);
  for (const version of versions) {
    const signature = signatureFor(version);
    if (!signatures.has(signature)) signatures.set(signature, []);
    signatures.get(signature).push(version);
  }
  const combined = [], handled = new Set();
  for (const version of versions) {
    if (handled.has(version)) continue;
    const signature = signatureFor(version);
    const peers = signatures.get(signature);
    const languages = new Set(peers.map(peer=>peer.imageLanguage));
    // Reciprocal scan pairs identify translations, not merely a shared illustration.
    const exclusive = version.translationGroup || !versions.some(other=>other.productId === version.productId && !peers.includes(other) && version.imageVersions.some(image=>image.image===other.image));
    const uniquePrints = version.game === 'onepiece' || languages.size === peers.length && new Set(peers.map(peer=>peer.id)).size === peers.length;
    const translations = version.printGroup || languages.size > 1 && uniquePrints && exclusive && peers.every(peer=>peer.imageVersions.some(image=>image.language===peer.imageLanguage && image.image===peer.image));
    const prints = translations ? peers : [version];
    prints.forEach(print=>handled.add(print));
    const primary = prints.find(print=>print.imageLanguage==='en' && print.imageVersions.length>1) || prints.find(print=>print.imageLanguage==='en') || version;
    const languagePrints = translations && !primary.printGroup?.startsWith('regional:') && primary.game==='onepiece' && primary.imageLanguage==='en'
      ? prints.map(print=>({...print,variantLabel:primary.variantLabel,provenanceLabel:primary.provenanceLabel}))
      : prints;
    combined.push({...primary, imageVersions:primary.imageVersions, languagePrints});
  }
  return combined.map(version => ({...version, imageVersions:version.imageVersions.filter(image => {
    if (image.language === version.imageLanguage || version.languagePrints.length > 1) return true;
    // An unverified shared translation must not act as another version's image.
    return !combined.some(other=>other!==version && other.productId===version.productId && other.languagePrints.some(print=>print.id!==version.id && (print.image===image.image || (print.image!==version.image && print.imageVersions.some(view=>view.language===image.language && view.image===image.image)))));
  })}));
}
function cardPopupVersions(cards, card, sets, productCatalog = []) {
  const versions = cardVariants(cards, card).flatMap(other => {
    const products = other.productVersions?.length ? other.productVersions : [{ setId: other.setId }];
    return products.map(product => {
      const productId=product.productId || product.setId;
      const set = productCatalog.find(set=>set.game===other.game && set.id===productId) || sets.find(set => set.game === other.game && set.id === product.setId);
      const images = cardProductImages(other, productId);
      const image = images.find(image => image.language === other.imageLanguage) || images[0];
      let label = other.game === 'pokemon' && other.artworkGroup
        ? `${set?.name || other.setId} · ${Object.hasOwn(other, 'printedNumber') && !other.printedNumber ? 'Senza numero' : other.printedNumber || other.number || other.code}${other.variantLabel && other.variantLabel !== 'Standard' ? ` · ${other.variantLabel.replace(/Prima edizione/gi,'1° edizione')}` : ''}`
        : other.game === 'onepiece' && (product.setId !== other.setId || !other.variantLabel || other.variantLabel === 'Standard') && set ? setPreviewTitle(set) : other.variantLabel;
      if (product.productId && set) {
        const suffix=other.variantLabel && other.variantLabel!=='Standard' && !normalize(other.variantLabel).includes(normalize(set.name)) ? ' · '+other.variantLabel.replace(/Prima edizione/gi,'1° edizione') : '';
        label=other.game==='pokemon' ? `${set.name} · ${cardPrintCode(other)}${suffix}` : `${setFullLabel(set)}${suffix}`;
      }
      if (set?.subgroup && other.variantLabel) label = other.variantLabel;
      const provenanceLabel = collectionProvenance(other, set);
      if (provenanceLabel) label = `${setFullLabel(set)} · ${provenanceLabel}`;
      return { ...other, setId: product.setId, productId, product:set, provenanceLabel, printGroup:product.printGroup, translationGroup:product.translationGroup, versionKey: `${other.id}:${productId}`, variantLabel: label, imageVersions: images, image: image.image, imageLanguage:image.language };
    });
  });
  const confirmed = new Map();
  for (const version of versions) {
    const key = version.printGroup || version.translationGroup;
    if (!key) continue;
    const group = confirmed.get(key) || [];
    group.push(version);
    confirmed.set(key,group);
  }
  for (const group of confirmed.values()) {
    if (group.length < 2) continue;
    // Regional promos may have additional scans. Keep the actual print behind each flag.
    if (group[0].printGroup?.startsWith('regional:')) {
      const byLanguage = new Map();
      for (const print of group) {
        if (!byLanguage.has(print.imageLanguage) || print.imageWidth > byLanguage.get(print.imageLanguage).width) byLanguage.set(print.imageLanguage, print.imageVersions.find(view=>view.image===print.image));
      }
      for (const print of group) print.imageVersions = [...byLanguage.values()];
      continue;
    }
    const images = group[0].translationGroup ? group.map(print=>print.imageVersions.find(view=>view.language===print.imageLanguage)) : [...new Map(group.slice().sort((a,b)=>a.imageVersions.length-b.imageVersions.length).flatMap(print=>print.imageVersions.map(view=>[view.language,view]))).values()];
    for (const version of group) version.imageVersions = images;
  }
  return mergePopupLanguages(versions);
}
function popupVariantPreviews(versions) {
  return versions.map(version=>({...version,previewKey:version.versionKey}));
}
function popupExpansionReferences(versions, activeVersion) {
  if (activeVersion.seriesSetId) return [{...activeVersion,setId:activeVersion.seriesSetId}];
  if (activeVersion.product?.subgroup) return [{...activeVersion, setId:activeVersion.productId}];
  return [activeVersion];
}
function selectPopupVersion(versions, cardId, setId) {
  const prints = version=>version.languagePrints || [version];
  const version = versions.find(version=>prints(version).some(print=>(print.id===cardId || print.id===cardId+'@'+setId) && print.productId===setId)) || versions.find(version=>prints(version).some(print=>print.id===cardId && print.setId===setId)) || versions.find(version=>prints(version).some(print=>print.id===cardId));
  if (!version) return undefined;
  const print = prints(version).find(print=>print.id===cardId && (print.productId===setId || print.setId===setId)) || prints(version).find(print=>print.id===cardId) || version;
  return {...version, ...print, versionKey:version.versionKey, imageVersions:version.imageVersions, languagePrints:version.languagePrints};
}

function donProvenanceLabel(card, setId, products) {
  const product=card.productVersions?.find(p=>p.setId===setId)||card.productVersions?.[0];
  const origin=products.find(p=>p.game===card.game&&p.id===(product?.productId||setId));
  if (/^(?:OP|EB|PRB|ST|DP|LD|SD)\d{2}(?:_PRE)?$/.test(origin?.id||setId)) return (origin?.id||setId).replace('_PRE',' PRE');
  const label=collectionProvenance(card,origin).replace(/^DON!!(?: Card)?[\s·:–—-]*/i,'');
  const parts=[...label.matchAll(/\(([^()]*)\)/g)].map(match=>match[1]);
  return parts.length>1 ? parts.slice(1).join(' · ') : label.replace(/^\((.*)\)$/,'$1') || origin?.name || setId;
}
function collectionProvenance(card, product) {
  if (card.game !== 'onepiece' || !product?.collection) return '';
  let label = String(card.variantLabel || '').trim();
  const prefixes = [setFullLabel(product), product.name, 'Carte da prodotti speciali', 'Carte da eventi e campagne', 'Carte da eventi o campagne', 'Carte promozionali giapponesi', 'Carte Promo Giapponesi', 'Prodotti speciali Giapponesi'];
  let previous;
  do {
    previous = label;
    for (const prefix of prefixes.filter(Boolean)) {
      if (normalize(label) === normalize(prefix)) label = '';
      else if (normalize(label).startsWith(normalize(prefix)) && /^[\s]*[·:|–—-]/.test(label.slice(prefix.length))) label = label.slice(prefix.length).replace(/^[\s·:|–—-]+/, '').trim();
    }
  } while (label !== previous);
  return label && normalize(label) !== 'standard' ? label : '';
}
function localizedPrint(cards, card, image) {
  if (card.game !== 'pokemon' || card.imageLanguage === image.language) return card;
  const matches = cardVariants(cards,card).filter(other =>
    other.imageLanguage === image.language && other.image === image.image);
  return matches.length === 1 ? matches[0] : card;
}
function popupSource(version,card,set) {
  if (card.game !== 'onepiece') return '';
  if (version.sourceLabel || version.provenanceLabel) return version.sourceLabel || version.provenanceLabel;
  if (set?.subgroup) return set.name;
  const label = card.variantLabel || '';
  return card.isAlternative && !normalize(label).includes(normalize(set.name)) ? label : '';
}
function popupExpansionLabel(version, fallback) {
  if (version.game === 'onepiece') return version.seriesName || (version.product?.subgroup ? version.product.name : setFullLabel(version.product || fallback));
  return version.provenanceLabel || setFullLabel(version.product || fallback);
}

function popupReleaseDateRows(set, card) {
  return releaseDateRows(set.collection && card?.releaseDates ? card : set);
}

function reconcileChildren(root, items, create) {
  const previous = new Map([...root.children].map(node => [node.dataset.renderKey, node]));
  let cursor = root.firstElementChild, changed = false;
  for (const item of items) {
    let node = previous.get(item.key);
    if (node) previous.delete(item.key);
    else { node = create(item); node.dataset.renderKey = item.key; }
    if (node === cursor) cursor = cursor.nextElementSibling;
    else { root.insertBefore(node, cursor); changed = true; }
  }
  for (const node of previous.values()) { node.remove(); changed = true; }
  return changed;
}
function markupNode(markup) {
  const template = document.createElement('template');
  template.innerHTML = markup;
  return template.content.firstElementChild;
}

// Updating a print must preserve thumbnail nodes, loaded images and their scroll.
function patchPopupContent(dialog, markup) {
  const template = document.createElement('template');
  template.innerHTML = markup;
  const next = template.content;
  for (const selector of ['.detail-heading','.detail-facts','.card-observation-form','.detail-navigation']) {
    dialog.querySelector(selector).replaceWith(next.querySelector(selector));
  }
  const image = dialog.querySelector('#detail-image'), replacement = next.querySelector('#detail-image');
  if ((image.dataset.src || image.getAttribute('src')) !== replacement.dataset.src) image.replaceWith(replacement);
  const enlarge = dialog.querySelector('.detail-image-open');
  enlarge.setAttribute('aria-label',next.querySelector('.detail-image-open').getAttribute('aria-label'));
  dialog.querySelector('[data-image-tab]').href = next.querySelector('[data-image-tab]').href;
  const list = dialog.querySelector('.variant-list'), nextList = next.querySelector('.variant-list');
  if (!list || !nextList) return false;
  const items = [...nextList.children].map(node=>({key:node.dataset.renderKey,node}));
  let changed = reconcileChildren(list,items,item=>item.node);
  const desired = new Map(items.map(item=>[item.key,item.node]));
  for (const node of list.children) {
    const other = desired.get(node.dataset.renderKey);
    for (const name of ['class','data-variant','data-variant-set','title','aria-label','aria-pressed']) {
      if (node.getAttribute(name) !== other.getAttribute(name)) node.setAttribute(name,other.getAttribute(name));
    }
    const caption = node.querySelector('span'), nextCaption = other.querySelector('span');
    if (caption.textContent !== nextCaption.textContent) caption.textContent = nextCaption.textContent;
    const thumb = node.querySelector('img'), nextThumb = other.querySelector('img');
    if ((thumb.dataset.src || thumb.getAttribute('src')) !== nextThumb.dataset.src) {
      thumb.replaceWith(nextThumb); changed = true;
    }
  }
  return changed;
}

const numbersLabel = card => card.game === 'pokemon' ? Object.hasOwn(card, 'printedNumber') ? card.printedNumber ? '#' + card.printedNumber : 'Senza numero' : '#' + (card.numbers || [card.number]).join(' / ') : card.code;

// I blocchi possono arrivare dopo l'apertura. Leggere sempre gli indici correnti.
function createCardDialog({
  getCatalog, state, savedPrint, requestCards, onClose, reviewDrafts,
  $, esc, icon, languageName, dateLabel, shortDateLabel, favoriteMarkup, renderCardmarketPrice, toast
}) {
  let stopDetailImage = () => {};
  let stopVariantImages = () => {};
  let currentCardId;
  let currentCardSetId;
  let currentCardProductId;
  let filteredCardIds = [];
  let filteredCardIndex = 0;
  const imageLanguages = new Map();
  let popupLanguage;

  function openCard(id, mode = 'card', productSetId, preferredLanguage) {
    const {catalog, cardsById, catalogLoader, results} = getCatalog();
    const saved = ['card','step'].includes(mode) ? savedPrint(id) : null;
    productSetId ||= saved?.product;
    let card = cardsById.get(id);
    if (!card) return;
    const selection={group:cardArtworkKey(card)};
    if(catalogLoader && !catalogLoader.ready(card.game,selection)){
      const request=openCard.request=(openCard.request||0)+1;
      requestCards([card.game],selection).then(()=>{if(openCard.request===request)openCard(id,mode,productSetId,preferredLanguage);}).catch(error=>toast(error.message));return;
    }
    stopDetailImage();
    const previous = cardsById.get(currentCardId);
    const sameArtwork = previous && cardArtworkKey(previous) === cardArtworkKey(card) && $('#card-dialog').open;
    if (!sameArtwork) { stopVariantImages(); imageLanguages.clear(); popupLanguage = undefined; }
    currentCardId = id;
    const dialog = $('#card-dialog');
    const preservePosition = dialog.open && ['variant','language','refresh'].includes(mode);
    const variantList=$('.variant-list',dialog);
    const popupScroll = preservePosition ? {dialog:dialog.scrollTop,content:$('.detail-info-content')?.scrollTop || 0,body:$('.detail-body')?.scrollTop || 0,left:variantList?.scrollLeft || 0,top:variantList?.scrollTop || 0} : {dialog:0,content:0,body:0,left:0,top:0};
    const hadVariantFocus = !!document.activeElement.closest('.variant-list');
    const hadLanguageFocus = !!document.activeElement.closest('.language-switch');
    dialog.dataset.cardGame = card.game;
    if (mode === 'card' || mode === 'scan') {
      filteredCardIds = mode==='scan' ? [id] : results.map(card => card.id);
      filteredCardIndex = Math.max(0, filteredCardIds.indexOf(id));
    }
    dialog.classList.toggle('instant-version', mode === 'variant' || mode === 'language');
    const variants = cardPopupVersions(catalog.cards, card, catalog.sets, catalog.products);
    const preferredSetId = productSetId || (mode === 'refresh' ? currentCardProductId : '') || cardDisplaySet(card, state.sets, catalog.sets).id;
    let activeVersion = selectPopupVersion(variants, id, preferredSetId);
    const versions = popupLanguages(activeVersion.imageVersions);
    if (preferredLanguage) popupLanguage = preferredLanguage;
    const image = versions.find(version => version.language === popupLanguage) || versions[0];
    const translatedPrint = activeVersion.languagePrints?.find(print=>print.imageLanguage===image.language && print.image===image.image) || (activeVersion.printGroup ? variants.find(v=>v.versionKey===activeVersion.versionKey) : undefined);
    if (translatedPrint) {
      card = cardsById.get(translatedPrint.id);
      activeVersion = selectPopupVersion(variants,translatedPrint.id,translatedPrint.productId);
      currentCardId = card.id;
    }
    currentCardSetId = activeVersion.setId;
    currentCardProductId = activeVersion.productId;
    let displaySet = activeVersion.product || catalog.sets.find(set => set.game === card.game && set.id === currentCardSetId);
    if ((card.game === 'pokemon' || displaySet.subgroup) && card.releaseDate && !displaySet.releaseDates) displaySet = {...displaySet,releaseDate:card.releaseDate};
    imageLanguages.set(activeVersion.versionKey, image.language);
    const expansionReferences = popupExpansionReferences(variants, activeVersion, image.language);
    const localPrint = localizedPrint(catalog.cards,card,image);
    const priceReferences = localPrint === card ? expansionReferences : [{...localPrint,productId:printScope(localPrint)}];
    const source = popupSource(activeVersion,card,displaySet);
    const languageOptions = versions.length > 1 ? versions.map(view=>{
      const print = activeVersion.languagePrints?.find(p=>p.imageLanguage===view.language && p.image===view.image)
        || localizedPrint(catalog.cards,card,view);
      const product = print.product || (print.id===card.id ? displaySet :
        catalog.sets.find(set=>set.game===print.game && set.id===print.setId));
      const lang=view.language;
      const date=print.releaseDates?.[lang] || product?.releaseDates?.[lang]
        || (!print.releaseDates && (print.game==='pokemon' || product?.collection || product?.subgroup) && print.imageLanguage===lang && print.releaseDate)
        || (!product?.releaseDates && product?.releaseDate);
      const label=esc(languageName(lang));
      const stamp=date ? `<time datetime="${esc(date)}">${shortDateLabel(date)}</time>` : 'N.D.';
      return `<button type="button" data-image-language="${esc(lang)}" aria-pressed="${lang===image.language}" aria-label="${label}" title="${label}">${cardLanguageFlag(lang)}<span class="print-locale">${label}${stamp}</span></button>`;
    }).join('') : '';
    const facts = [
      [card.game === 'onepiece' ? 'Serie' : 'Espansione', expansionReferences.map(reference => `<span class="expansion-reference"><a class="text-button" href="#catalogo/${card.game}/${encodeURIComponent(reference.setId)}" draggable="false" data-open-set="${esc(reference.setId)}" data-set-game="${card.game}">${esc(popupExpansionLabel(reference, displaySet))}</a></span>`).join(''), true],
      ...(source && source !== 'Standard' && source !== popupExpansionLabel(activeVersion,displaySet) ? [['Fonte',source,false]] : []),
      ['Illustratore', card.illustrator ? illustratorCredits(card.illustrator).map(name=>`<a href="#illustratore/${encodeURIComponent(illustratorSectionName(name))}" data-illustrator="${esc(illustratorSectionName(name))}">${esc(name)}</a>`).join(' &amp; ') : 'N.D.', true],
    ];
    const previewVersions = popupVariantPreviews(variants, activeVersion);
    const printTypes = card.game === 'pokemon' ? pokemonPrintTypes(card) : '';
    const variantItems = previewVersions.map(entry => {
      const remembered = entry.imageVersions.find(view=>view.language===imageLanguages.get(entry.versionKey));
      const other = entry.versionKey === activeVersion.versionKey ? {...activeVersion,image:image.image} : {...entry,image:remembered?.image || entry.image};
      return `<button data-render-key="${esc(entry.previewKey)}" class="variant-thumb ${other.versionKey === activeVersion.versionKey ? 'selected' : ''}" data-variant="${esc(other.id)}" data-variant-set="${esc(other.productId || other.setId)}" title="${esc(other.variantLabel)}" aria-label="${esc(other.variantLabel)} — ${esc(cardPrintCode(other))}" aria-pressed="${other.versionKey === activeVersion.versionKey}"><img data-src="${esc(other.image)}" alt="" decoding="async"/><span>${esc(other.variantLabel)}</span></button>`;
    }).join('');
    const markup = `
      <div class="detail-body">
      <div class="detail-art"><div class="detail-image-frame"><button class="detail-image-open" data-enlarge-image aria-label="Schermo intero: ${esc(card.name)}"><img id="detail-image" fetchpriority="high" decoding="async" data-src="${esc(image.image)}" width="${image.width || card.imageWidth}" height="${image.height || card.imageHeight}" alt="${esc(card.name)} — ${esc(card.code)} — ${esc(languageName(image.language))}"/></button><div class="detail-image-actions"><button class="detail-fullscreen" data-enlarge-image>${icon('expand')}Schermo intero</button><a class="detail-new-tab" data-image-tab href="${esc(image.image)}" target="_blank" rel="noopener">Immagine in una nuova scheda${icon('external')}</a></div></div><p class="detail-image-hint">Tocca l’immagine per ingrandirla</p></div>
      <div class="detail-info">
        <nav class="detail-navigation page-controls" aria-label="Navigazione carte filtrate"><button class="icon-button" data-step="-1" aria-label="Carta precedente" ${filteredCardIds.length < 2 ? 'disabled' : ''}>${icon('left')}</button><span aria-live="polite">${filteredCardIndex + 1} / ${filteredCardIds.length}</span><button class="icon-button" data-step="1" aria-label="Carta successiva" ${filteredCardIds.length < 2 ? 'disabled' : ''}>${icon('right')}</button><button class="detail-close icon-button" data-close="card-dialog" aria-label="Chiudi carta">${icon('close')}</button></nav>
        <div class="detail-info-content">
        <header class="detail-heading">${favoriteMarkup(card,true,activeVersion.productId||card.setId,image.language)}<h2 id="detail-title">${esc(card.name)}</h2></header>
        <dl class="detail-facts">
          ${card.category !== 'DON!!' ? `<div class="card-identity-row"><dt>${card.game === 'pokemon' ? 'Numero' : 'Codice'}</dt><dd class="card-number">${esc(numbersLabel(localPrint))}</dd></div><div><dt>Rarità</dt><dd>${esc(factValue(cardRarities(card).join(' / ')))}</dd></div>` : ''}
          ${facts.map(([name,value,markup])=>`<div><dt>${esc(name)}</dt><dd>${markup ? factValue(value) : esc(factValue(value))}</dd></div>`).join('')}
          <div class="language-row"><dt>Lingua</dt><dd>${versions.length > 1 ? `<div class="language-switch" role="group" aria-label="Lingua della carta">${languageOptions}</div>` : `<span>${esc(languageName(image.language))}</span>`}</dd></div>
          ${printTypes ? `<div class="print-types-row"><dt>Tipologie</dt><dd>${esc(printTypes)}</dd></div>` : ''}
          <div class="release-date-row"><dt>Uscita</dt><dd class="inline-facts release-date-values">${popupReleaseDateRows(displaySet,card).map(row => `<span>${row.region ? `<span class="region-code">${esc(row.region)}:</span> ` : ''}${row.date ? `<time datetime="${esc(row.date)}" title="${esc(dateLabel(row.date)+(card.releaseDateDayDefault ? " — giorno 1 convenzionale: la fonte indica solo il mese" : card.releaseDateSharedJapanese ? " — prima distribuzione giapponese" : ""))}">${shortDateLabel(row.date)}</time>` : 'N.D.'}</span>`).join('')}</dd></div>
          <div class="cardmarket-price-row"><dt>Prezzo (trend)</dt><dd class="cardmarket-price-value" aria-live="polite">${expansionReferences.map(() => '<span class="price-reference">N.D.</span>').join('')}</dd></div>
        </dl>
        <form class="card-observation-form" data-card-id="${esc(card.id)}" data-product-set="${esc(currentCardSetId)}" data-product-id="${esc(currentCardProductId)}" data-version-key="${esc(card.id+':'+currentCardProductId)}" data-language="${esc(image.language)}"><label for="card-observation">Osservazioni</label><div class="observation-fields"><textarea id="card-observation" name="text" maxlength="5000" rows="2" placeholder="Segnala un problema con questa variante" required>${esc(reviewDrafts.get(card.id+':'+currentCardProductId)?.text || '')}</textarea><button type="submit" class="secondary-button">Invia</button></div><p class="observation-status" role="status" aria-live="polite"></p></form>
        ${previewVersions.length > 1 ? `<section class="detail-variants" aria-labelledby="variants-title"><h3 id="variants-title">Varianti</h3><div class="variant-list" tabindex="0" aria-label="Varianti disponibili">${variantItems}</div></section>` : ''}
      </div></div></div>`;
    const variantsChanged = sameArtwork ? patchPopupContent(dialog,markup) : (dialog.innerHTML = markup, true);
    renderCardmarketPrice($('.cardmarket-price-value', dialog), priceReferences, image.language);
    if (!dialog.open) dialog.showModal();
    if (!preservePosition) $('.detail-close').focus({preventScroll:true});
    else if (hadVariantFocus && !document.activeElement.closest('.variant-list')) $('.variant-thumb.selected')?.focus({preventScroll:true});
    else if (hadLanguageFocus) $('[data-image-language][aria-pressed=true]')?.focus({preventScroll:true});
    dialog.scrollTop = popupScroll.dialog;
    $('.detail-info-content').scrollTop = popupScroll.content;
    $('.detail-body').scrollTop = popupScroll.body;
    const updatedVariants=$('.variant-list',dialog);
    if (updatedVariants) {
      updatedVariants.scrollLeft=popupScroll.left;
      updatedVariants.scrollTop=popupScroll.top;
    }
    stopDetailImage = loadVisibleImages($('.detail-art',dialog));
    if (variantsChanged) { stopVariantImages(); stopVariantImages = loadVisibleImages($('.detail-variants',dialog)); }
  }
  $('#card-dialog').addEventListener('pointerdown',event=>{
    if (event.target.closest('.variant-thumb, .price-reference a')) event.preventDefault();
  });
  $('#card-dialog').addEventListener('close',()=>{
    imageLanguages.clear();
    popupLanguage = undefined;
    stopDetailImage();
    stopVariantImages();
    onClose();
  });
  function selectPopupLanguage(language) {
    const {catalog, cardsById} = getCatalog();
    const card = cardsById.get(currentCardId);
    if (!card) return;
    const version = selectPopupVersion(cardPopupVersions(catalog.cards,card,catalog.sets,catalog.products),card.id,currentCardProductId);
    if (!version || !popupLanguages(version.imageVersions).some(image=>image.language===language)) return;
    const print = version.languagePrints?.find(print=>print.imageLanguage===language && print.image===version.imageVersions.find(view=>view.language===language)?.image) || version;
    openCard(print.id,'language',print.productId,language);
  }
  function stepCard(delta) {
    if (filteredCardIds.length < 2) return;
    filteredCardIndex = (filteredCardIndex + delta + filteredCardIds.length) % filteredCardIds.length;
    openCard(filteredCardIds[filteredCardIndex], 'step');
  }

  return {
    openCard, selectPopupLanguage, stepCard,
    get currentCardId() { return currentCardId; },
    get currentCardProductId() { return currentCardProductId; }
  };
}
