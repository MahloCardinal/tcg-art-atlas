// Optional build tool; the site and CI use the generated, committed assets.
import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sharp=createRequire(import.meta.url)(process.env.TCG_SHARP_MODULE||'sharp');
const logo=path.join(root,'public/logos/tcg_art_atlas_logo.webp');
for(const size of [192,512]){
  const overlay=await sharp(logo).resize({width:Math.round(size*.76),height:Math.round(size*.60),fit:'inside'}).png().toBuffer();
  await sharp({create:{width:size,height:size,channels:4,background:'#101e35'}}).composite([{input:overlay,gravity:'center'}]).png({compressionLevel:9}).toFile(path.join(root,'public/logos/app_icon_'+size+'.png'));
}
