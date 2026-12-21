import {completeLines} from './effect-lines.mjs';
import {italian} from './italian.mjs';
import fs from 'node:fs';
import {supplement} from './japanese-promos.mjs';
import {parseHTML} from 'linkedom';
import {loadCatalog} from '../catalog.mjs';
// Bandai embeds printed attributes as unescaped text, e.g. <Slash>.
const preserveAttributes=s=>s.replace(/<(Slash|Strike|Ranged|Wisdom|Special|Tranche|Frappe|Distance|Sagesse|Spécial)>/gi,'＜$1＞');
const dir='temp/opwork/',read=f=>JSON.parse(fs.readFileSync(dir+f)),write=(f,key,data)=>fs.writeFileSync('public/'+f+'.js','globalThis.'+key+'='+JSON.stringify(data).replaceAll('<','\\u003c')+';\n');
const cards=(await loadCatalog()).cards.filter(c=>c.game==='onepiece'),codes=new Set(cards.map(c=>c.code)),rules={},byPrint={},frTypes={},fr={},sources={};
for(const file of fs.readdirSync(dir).filter(x=>/^(en569|fr622)\d{3}\.html$/.test(x)).sort()){
 const page=fs.readFileSync(dir+file,'utf8');
 for(const [html,id] of page.matchAll(/<dl class="modalCol" id="([^"]+)">[\s\S]*?<\/dl>/g)){
  const code=id.split('_')[0];if(!codes.has(code))continue;
  const doc=parseHTML(preserveAttributes(html).replace(/<h3>.*?<\/h3>/gs,'').replace(/<br[^>]*>/gi,'\n')).document;
  const val=k=>doc.querySelector('.'+k)?.textContent.trim().replace(/\s*\n\s*/g,'\n').replace(/^[-ー]$/,'')||'';
  const [num,rarity,type]=[...doc.querySelectorAll('.infoCol span')].map(e=>e.textContent.trim());
  if(!type)continue;
  const text=val('text'),trigger=val('trigger').replace(/^\[Trigger\]\s*/,'');
  if(file.startsWith('fr')){if(!frTypes[code]||id===code)frTypes[code]=val('feature');if(!fr[code]||id===code)fr[code]=[text,trigger];continue}
  const data={subtype:val("feature"),type,rarity,color:val('color'),cost:val('cost'),power:val('power'),counter:val('counter'),attribute:val('attribute'),block:val('block'),text,trigger};
  if(!rules[code]||id===code)rules[code]=data;
  byPrint[id]=[data.block,rarity];
 }
}
for(const [code,row] of Object.entries(rules))if(fr[code])row.fr=fr[code];
for(const group of read('groups.json').results){
 const id=group.groupId;
 for(const p of read(id+'products.json').results){
  const fields=Object.fromEntries(p.extendedData.map(x=>[x.name,x.value]));
  const code=fields.Number;if(!codes.has(code))continue;
  if(rules[code]&&!rules[code].subtype&&fields.Subtypes)rules[code].subtype=fields.Subtypes;
  if(!rules[code]&&fields.CardType)rules[code]={subtype:fields.Subtypes,type:fields.CardType.toUpperCase(),color:fields.Color,cost:fields.Cost,power:fields.Power,counter:fields.Counterplus,attribute:fields.Attribute,text:fields.Description&&preserveAttributes(fields.Description).replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,''),source:'TCGplayer'};
 }
}
for(const file of ['sets.json','st.json','promo.json'])if(fs.existsSync(dir+file))for(const x of read(file)){
 const k=x.card_set_id;if(rules[k]&&!rules[k].subtype)rules[k].subtype=x.sub_types;if(!codes.has(k)||rules[k]?.text||!x.card_text||rules[k]&&!rules[k].source)continue;
 rules[k]={...rules[k],subtype:rules[k]?.subtype||x.sub_types,type:x.card_type?.toUpperCase(),color:x.card_color,power:x.card_power,cost:x.life||x.card_cost,counter:x.counter_amount,attribute:x.attribute,text:x.card_text,source:'OPTCG API'};
}
for(const file of fs.readdirSync(dir).filter(x=>/^(P|EB06)-\d+\.html$/.test(x))){
 const doc=parseHTML(fs.readFileSync(dir+file,'utf8').replace(/<br\s*\/?>/gi,'\n')).document;
 const code=file.split('.')[0];
 if(!doc.querySelector('h1')?.textContent.includes(code))continue;
 const v=Object.fromEntries([...doc.querySelectorAll('.stat')].map(e=>[e.querySelector('dt').textContent,e.querySelector('dd').textContent.trim()]));
 for(const span of doc.querySelectorAll('.effect .kw'))span.textContent='['+span.textContent+']';
 const [text,trigger]=[...doc.querySelectorAll('.effect')].map(x=>x.textContent.trim());
 const feature=[...doc.querySelectorAll('th')].find(th=>th.textContent.trim()==='Feature')?.nextElementSibling?.textContent.trim();
 if(v.Type)rules[code]={subtype:feature||rules[code]?.subtype,type:v.Type.toUpperCase(),color:[...doc.querySelectorAll('.stats .dchip')].map(x=>x.textContent).join('/'),rarity:v.Rarity,attribute:v.Attribute,cost:v.Life||v.Cost,power:v.Power,counter:v.Counter,block:v.Block,text,trigger,source:'OP.TCG'};
}
// The Bandai English feed repeats OP11-019 for X Calibur. Confirmed
// against the French printing, TCGplayer and optcgassistant.com/en/cards/OP11-020.
if(rules['OP11-020']?.text && rules['OP11-020'].text===rules['OP11-019']?.text){
  rules['OP11-020'].text="[Main] Give up to 2 of your opponent's Characters −2000 power during this turn. Then, up to 1 of your {Navy} type Characters gains +1000 power during this turn.";
  rules['OP11-020'].trigger="K.O. up to 1 of your opponent's Characters with 4000 power or less.";
}
supplement(rules);italian(rules);
// Reuse only full, identical source texts with one unambiguous translation.
for(const lang of ['fr','it']){
 for(const [i,field] of ['text','trigger'].entries()){
  const exactTexts=new Map();
  for(const r of Object.values(rules)){
   const key=r[field],value=r[lang]?.[i];
   if(!key||!value)continue;
   if(!exactTexts.has(key))exactTexts.set(key,value);
   else if(exactTexts.get(key)!==value)exactTexts.set(key,null);
  }
  for(const r of Object.values(rules)){
   const value=exactTexts.get(r[field]);
   if(value&&!r[lang]?.[i])(r[lang]??=[])[i]=value;
  }
 }
}
const translatedTriggers=JSON.parse(fs.readFileSync(new URL('./french-triggers.json',import.meta.url)));
for(const r of Object.values(rules)){
 delete r.source;
 if(!r.fr?.[1]&&translatedTriggers[r.trigger])(r.fr??=[])[1]=translatedTriggers[r.trigger];
}
const leaders=JSON.parse(fs.readFileSync(new URL('./french-leaders.json',import.meta.url)));
for(const [code,r] of Object.entries(rules)){
 if(frTypes[code])r.subtypeFr=frTypes[code];
 if(!r.fr?.[0]&&leaders[code]&&r.type==='LEADER')(r.fr??=[])[0]=leaders[code];
}
const starters=JSON.parse(fs.readFileSync(new URL('./french-starters.json',import.meta.url)));
const effects=JSON.parse(fs.readFileSync(new URL('./french-effects.json',import.meta.url)));
for(const [code,value] of Object.entries({...starters,...effects})){
 const row=rules[code];
 if(row?.text&&!row.fr?.[0])(row.fr??=[])[0]=value;
}
completeLines(rules);
// Keep the unofficial Italian layer out of Hosting by default.
const itArchive={};
for(const [code,row] of Object.entries(rules)){
 if(row.it)itArchive[code]=row.it;
 if(!process.argv.includes('--include-italian'))delete row.it;
}
fs.writeFileSync(new URL('./italian-draft.json',import.meta.url),JSON.stringify(itArchive,null,2)+'\n');
// Unnumbered event leaders share the effect, but the life total is print-specific.
const eventLife={'op-optcg-p-monkey-d-luffy-leader-4-anniv':5,'op-optcg-p-monkey-d-luffy-4':5,'op-optcg-p-monkey-d-luffy-01':4,'op-optcg-p-monkey-d-luffy-02':4,'op-optcg-p-monkey-d-luffy-01-sealed-battle-2024-vol2':5};
const eventLeader={type:'LEADER',subtype:'Straw Hat Crew',subtypeFr:'Équipage de Chapeau de paille',attribute:'Strike',power:'5000',color:'Red/Green/Blue/Purple/Black/Yellow',text:'This Leader can only be used in designated events according to the rules.\nThis Leader is treated as a card with all card names, types, and attributes according to the rules.',fr:['Ce Leader ne peut être utilisé que lors des événements désignés par les règles.\nSelon les règles, ce Leader est considéré comme une carte possédant tous les noms de carte, tous les types et tous les attributs.']};
const byCard=Object.fromEntries(Object.entries(eventLife).map(([id,cost])=>[id,{...eventLeader,cost:String(cost)}]));
const prints={};
for(const c of cards){
 const scan=c.image.split('/').pop().split('.')[0].replace('_','-');
 const print=byPrint[c.id.slice(3)]||byPrint[scan];
 if(print&&print[0]!==rules[c.code]?.block)prints[c.id]=print[0];
}
// Zero is blank in Bandai's HTML for these events. Don't infer costs for future cards.
for(const code of 'OP04-016 OP02-068 OP03-072 OP03-097 OP05-037 OP06-115 OP12-016 OP12-017 OP12-018 OP12-019 OP13-076 EB04-009 OP15-074 OP15-075 OP15-076 OP15-077 OP15-078 OP15-096 OP16-020 OP17-038 OP17-055 OP17-056 OP17-076 OP18-059 OP18-116 EB05-040'.split(' ')){
  const card=rules[code];
  if(card?.type==='EVENT' && !card.cost)card.cost='0';
}
rules['OP15-096'].block='4';
delete prints['op-OP15-096'];
write('onepiece-game','ATLAS_GAME',{rules,prints,byCard});
console.log(Object.keys(rules).length);
