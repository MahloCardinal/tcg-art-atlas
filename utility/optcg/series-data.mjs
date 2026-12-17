import fs from 'node:fs';
fs.mkdirSync('temp',{recursive:true});
export const series=fs.readFileSync(new URL('./series.jsonl',import.meta.url),'utf8').trim().split('\n').map(line=>JSON.parse(line));
