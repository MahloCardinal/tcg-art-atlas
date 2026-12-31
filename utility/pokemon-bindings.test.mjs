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
 for(const [key,pid,group] of [
   ['ex-battle-stadium-73',125110,1853],
   ['sm-trainer-kit-alolan-ninetales-4',168240,2208], // Deck stamp 11
   ['sm-trainer-kit-alolan-sandslash-19',168208,2208], // Deck stamp 14, not 29
   ['roaring-skies-92a',133815,1938],['breakthrough-146a',177166,1938],
   ['breakpoint-98a',177167,1938],['breakpoint-107a',133814,1938]
 ])assert.deepEqual(map['pk-cc_'+key],[pid,group,'Normal']);
 assert.deepEqual(map['pk-cc_my-first-battle-pikachu'],[524061,23330,'Normal']);
 assert.deepEqual(map['pk-cc_nintendo-black-star-promos-005'],[87608,1423,'']);
 assert.deepEqual(map['pk-cc_nintendo-black-star-promos-016'],[153316,1423,'Normal']);
 assert.deepEqual(map['pk-cc_bw-black-star-promos-bw29'],[90355,1407,'Holofoil']);
 for(const [number,pid] of [[33,96883],[60,96885]])
   assert.deepEqual(map['pk-cc_bw-black-star-promos-bw'+number],[pid,1407,'Normal']);
 const grass=[
   [2005,178489,1539],[2006,220260,1539],[2007,131069,1539],
   [2010,145559,1539],[2011,149393,1539],[2013,135027,1840],
   [2017,127381,1863],[2019,184429,2377],[2022,264247,2948]
 ];
 for(const [year,pid,group] of grass)
   assert.deepEqual(map['pk-cc_'+year+'-energies-grass-energy'],[pid,group,'Normal']);
 assert.deepEqual(map['pk-cc_2019-energies-lightning-energy'],[184430,2377,'Normal']);
 const swsh={fighting:208032,fire:208033,grass:208034,lightning:208035,water:208038,fairy:209565};
 for(const [type,pid] of Object.entries(swsh))
   assert.deepEqual(map['pk-cc_2020-energies-'+type+'-energy'],[pid,2585,'Normal']);
 assert.deepEqual(map['pk-cc_poke-card-creator-pack-1'],[162268,2214,'']);
 assert.deepEqual(map['pk-cc_skyridge-h1'],[83498,1372,'']);
 assert.deepEqual(map['pk-cc_30th-celebration-009-vulpix'],[716443,24722,'Holofoil']);
 assert.deepEqual(map['pk-cc_30th-celebration-009-basic-grass-energy'],[713248,24461,'Holofoil']);
 assert.deepEqual(map['pk-cc_mega-evolution-basic-energy-001'],[656263,24461,'Normal']);
 assert.deepEqual(map['pk-cc_southern-islands-1'],[46466,648,'Reverse Holofoil']);
 assert.deepEqual(map['pk-cc_2023-world-championships-deck-psychic-elegance-005'],[542054,2282,'Normal']);
 assert.deepEqual(map['pk-cc_ex-dragon-15-v-cosmos-holo-winner-stamp'],[240133,1539,'Holofoil']);
 assert.deepEqual(map['pk-cc_noble-victories-11-v-crosshatch-holo-staff-regional-championships-stamp'],[126199,1539,'Reverse Holofoil']);
 for(const [i,place] of ['1st','2nd','3rd','4th'].entries()){
   assert.deepEqual(map['pk-cc_dark-explorers-4-v-crosshatch-holo-'+place+'-place-league-challenge-stamp'],[212988+i,1539,'Reverse Holofoil']);
 }
 assert.deepEqual(map['pk-cc_ex-delta-species-41'],[84905,1429,'Normal']);
 assert.deepEqual(map['pk-cc_generations-rc1'],[113742,1729,'Normal']);
 for(const [color,pid] of Object.entries({r:717607,g:717608,b:717609})){
   assert.deepEqual(map['pk-cc_30th-celebration-'+color],[pid,24722,'Holofoil']);
 }
 assert.deepEqual(map['pk-cc_sv-black-star-promos-no-500'],[595035,1528,'Holofoil']);
 assert.deepEqual(map['pk-cc_miscellaneous-promos-shadow-lugia'],[127168,1528,'Normal']);
 for(const [key,[,,finish]] of Object.entries(map))assert.equal(guide.quotes[key][2],finish,key);
 for(const [key,id,group] of [
   ['temporal-forces-119-v-cosmos-holo-ebgames-stamp',550633,2374],
   ['temporal-forces-119-v-cosmos-holo-gamestop-stamp',543954,2374],
   ['twilight-masquerade-146-v-reverse-cosmos-holo-professor-program-stamp',718143,2332],
   ['twilight-masquerade-146-v-reverse-cosmos-holo-top-8-professor-program-stamp',718146,2332],
   ['stellar-crown-132-v-reverse-holo-regional-championships-stamp',617800,1539],
   ['stellar-crown-132-v-reverse-holo-staff-regional-championships-stamp',617801,1539],
   ['surging-sparks-187-v-reverse-holo-regional-championships-stamp',617802,1539],
   ['surging-sparks-187-v-reverse-holo-staff-regional-championships-stamp',617803,1539],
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
