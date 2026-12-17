import test from 'node:test';
import assert from 'node:assert/strict';
import {translateEffect} from './italian.mjs';
import '../../public/onepiece-game.js';
test('La ricerca completa ha precedenza sulla frase finale',()=>{
 const text=ATLAS_GAME.rules['OP01-016'].text;
 const value=translateEffect(text);
 assert.match(value,/Straw Hat Crew/);
 assert.match(value,/Nami/);
 assert.match(value,/in fondo/);
 assert.equal(translateEffect(text+' Extra unknown text.'),undefined);
});
import {readFileSync} from 'node:fs';
const draft=JSON.parse(readFileSync(new URL('./italian-draft.json',import.meta.url)));
test('Leader dei primi diciotto set e segnaposto',()=>{
 for(const [code,live] of Object.entries(ATLAS_GAME.rules)){
  if(live.it)assert.deepEqual(live.it,draft[code]);
  const row={...live,it:draft[code]};
  if(/^OP(?:0[1-9]|1[0-8])-/.test(code)&&row.type==='LEADER')for(const lang of ['it','fr'])assert.ok(row[lang]?.[0],code);
  if(row.trigger)for(const lang of ['it','fr'])assert.ok(row[lang]?.[1],code);
  for(const s of row.it||[])if(s)assert.doesNotMatch(s,/[\x01\x02]|undefined/,code);
 }
});
