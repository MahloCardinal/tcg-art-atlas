import fs from 'node:fs';import vm from 'node:vm';import {loadCatalog} from '../catalog.mjs';import {series} from './series-data.mjs';
let d=await loadCatalog(),products=new Map(d.products.map(x=>[x.game+':'+x.id,x])),api=vm.runInNewContext(['catalog-core','card-detail'].map(f=>fs.readFileSync('public/'+f+'.js','utf8')).join('\n')+';({catalogPrints,cardPopupVersions,selectPopupVersion,cardArtworkKey,filterCards})');
let cards=d.cards.filter(c=>c.game==='onepiece').flatMap(c=>api.catalogPrints(c,products)),by=new Map(cards.map(x=>[x.id,x])),visited=new Set,fail=[],groups=new Map();
for(let c of cards){
let k=api.cardArtworkKey(c);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(c)}
let vn=0,bilingual=0;
for(let [k,g] of groups){
let versions=api.cardPopupVersions(cards,g[0],d.sets,d.products);vn+=versions.length;bilingual+=versions.filter(v=>v.imageVersions.length>1).length;
for(let c of g){let v=api.selectPopupVersion(versions,c.id,c.productVersions[0].productId);if(!v||!v.imageVersions.some(x=>x.language===c.imageLanguage))fail.push(c.id)}
}
console.log('prints',cards.length,'popup entries',vn,'bilingual',bilingual,'errors',fail.length,fail.slice(0,12));
let op=cards.filter(c=>c.id.startsWith('op-optcg-'));console.log('errors new',op.filter(c=>fail.includes(c.id)).length);let empty=[];
for(let s of d.sets.filter(s=>s.game==='onepiece'))if(!api.filterCards(cards,{game:'onepiece',art:'all',sets:['onepiece:'+s.id]}).length)empty.push(s.id);
console.log('empty sets',empty);
for(let sample of ['op-EB04-preview-EB04-001','op-TCG580056','op-TCG727895','op-OP06-022_p3','op-TCG539174','op-TCG584366']){let c=by.get(sample);let v=api.selectPopupVersion(api.cardPopupVersions(cards,c,d.sets,d.products),c.id,c.productVersions[0].productId);console.log(sample,v.setId,v.imageVersions.map(x=>x.language).join(' '),v.marketLinks?.en)}
let links=JSON.parse(fs.readFileSync('utility/optcg/linked.json')),coded=new Map(series.flatMap(s=>s.cards.map(c=>[c.id,c.code])));console.log('links',links.length,'errors',links.filter(([s,id,c])=>coded.get(id)!==by.get(c)?.code).length);
let wrong=cards.filter(c=>c.category==='DON!!'&&c.code!=='DON!!');console.log('don mismatch',wrong.length);


