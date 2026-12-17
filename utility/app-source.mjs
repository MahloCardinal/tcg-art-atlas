import {readFile} from 'node:fs/promises';
import {Script, createContext} from 'node:vm';

// Keep the runtime compatible with file:// and mirror the browser's deferred script order.
const files=['catalog-core.js','lists.js','prices.js','card-detail.js','app.js'];
const read=name=>readFile(new URL('../public/'+name,import.meta.url),'utf8');
const html=await read('index.html');
const ordered=[...html.matchAll(/<script defer src="\.\/([^"]+)"><\/script>/g)]
  .map(match=>match[1]).filter(file=>files.includes(file));
if(ordered.join()!==files.join())throw Error('Script mancanti, duplicati o fuori ordine in index.html');
const sources=await Promise.all(ordered.map(read));
const context=createContext({Intl,URL});
for(const [i,source] of sources.entries())new Script(source,{filename:ordered[i]}).runInContext(context);

// Some DOM fixtures still extract a group of listeners from the entry point.
export const appSource=sources.join('\n').replaceAll('\r\n','\n');
