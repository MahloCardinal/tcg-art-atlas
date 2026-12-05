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
