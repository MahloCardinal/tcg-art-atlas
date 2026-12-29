import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {loadPokemonBindings,savePokemonBindings} from './pokemon-bindings.mjs';
test('Le associazioni divise conservano dati e ordine e rifiutano percorsi esterni o prodotti duplicati',async()=>{
  const base=path.resolve(os.tmpdir()),directory=await mkdtemp(path.join(base,'tcg-bindings-'));
  if(!directory.startsWith(base+path.sep))throw Error('Percorso temporaneo inatteso');
  try{
    const file=path.join(directory,'bindings.json'),table={schemaVersion:1,notes:'kept',sharedProducts:{1:{images:['a']}},markets:{one:{bindings:[{idProduct:1,image:'a'.repeat(60)}]},two:{bindings:[{idProduct:2,image:'b'.repeat(60)}]}}};
    await savePokemonBindings(table,file,{maxPartBytes:220});assert.deepEqual(await loadPokemonBindings(file),table);
    const manifest=JSON.parse(await readFile(file,'utf8'));assert.equal(manifest.markets,undefined);assert.equal(manifest.marketFiles.length,2);
    await writeFile(file,JSON.stringify({...manifest,marketFiles:['../outside.json']}));await assert.rejects(loadPokemonBindings(file),/Manifesto/);
    await writeFile(file,JSON.stringify(manifest));await writeFile(path.join(directory,manifest.marketFiles[1]),JSON.stringify({one:table.markets.one}));await assert.rejects(loadPokemonBindings(file),/duplicato/);
  }finally{await rm(directory,{recursive:true,force:true});}
});

test('TCGplayer distingue suffissi, Shiny Vault e collezioni TG/GG per prodotto e finitura',async()=>{
 const {parseUsd,auditUsd}=await import('./tcgplayer.mjs');
 const map=JSON.parse(await readFile(new URL('./pokemon-usd-bindings.json',import.meta.url),'utf8'));
 const guide=parseUsd(await readFile(new URL('../public/pokemon-usd.js',import.meta.url),'utf8'));
 auditUsd(guide,map);
 assert.deepEqual(map['pk-cc_sv-black-star-promos-no-500'],[595035,1528,'Holofoil']);
 assert.deepEqual(map['pk-cc_miscellaneous-promos-shadow-lugia'],[127168,1528,'Normal']);
 for(const [key,[,,finish]] of Object.entries(map))assert.equal(guide.quotes[key][2],finish,key);
 for(const [key,id,group] of [
   ['sun-moon-123-v-reverse-holo-league-cup-stamp',131740,1539],
   ['sun-moon-123-v-reverse-holo-staff-league-cup-stamp',131739,1539],
   ['celestial-storm-24-v-reverse-holo-3rd-place-league-challenge-stamp',174507,1539],
   ['ultra-prism-88-v-cosmos-holo-ultra-prism-stamp',212993,1938],
   ['scarlet-violet-166-v-reverse-holo-regional-championships-stamp',499381,1539],
   ['scarlet-violet-166-v-reverse-holo-staff-regional-championships-stamp',499385,1539],
   ['scarlet-violet-181-v-reverse-holo-staff-championships-europe-stamp',557105,1539],
   ['scarlet-violet-181-v-reverse-holo-staff-championships-north-america-stamp',557107,1539],
   ['mega-evolution-base-set-001',654340,24380],['ascended-heroes-001',675813,24541],
   ['me-black-star-promos-017',663193,24451],['xy-black-star-promos-xy05',90670,1451],
   ['pop-series-1-1',83905,1422],
   ['team-up-152',183954,2377],['team-up-152a',211520,1539],['team-up-152b',216702,1938],
   ['hidden-fates-sv67',197821,2594],['shining-fates-sv122',232518,2781],
   ['brilliant-stars-tg30',264234,3020],['astral-radiance-tg30',272502,3068],
   ['lost-origin-tg30',284303,3172],['silver-tempest-tg30',452049,17674],['crown-zenith-gg70',478101,17689]
 ])assert.deepEqual(map['pk-cc_'+key].slice(0,2),[id,group]);
});
