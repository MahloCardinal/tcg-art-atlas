(function(root){
  'use strict';
  const KEY='tcg-art-atlas.ui-language',records=new WeakMap();
  const dictionaries=root.TCG_TRANSLATIONS||{}, sources=dictionaries.en||{};
  const locales={en:'en-GB',it:'it-IT',fr:'fr-FR'};
  const reverse=new Map();
  for(const dictionary of Object.values(dictionaries)){
    for(const [source,target] of Object.entries(dictionary)){
      if(!source.includes('{')&&source!==target&&!reverse.has(target))reverse.set(target,source);
    }
  }
  const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const fill=(pattern,values)=>pattern.replace(/\{(\w+)\}/g,(_,name)=>values[name]??'{'+name+'}');
  function compile(value){
    const names=[];
    const regex=new RegExp('^'+value.split(/(\{\w+\})/).map(part=>{
      if(!/^\{\w+\}$/.test(part))return escape(part);
      const name=part.slice(1,-1);names.push(name);
      return name==='count'?'([\\d.,]+)':name==='day'?'(\\d{1,2})':name==='year'?'(\\d{4})':'(.+?)';
    }).join('')+'$');
    return {names,regex};
  }
  const patterns=Object.keys(sources).filter(source=>source.includes('{')).map(source=>{
    const targets=Object.values(dictionaries).map(dictionary=>compile(dictionary[source]||source));
    return {source,original:compile(source),targets};
  });
  patterns.sort((a,b)=>b.source.replace(/\{\w+\}/g,'').length-a.source.replace(/\{\w+\}/g,'').length);
  let language='en';
  function canonical(text){
    if(Object.hasOwn(sources,text))return text;
    if(reverse.has(text))return reverse.get(text);
    for(const pattern of patterns){
      for(const {regex,names} of pattern.targets){
        const match=text.match(regex);
        if(match)return fill(pattern.source,Object.fromEntries(names.map((name,i)=>[name,match[i+1]])));
      }
    }
    if(text.includes(': ')){
      const at=text.indexOf(': '),head=text.slice(0,at).trimEnd(),tail=text.slice(at+2),source=reverse.get(head)||head;
      if(Object.hasOwn(sources,source))return source+': '+(/^Lista /.test(source)?tail:canonical(tail));
    }
    return text;
  }
  function translate(source,values){
    const dictionary=dictionaries[language]||{};
    if(values)return fill(dictionary[source]||source,values);
    if(language==='it')return source;
    if(Object.hasOwn(dictionary,source))return dictionary[source];
    for(const pattern of patterns){
      const match=source.match(pattern.original.regex);
      if(match)return fill(dictionary[pattern.source]||pattern.source,Object.fromEntries(pattern.original.names.map((name,i)=>[name,match[i+1].split(' — ').map((part,j)=>j>0?translate(part):part).join(' — ')])));
    }
    // Tooltips consist of independent UI phrases and unmodified source names.
    if(source.includes(': ')){const at=source.indexOf(': '),head=source.slice(0,at),tail=source.slice(at+2);if(Object.hasOwn(dictionary,head))return translate(head)+': '+(/^Lista /.test(head)?tail:translate(tail));}
    if(source.includes('; '))return source.split('; ').map(part=>translate(part)).join('; ');
    if(source.includes(' — '))return source.split(' — ').map((part,i)=>i>0?translate(part):part).join(' — ');
    if(source.includes(' / '))return source.split(' / ').map(part=>translate(part)).join(' / ');
    if(source.includes(' · '))return source.split(' · ').map(part=>translate(part)).join(' · ');
    return source;
  }
  const excluded='script,style,.locale-switch,[data-no-i18n],.card-name,.card-subtitle,.illustrator-name,#illustrator-title,#detail-title,#account-name,#favorite-list,#purchase-list,#favorite-list-choices,#favorite-card-label,.variant-thumb,.expansion-name,.expansion-wordmark';
  const excludedText=excluded+',textarea,.choice-select[data-select$="-list"]';
  function localizeValue(node,key,value,write){
    const before=records.get(node)||{},record=before[key];
    const source=record&&record.last===value?record.source:canonical(value);
    const stage=(node.nodeType===3?node.parentElement:node)?.matches?.('[data-facet="stages"][value="Basic"]');
    const space=source.match(/^(\s*)([\s\S]*?)(\s*)$/),translated=space[1]+(stage && language==='en'?'Basic':translate(space[2]))+space[3];
    before[key]={source,last:translated};records.set(node,before);
    if(value!==translated)write(translated);
  }
  function apply(node){
    if(!node)return;
    if(node.nodeType===3){
      if(node.data.trim()&&!node.parentElement?.closest(excludedText))localizeValue(node,'text',node.data,value=>{node.data=value;});
      return;
    }
    if(node.nodeType!==1&&node.nodeType!==9)return;
    if(node.nodeType===1){
      if(node.matches(excluded)||node.closest('[data-no-i18n]'))return;
      for(const name of ['aria-label','placeholder','title','alt'])if(node.hasAttribute(name))localizeValue(node,name,node.getAttribute(name),value=>node.setAttribute(name,value));
      if(node.matches('input[type="search"][placeholder]') && node.parentElement?.classList.contains('search-input')){
        node.parentElement.dataset.hint=node.placeholder;
      }
    }
    for(const child of node.childNodes||[])apply(child);
  }
  function setLanguage(next,{persist=true}={}){
    if(!Object.hasOwn(locales,next))return;
    language=next;
    if(persist)try{root.localStorage?.setItem(KEY,next);}catch{}
    if(root.document){
      root.document.documentElement.lang=next;
      root.document.documentElement.style.setProperty('--image-error-label',JSON.stringify(translate('Immagine non disponibile')));
      apply(root.document.documentElement);
      for(const button of root.document.querySelectorAll('[data-ui-language]'))button.setAttribute('aria-pressed',String(button.dataset.uiLanguage===next));
      for(const group of root.document.querySelectorAll('.locale-switch'))group.setAttribute('aria-label',translate('Lingua del sito'));
      for(const picker of root.document.querySelectorAll('.locale-picker')){
        const selected=picker.querySelector('[data-ui-language="'+next+'"] .print-flag');
        if(!selected)continue;
        picker.querySelector('.locale-current').replaceChildren(selected.cloneNode(true));
        picker.querySelector('summary').setAttribute('aria-label',translate('Lingua del sito')+': '+selected.closest('button').title);
      }
      root.document.dispatchEvent(new CustomEvent('tcg:language-change',{detail:{language:next}}));
    }
  }
  function start(){
    try{const saved=root.localStorage?.getItem(KEY);if(Object.hasOwn(locales,saved))language=saved;}catch{}
    setLanguage(language,{persist:false});
    root.document.addEventListener('click',event=>{const button=event.target.closest('[data-ui-language]');if(button){setLanguage(button.dataset.uiLanguage);const picker=button.closest('.locale-picker');if(picker&&!picker.closest('.site-menu-panel')&&!root.matchMedia?.('(max-width:700px)').matches)picker.open=false;}});
    if(root.MutationObserver)new root.MutationObserver(changes=>{
      for(const change of changes){
        if(change.type==='childList')for(const node of change.addedNodes)apply(node);
        else apply(change.target);
      }
    }).observe(root.document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','placeholder','title','alt']});
  }
  root.TCG_I18N={t:translate,apply,setLanguage,get language(){return language;},get locale(){return locales[language];}};
  if(root.document){if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',start,{once:true});else start();}
})(globalThis);
