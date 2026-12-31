// Optional build tool; the site and CI use the generated, committed assets.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sharp=createRequire(import.meta.url)(process.env.TCG_SHARP_MODULE||'./optcg/node_modules/sharp');
const icon=path.join(root,'public/logos/app_icon.webp');
for(const size of [192,512]){
  const mask=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" rx="${size*0.2}" fill="white"/></svg>`);
  await sharp(icon).resize(size,size).composite([{input:mask,blend:'dest-in'}]).png({compressionLevel:9,palette:true,quality:96}).toFile(path.join(root,'public/logos/app_icon_'+size+'.png'));
}
