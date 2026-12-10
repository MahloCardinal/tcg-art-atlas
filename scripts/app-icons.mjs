// Optional build tool; the site and CI use the generated, committed assets.
import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sharp=createRequire(import.meta.url)(process.env.TCG_SHARP_MODULE||'sharp');
const wordmark=await readFile(path.join(root,'public/logos/app_wordmark.svg'),'utf8');
const paths=wordmark.slice(wordmark.indexOf('>')+1,wordmark.lastIndexOf('</svg>'));
const icon=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><defs><linearGradient id="navy" x2="1" y2="1"><stop stop-color="#1b385d"/><stop offset="1" stop-color="#101e35"/></linearGradient></defs><rect width="512" height="512" fill="url(#navy)"/><g transform="translate(56 112)">${paths}</g></svg>`);
for(const size of [192,512])await sharp(icon).resize(size,size).png({compressionLevel:9}).toFile(path.join(root,`public/logos/app_icon_${size}.png`));
console.log('Icone web app rigenerate a 192 e 512 pixel dalla scritta vettoriale.');
