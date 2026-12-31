import{test}from'node:test';import assert from'node:assert/strict';import{readFile}from'node:fs/promises';
test('La web app usa icone nitide e il logo originale dell’header',async()=>{
const root=new URL('../public/',import.meta.url),manifest=JSON.parse(await readFile(new URL('manifest.webmanifest',root),'utf8')),html=await readFile(new URL('index.html',root),'utf8'),favicon=await readFile(new URL('logos/app_icon.webp',root));
assert.equal(manifest.display,'standalone');assert.equal(manifest.name,'TCG Art Atlas');assert.deepEqual(manifest.icons.map(i=>i.sizes),['192x192','512x512']);
for(const icon of manifest.icons){const bytes=await readFile(new URL(icon.src.split('?')[0],root)),size=Number(icon.sizes.split('x')[0]);assert.equal(bytes.toString('hex',0,8),'89504e470d0a1a0a');assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);assert.ok(bytes.length<100000);assert.match(icon.purpose,/maskable/);}
assert.match(html,/rel="manifest"/);assert.match(html,/rel="apple-touch-icon"/);assert.equal(html.match(/class="app-loading"[^]*?<img src="([^"]+)"/)[1],html.match(/class="site-logo" src="([^"]+)"/)[1]);assert.equal(favicon.toString('ascii',8,12),'WEBP');
for(const page of ['index','info','termini','privacy']){
  const content=await readFile(new URL(page+'.html',root),'utf8');
  assert.equal(content.match(/rel="icon" href="([^"]+)"/)[1],manifest.icons[0].src);
}
assert.equal(html.match(/rel="apple-touch-icon" href="([^"]+)"/)[1],manifest.icons[1].src);
assert.match(html,/class="mobile-brand-symbol" src=".\/logos\/tcg_art_atlas_symbol\.webp/);
});
