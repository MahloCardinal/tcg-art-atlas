import{test}from'node:test';import assert from'node:assert/strict';import{readFile}from'node:fs/promises';
test('La web app usa icone nitide e una scritta vettoriale indipendente dalla piccola favicon',async()=>{
const root=new URL('../public/',import.meta.url),manifest=JSON.parse(await readFile(new URL('manifest.webmanifest',root),'utf8')),html=await readFile(new URL('index.html',root),'utf8'),wordmark=await readFile(new URL('logos/app_wordmark.svg',root),'utf8'),favicon=await readFile(new URL('favicon.svg',root),'utf8');
assert.equal(manifest.display,'standalone');assert.equal(manifest.name,'TCG Art Atlas');assert.deepEqual(manifest.icons.map(i=>i.sizes),['192x192','512x512']);
for(const icon of manifest.icons){const bytes=await readFile(new URL(icon.src.split('?')[0],root)),size=Number(icon.sizes.split('x')[0]);assert.equal(bytes.toString('hex',0,8),'89504e470d0a1a0a');assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);assert.ok(bytes.length<100000);assert.match(icon.purpose,/maskable/);}
assert.match(html,/rel="manifest"/);assert.match(html,/rel="apple-touch-icon"/);assert.match(html,/class="app-loading"[^]*?logos\/app_wordmark\.svg/);assert.match(wordmark,/<path /);assert.ok(!wordmark.includes('<image'));assert.match(favicon,/#101e35/);assert.ok(!favicon.includes('#0002EE'));
});
