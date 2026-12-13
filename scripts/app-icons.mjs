// Optional build tool; the site and CI use the generated, committed assets.
import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sharp=createRequire(import.meta.url)(process.env.TCG_SHARP_MODULE||'sharp');
const favicon=await readFile(path.join(root,'public/favicon.svg'),'utf8');
const symbol=favicon.slice(favicon.indexOf('<g '),favicon.indexOf('</g>')+4);
// Keep the points of the symbol inside the maskable icon's safe area.
const icon=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="-16 -16 189 189"><defs><linearGradient id="navy" x2="1" y2="1"><stop stop-color="#1b385d"/><stop offset="1" stop-color="#101e35"/></linearGradient></defs><rect x="-16" y="-16" width="189" height="189" fill="url(#navy)"/>${symbol}</svg>`);
for(const size of [192,512]){
  await sharp(icon).resize(size,size).png({compressionLevel:9}).toFile(path.join(root,'public/logos/app_icon_'+size+'.png'));
}
