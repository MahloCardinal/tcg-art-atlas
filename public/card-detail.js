// Varianti, immagini per lingua e aggiornamento del dettaglio della carta.

function popupLanguages(images) {
  const choices = images.filter(image => image.language !== 'fr');
  const rank = language => language === 'en' ? 0 : language === 'ja' ? 1 : 2;
  return (choices.length ? choices : [...images]).sort((a,b)=>rank(a.language)-rank(b.language));
}
function pokemonRarityMarkup(card,esc){
  const marks={Common:'●',Uncommon:'◆',Rare:'★','Holofoil Rare':'★','Double Rare':'★★','Triple Rare':'★★★','Ultra Rare':'★★','Hyper Rare':'★★★','Illustration Rare':'★','Special Illustration Rare':'★★','Shiny Rare':'✦','Shiny Ultra Rare':'✦✦','Gold Star':'★','Prism Rare':'◇','Amazing Rare':'A','Ace Spec Rare':'ACE',Promo:'★'};
  const codes={'Shining Rare':'✦','Secret Rare':'★','Rainbow Rare':'HR','Trainer Rare':'TR','Character Rare':'CHR','Radiant Rare':'K','Character Super Rare':'CSR','Art Rare':'AR','Special Art Rare':'SAR','Black White Rare':'BWR','Mega Ultra Rare':'MUR','Mega Hyper Rare':'MHR','Mega Attack Rare':'MAR','Pikachu Rare':'P','Futuristic Rare':'F','RGB Rare':'RGB','Shiny Super Rare':'SSR',LEGEND:'L'};
  return cardRarities(card).map(r=>{
    const family=pokemonRarityRows.find(([name])=>name===r);
    const mark=r!=='Fixed'&&card.imageLanguage==='ja'&&card.releaseDate>='2010-12-01'?({Common:'C',Uncommon:'U',Rare:'R','Holofoil Rare':'R','Double Rare':'RR','Triple Rare':'RRR','Ultra Rare':card.rarity==='Super Rare'?'SR':'UR','Hyper Rare':'HR','Shiny Rare':'S'}[r]||codes[r]||marks[r]):family?.[1]||(r==='Shiny Ultra Rare'?'☆☆':marks[r]||codes[r]);
    const tone=family?.[2]??(/Gold Star|Shiny/.test(r)?'gold':/Holo|Ultra/.test(r)?'silver':'');
    return (mark?`<span aria-hidden="true" data-no-i18n class="rarity-mark ${tone}">${esc(mark)}</span>`:'')+esc(r==='Unknown'?'—':r);
  }).join(' / ')||'—';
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
      const key = popupKey(other);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(other);
    }
    variantsByCatalog.set(cards, groups);
  }
  return [...(groups.get(popupKey(card)) || [])]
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
function cardPopupVersions(cards, card, sets, productCatalog = [], separate = false) {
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
  if(separate)return versions;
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
// Materialize independent print lists. Prefer the actual regional record over
// a translated image attached to another print of the same product.
function regionalLists(versions){
 const regionalImages=new Set(versions.filter(v=>v.regionalSourceId).map(v=>v.imageLanguage+'|'+v.image));
 const lists=new Map(),native=new Set(versions.map(v=>v.productId+'|'+v.imageLanguage+'|'+v.image));
 for(const v of versions)for(const view of v.imageVersions){
  const key=v.productId+'|'+view.language+'|'+view.image;
  const own=v.imageLanguage===view.language&&v.image===view.image;
  if(!own&&(native.has(key)||regionalImages.has(view.language+'|'+view.image)))continue;
  if(!lists.has(view.language))lists.set(view.language,new Map());
  const group=lists.get(view.language),id=v.printGroup&&!v.printGroup.startsWith('regional:')?v.printGroup:key;
  if(!group.has(id)||v.printGroup===v.productId+':'+v.id)group.set(id,{...v,image:view.image,imageLanguage:view.language,imageVersions:[view],versionKey:v.versionKey+':'+view.language});
 }
 const first=v=>Number(v.game==='onepiece'&&v.setId===v.code.split('-')[0]&&!v.isAlternative);
 return new Map([...lists].map(([lang,items])=>[lang,[...items.values()].sort((a,b)=>first(b)-first(a))]));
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
  if (matches.length === 1) return matches[0];
  return image.printedNumber ? {...card,printedNumber:image.printedNumber} : card;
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

// Compare the detached template with the live tree. Async panels own their contents.
function patchDetailNode(node,next){
  if(node.nodeName!==next.nodeName){node.replaceWith(next);return}
  if(node.nodeType!==1){if(node.nodeValue!==next.nodeValue)node.nodeValue=next.nodeValue;return}
  if(node.matches('.history-plot,.card-extras,.cardmarket-price-value,.usd-value'))return;
  for(const a of [...node.attributes])if(!next.hasAttribute(a.name)&&!(a.name==='style'&&node._typeWidth))node.removeAttribute(a.name);
  for(const a of next.attributes)if(node.getAttribute(a.name)!==a.value)node.setAttribute(a.name,a.value);
  if(node.tagName==='TEXTAREA'){if(node.value!==next.textContent)node.value=next.textContent;return}
  const children=[...next.childNodes];
  for(const [i,child] of children.entries()){
    if(node.childNodes[i])patchDetailNode(node.childNodes[i],child);
    else node.append(child);
  }
  while(node.childNodes.length>children.length)node.lastChild.remove();
}
// Updating a print must preserve thumbnail nodes, loaded images and their scroll.
function patchPopupContent(dialog, markup) {
  const template = document.createElement('template');
  template.innerHTML = markup;
  const next = template.content;
  for (const selector of ['.detail-heading','.detail-sections','.detail-facts','.card-extras','.card-observation-form','.detail-navigation']) {
    patchDetailNode(dialog.querySelector(selector),next.querySelector(selector));
  }
  const image = dialog.querySelector('#detail-image'), replacement = next.querySelector('#detail-image');
  if ((image.dataset.src || image.getAttribute('src')) !== replacement.dataset.src) image.replaceWith(replacement);
  const enlarge = dialog.querySelector('.detail-image-open');
  enlarge.setAttribute('aria-label',next.querySelector('.detail-image-open').getAttribute('aria-label'));
  dialog.querySelector('[data-image-tab]').href = next.querySelector('[data-image-tab]').href;
  const list = dialog.querySelector('.variant-list'), nextList = next.querySelector('.variant-list');
  if(!list||!nextList){
    if(list)list.closest('.detail-variants').remove();
    if(nextList)dialog.querySelector('.detail-info-content').append(nextList.closest('.detail-variants'));
    return !!(list||nextList);
  }
  const items = [...nextList.children].map(node=>({key:node.dataset.renderKey,node}));
  let changed = reconcileChildren(list,items,item=>item.node);
  const desired = new Map(items.map(item=>[item.key,item.node]));
  for (const row of list.children) {
    const target = desired.get(row.dataset.renderKey);
    const node = row.querySelector('.variant-thumb') || row;
    const other = target.querySelector('.variant-thumb') || target;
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
  getCatalog, state, savedPrint, requestCards, onOpen, onClose, reviewDrafts,
  $, esc, icon, languageName, dateLabel, shortDateLabel, favoriteMarkup, renderCardmarketPrice, toast
}) {
  let stopDetailImage = () => {};
  let stopVariantImages = () => {};
  let currentCardId;
  let currentCardSetId;
  let currentCardProductId;
  let filteredCardIds = [];
  let filteredCardIndex = 0;
  const selectedPrints = new Map();
  let popupLanguage;

  function openCard(id, mode = 'card', productSetId, preferredLanguage) {
    const {catalog, cardsById, catalogLoader, results} = getCatalog();
    const listId=id;
    if(['card','step'].includes(mode) && state.view==='catalog' && state.imageLanguages?.length===1)preferredLanguage ||= state.imageLanguages[0];
    const listed=cardsById.get(id);
    const saved = ['card','step'].includes(mode) ? savedPrint(id) : null;
    if(listed?.basePrintId){
      preferredLanguage=listed.imageLanguage;
      id=listed.basePrintId;
    }
    productSetId ||= saved?.product;
    let card = cardsById.get(id);
    if (!card) return false;
    const key=popupKey(card);
    const selection={group:cardArtworkKey(card),groups:effectGroups.get(key)?.map(k=>k.split('#')[0])};
    if(catalogLoader && !catalogLoader.ready(card.game,selection)){
      const request=openCard.request=(openCard.request||0)+1;
      return requestCards([card.game],selection).then(()=>{
        if(openCard.request===request)return openCard(listId,mode,productSetId,preferredLanguage);
      }).catch(error=>{
        if(openCard.request!==request)return;
        if(mode==='restore')throw error;
        toast(error.message);
      });
    }
    stopDetailImage();
    const previous = cardsById.get(currentCardId);
    const sameArtwork = previous && popupKey(previous) === popupKey(card)&&['variant','language','refresh'].includes(mode) && !$('#card-dialog').hidden;
    if (!sameArtwork) { stopVariantImages(); selectedPrints.clear(); popupLanguage = undefined; }
    currentCardId = id;
    const dialog = $('#card-dialog');
    const preservePosition = !dialog.hidden && ['variant','language','refresh'].includes(mode);
    const variantList=$('.variant-list',dialog);
    const popupScroll = preservePosition ? {body:$('.detail-body')?.scrollTop || 0,left:variantList?.scrollLeft || 0,top:variantList?.scrollTop || 0} : {body:0,left:0,top:0};
    const hadVariantFocus = !!document.activeElement.closest('.variant-list');
    const hadLanguageFocus = !!document.activeElement.closest('.language-switch');
    dialog.dataset.cardGame = card.game;
    if (mode === 'card' || mode === 'scan' || mode === 'restore') {
      filteredCardIds = mode!=='card' ? [id] : results.map(card => card.id);
      filteredCardIndex = Math.max(0, filteredCardIds.indexOf(listId));
    }
    dialog.classList.toggle('instant-version', mode === 'variant' || mode === 'language');
    const raw=cardPopupVersions(catalog.cards,card,catalog.sets,catalog.products,true);
    const lists=regionalLists(raw);
    let target=productSetId||(mode==='refresh'?currentCardProductId:'')||cardDisplaySet(card,state.sets,catalog.sets).id;
    const requested=raw.find(v=>v.id===id&&v.productId===target)||raw.find(v=>v.id===id&&v.setId===target)||raw.find(v=>v.id===id);
    target=requested?.productId||target;
    const available=[...lists.keys()].filter(l=>l&&l!=='und'&&l!=='source').sort((a,b)=>languageRank(a)-languageRank(b));
    function languageRank(l){return l==='en'?0:l==='ja'?1:2}
    const requestedLanguages=available.filter(l=>requested?.imageVersions.some(view=>view.language===l));
    const lang=[preferredLanguage,popupLanguage,saved?.language,state.view==='favorites'?requested?.imageLanguage:null,...requestedLanguages,...available].find(l=>available.includes(l)&&(mode==='language'||!requestedLanguages.length||requestedLanguages.includes(l)));
    const variants=lists.get(lang);
    if(!variants?.length)return false;
    const wanted=requested?.imageVersions.find(v=>v.language===lang)?.image;
    const activeVersion=variants.find(v=>v.id===id&&v.productId===target)||variants.find(v=>v.productId===target&&v.image===wanted)||variants.find(v=>requested?.printGroup&&v.printGroup===requested.printGroup)||variants.find(v=>v.id===id)||variants.find(v=>v.image===wanted)||variants[0];
    const image=activeVersion.imageVersions[0];
    card=cardsById.get(activeVersion.id)||activeVersion;
    currentCardId=card.id;
    if (mode==='variant'||mode==='language') {
      const index=filteredCardIds.indexOf(state.view==='favorites' && lang!==card.imageLanguage?card.id+'@lang-'+lang:card.id);
      if(index>=0) filteredCardIndex=index;
    }
    popupLanguage=lang;
    selectedPrints.set(lang,activeVersion.versionKey);
    currentCardSetId = activeVersion.setId;
    currentCardProductId = activeVersion.productId;
    let displaySet = activeVersion.product || catalog.sets.find(set => set.game === card.game && set.id === currentCardSetId);
    if ((card.game === 'pokemon' || displaySet.subgroup) && card.releaseDate && !displaySet.releaseDates) displaySet = {...displaySet,releaseDate:card.releaseDate};

    const expansionReferences = popupExpansionReferences(variants, activeVersion, image.language);
    const localPrint = localizedPrint(catalog.cards,card,image);
    const priceReferences = localPrint.id === card.id ? expansionReferences : [{...localPrint,productId:printScope(localPrint)}];
    const date=card.releaseDates?.[lang]||displaySet.releaseDates?.[lang]||
      (!card.releaseDates&&card.imageLanguage===lang&&(card.game==='pokemon'||displaySet.collection||displaySet.subgroup)&&card.releaseDate)||
      (!displaySet.releaseDates&&displaySet.releaseDate);
    const releaseStamp=date?`${card.estimatedRelease?'<span>Prevista</span> ':''}<time datetime="${esc(date)}" title="${esc(dateLabel(date)+(card.releaseDateDayDefault?' — giorno 1 convenzionale':card.releaseDateSharedJapanese?' — prima distribuzione giapponese':''))}">${shortDateLabel(date)}</time>`:'—';
    const flag=l=>{
      const cc=({en:'gb',ja:'jp',ko:'kr','zh-hant':'tw',de:'de',es:'es',it:'it',fr:'fr',pl:'pl',pt:'pt',nl:'nl'})[l];
      return cc?`<img class="print-flag" src="./popup/${cc}.png" alt="">`:'';
    };
    const languageOptions=available.map(l=>`<button type="button" data-image-language="${esc(l)}" aria-pressed="${lang===l}" ${available.length===1?'disabled':''} title="${esc(languageName(l))}" aria-label="${esc(languageName(l))}" data-no-i18n>${flag(l)}<span>${esc(l==='ja'?'JP':l.toUpperCase())}</span></button>`).join('');
    const mobile=available.length===1?flag(lang):`<div class="pk-languages">${languageOptions}</div>`;
    function originLabel(reference,fallback){
      const label=esc(popupExpansionLabel(reference,fallback));
      if(card.game!=='pokemon')return label;
      const set=catalog.sets.find(s=>s.game==='pokemon'&&s.id===reference.setId)||fallback;
      const symbol=reference.product?.symbol||set?.symbol;
      return (symbol?`<img class="origin-symbol" src="${esc(symbol)}" width="18" height="18" alt="">`:`<span class="origin-placeholder" aria-hidden="true">▱</span>`)+label;
    }
    const facts = [
      [card.game === 'onepiece' ? 'Serie' : 'Espansione', expansionReferences.map(reference => `<span class="expansion-reference"><a class="text-button" href="#catalogo/${card.game}/${encodeURIComponent(reference.setId)}" draggable="false" data-open-set="${esc(reference.setId)}" data-set-game="${card.game}">${originLabel(reference,displaySet)}</a></span>`).join(''), true],
      ['Uscita',releaseStamp,true],
      ['Illustratore', card.illustrator && !/^(?:N\.D\.|N\/A|unknown)$/i.test(card.illustrator) ? illustratorCredits(card.illustrator).map(name=>`<a href="#illustratore/${encodeURIComponent(illustratorSectionName(name))}" data-illustrator="${esc(illustratorSectionName(name))}">${esc(name)}</a>`).join(' &amp; ') : '—', true],
    ];
    const origins=variants.filter(v=>v.image===activeVersion.image);
    const previews=new Map();
    for(const v of variants){
      if(!previews.has(v.image)||v===activeVersion)previews.set(v.image,v);
    }
    const previewVersions = popupVariantPreviews([...previews.values()], activeVersion);
    if(origins.length>1){
      facts[0][1]=`<details class="origin-picker"><summary class="expansion-reference">${originLabel(expansionReferences[0],displaySet)}</summary><div>${origins.map(v=>`<button type="button" data-variant="${esc(v.id)}" data-variant-set="${esc(v.productId)}" aria-pressed="${v===activeVersion}">${originLabel(popupExpansionReferences(variants,v,lang)[0],v.product||displaySet)}</button>`).join('')}<a data-open-set="${esc(expansionReferences[0].setId)}" data-set-game="${card.game}" href="#catalogo/${card.game}/${encodeURIComponent(expansionReferences[0].setId)}"><span>Vai all’espansione selezionata</span> ↗</a></div></details>`;
    }
    if(card.game==='onepiece'){
      const source=activeVersion.provenanceLabel||activeVersion.product?.name;
      const macro=catalog.sets.find(s=>s.game===card.game&&s.id===activeVersion.setId);
      if(source&&macro&&source!==macro.name){
        facts[0][1]+='<span class="print-source">'+esc(source)+'</span>';
      }
      facts.unshift(facts.splice(1,1)[0]);
    }else if(card.game==='pokemon'){
      facts.push(facts.splice(1,1)[0]);
    }
    const printTypes = card.game === 'pokemon' ? pokemonPrintTypes(card) : '';
    const marketMarkup = `<div class="market-wrap"><dt class="market-label">Prezzi</dt><dd class="markets">
            <section class="market cm"><h3><img src="./popup/cm.png" alt="">Cardmarket <small>EUR</small></h3><div class="cardmarket-price-value" aria-live="polite">—</div></section>
            <section class="market usd"><h3><img src="./popup/tcg.ico" alt="">TCGplayer <small>USD</small></h3><div class="usd-value" aria-live="polite">—</div></section>
          </dd><dd class="market-history"><div class="history-plot"><span>—</span></div></dd></div>`;
    const variantItems = previewVersions.map(entry => {
      const other=entry;
      return `<div class="variant-row" data-render-key="${esc(JSON.stringify([entry.previewKey,entry.id,entry.productId,lang]))}"><button class="variant-thumb ${other.versionKey === activeVersion.versionKey ? 'selected' : ''}" data-variant="${esc(other.id)}" data-variant-set="${esc(other.productId || other.setId)}" title="${esc(other.variantLabel)}" aria-label="${esc(other.variantLabel)} — ${esc(cardPrintCode(other))}" aria-pressed="${other.versionKey === activeVersion.versionKey}"><img data-src="${esc(other.image)}" alt="" decoding="async"/><span>${esc(other.variantLabel)}</span></button><dl class="variant-prices"></dl></div>`;
    }).join('');
    const markup = `
      <div class="detail-body">
      <div class="detail-art"><div class="detail-image-frame"><button class="detail-image-open" data-enlarge-image aria-label="Schermo intero: ${esc(card.name)}"><img id="detail-image" fetchpriority="high" decoding="async" data-src="${esc(image.image)}" width="${image.width || card.imageWidth}" height="${image.height || card.imageHeight}" alt="${esc(card.name)} — ${esc(card.code)} — ${esc(languageName(image.language))}"/></button><div class="detail-image-actions"><button class="detail-fullscreen" data-enlarge-image>${icon('expand')}Schermo intero</button><a class="detail-new-tab" data-image-tab href="${esc(image.image)}" target="_blank" rel="noopener">Immagine in una nuova scheda${icon('external')}</a></div></div><p class="detail-image-hint">Tocca l’immagine per ingrandirla</p></div>
      <div class="detail-info">
        <nav class="detail-navigation page-controls" aria-label="Navigazione carte filtrate"><button class="icon-button" data-step="-1" aria-label="Carta precedente" ${filteredCardIds.length < 2 ? 'disabled' : ''}>${icon('left')}</button><span aria-live="polite">${filteredCardIndex + 1} / ${filteredCardIds.length}</span><button class="icon-button" data-step="1" aria-label="Carta successiva" ${filteredCardIds.length < 2 ? 'disabled' : ''}>${icon('right')}</button><button class="detail-close icon-button" data-card-back aria-label="Torna indietro">${icon('left')}${icon('close')}<span>Torna indietro</span></button></nav>
        <div class="detail-info-content">
        <header class="detail-heading">${favoriteMarkup(card,true,activeVersion.productId||card.setId,image.language)}<h2 id="detail-title">${esc(card.name)}</h2><div class="mobile-print">${mobile}</div><div class="language-switch" role="group" aria-label="Lingua della carta">${languageOptions}</div></header>
        <div class="detail-sections" role="group" aria-label="Scheda carta">
          <button type="button" data-section="info">Scheda carta</button>
          <button type="button" data-section="prices">${previewVersions.length>1?`<span>Prezzi e varianti</span> <small>${previewVersions.length}</small>`:"Prezzi"}</button>
        </div>
        <dl class="detail-facts">
          ${card.category !== 'DON!!' ? `<div class="card-identity-row"><dt>${card.game === 'pokemon' ? 'Numero' : 'Codice'}</dt><dd class="card-number">${esc(numbersLabel(localPrint)).replaceAll('N.D.','—')}</dd></div>${card.game==='pokemon'?'':`<div><dt>Rarità</dt><dd>${esc(factValue(cardRarities(card).join(' / '))).replaceAll('N.D.','—')}</dd></div>`}` : ''}
          ${card.game==='onepiece'&&card.artVersion?`<div class="art-version"><dt>Versione</dt><dd>V.${card.artVersion}</dd></div>`:''}
          ${facts.map(([name,value,markup])=>`<div><dt>${esc(name)}</dt><dd>${markup ? factValue(value) : esc(factValue(value))}</dd></div>`).join('')}
          ${card.game==='pokemon'?`<div class="pk-edition"><dl><div><dt>Rarità</dt><dd>${pokemonRarityMarkup(card,esc)}</dd></div>
          ${printTypes ? `<div class="print-types-row"><dt>Tipologie</dt><dd>${esc(printTypes)}</dd></div>` : ''}
          </dl></div>`:''}
          ${marketMarkup}
        </dl>
        <div class="card-extras" data-no-i18n></div>
        <form class="card-observation-form" data-card-id="${esc(card.id)}" data-product-set="${esc(currentCardSetId)}" data-product-id="${esc(currentCardProductId)}" data-version-key="${esc(card.id+':'+currentCardProductId)}" data-language="${esc(image.language)}"><label for="card-observation">Osservazioni</label><div class="observation-fields"><div class="observation-input"><textarea id="card-observation" name="text" maxlength="5000" rows="2" placeholder="Segnala un problema con questa variante" required>${esc(reviewDrafts.get(card.id+':'+currentCardProductId)?.text || '')}</textarea></div><button type="submit" class="secondary-button">Invia</button></div><p class="observation-status" role="status" aria-live="polite"></p></form>
        ${previewVersions.length > 1 ? `<section class="detail-variants" aria-label="Varianti"><div class="variant-list" tabindex="0" aria-label="Varianti disponibili">${variantItems}</div></section>` : ''}
      </div></div></div>`;
    const reuse=!dialog.hidden&&previous?.game===card.game;
    const variantsChanged = reuse ? patchPopupContent(dialog,markup) : (dialog.innerHTML = markup, true);
    const chart=dialog.querySelector('.history-plot');
    const factsBox=dialog.querySelector('.detail-facts');
    if(card.game==='pokemon'&&typeof ResizeObserver==='function'&&!factsBox._typeWidth){
      const expansion=factsBox.querySelector('.expansion-reference')?.closest('dd')?.parentElement;
      if(expansion){
        factsBox._typeWidth=new ResizeObserver(([entry])=>{
          const width=entry.borderBoxSize?.[0]?.inlineSize||expansion.offsetWidth;
          if(width)factsBox.style.setProperty('--types-min',width/2+'px');
        });
        factsBox._typeWidth.observe(expansion);
      }
    }
    Object.assign(chart,{usdReady:false,cmReady:false,guide:null,quote:null,product:null});
    globalThis.atlasExtras?.(dialog.querySelector('.card-extras'),card,image.language);
    renderCardmarketPrice($('.cardmarket-price-value', dialog), priceReferences, image.language);
    if(!preservePosition && mode!=='step')dialog.dataset.section='info';
    dialog.priceObserver?.disconnect();
    dialog.showVariantPrices=()=>{
      dialog.showVariantPrices=null;
      const rows=Array.from(dialog.querySelectorAll('.variant-row'));
      const renderRow=row=>{
        const entry=previewVersions[rows.indexOf(row)];
        const target=row.querySelector('.variant-prices');
        if(!entry||target.firstElementChild)return;
        const source=cardsById.get(entry.id)||entry;
        const printImage=entry.imageVersions[0];
        const print=localizedPrint(catalog.cards,source,printImage);
        const refs=print.id===source.id?popupExpansionReferences(variants,entry,printImage.language):[{...print,productId:printScope(print)}];
        target.innerHTML=marketMarkup;
        renderCardmarketPrice(target.querySelector('.cardmarket-price-value'),refs,printImage.language);
        globalThis.atlasVariantPrice?.(target,source,printImage.language);
      };
      if(typeof IntersectionObserver==='undefined')return rows.forEach(renderRow);
      dialog.priceObserver=new IntersectionObserver((entries,observer)=>{
        for(const entry of entries)if(entry.isIntersecting){
          observer.unobserve(entry.target);
          renderRow(entry.target);
        }
      },{rootMargin:'300px'});
      rows.forEach(row=>dialog.priceObserver.observe(row));
    };
    onOpen?.(card,currentCardProductId,image.language,mode,preservePosition);
    dialog.hidden=false;
    if (!preservePosition) $('.detail-close').focus({preventScroll:true});
    else if (hadVariantFocus && !document.activeElement.closest('.variant-list')) $('.variant-thumb.selected')?.focus({preventScroll:true});
    else if (mode==='language'&&globalThis.matchMedia?.('(max-width:700px)').matches) $('.mobile-print [aria-pressed=true]',dialog)?.focus({preventScroll:true});
    else if (hadLanguageFocus) $('[data-image-language][aria-pressed=true]')?.focus({preventScroll:true});

    $('.detail-body').scrollTop = popupScroll.body;
    const updatedVariants=$('.variant-list',dialog);
    if (updatedVariants) {
      updatedVariants.scrollLeft=popupScroll.left;
      updatedVariants.scrollTop=popupScroll.top;
    }
    stopDetailImage = loadVisibleImages($('.detail-art',dialog));
    if (variantsChanged||!sameArtwork) { stopVariantImages(); stopVariantImages = loadVisibleImages($('.detail-variants',dialog)); }
  }
  $('#card-dialog').addEventListener('pointerdown',event=>{
    if(!event.target.closest('.origin-picker'))$('.origin-picker[open]')?.removeAttribute('open');
    if (event.target.closest('.variant-thumb, .price-reference a')) event.preventDefault();
  });
  $('#card-dialog').addEventListener('close',()=>{
    $('#card-dialog').priceObserver?.disconnect();
    $('#card-dialog').showVariantPrices=null;
    openCard.request=(openCard.request||0)+1;
    $('.detail-facts')?._typeWidth?.disconnect();
    selectedPrints.clear();
    popupLanguage = undefined;
    stopDetailImage();
    stopVariantImages();
    onClose();
  });
  function selectPopupLanguage(language) {
    const {catalog, cardsById} = getCatalog();
    const card = cardsById.get(currentCardId);
    if (!card) return;
    if(language===popupLanguage)return;
    const lists=regionalLists(cardPopupVersions(catalog.cards,card,catalog.sets,catalog.products,true));
    const list=lists.get(language);
    if(!list?.length)return;
    const sameVersion=card.game==='pokemon'
      ?list.filter(v=>cardArtworkKey(v)===cardArtworkKey(card))
      :card.artVersion?list.filter(v=>v.artVersion===card.artVersion):[];
    const choices=sameVersion.length?sameVersion:list;
    const print=choices.find(v=>v.id===card.id&&v.productId===currentCardProductId)
      ||choices.find(v=>v.versionKey===selectedPrints.get(language))||choices[0];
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
