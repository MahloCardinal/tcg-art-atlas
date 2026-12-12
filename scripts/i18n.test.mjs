import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createContext,Script} from 'node:vm';
import {parseHTML} from 'linkedom';
const messages=await readFile(new URL('../public/translations.js',import.meta.url),'utf8'),engine=await readFile(new URL('../public/i18n.js',import.meta.url),'utf8');
function fixture(){
  const {document,window}=parseHTML('<html><body><button id="label" title="Azzera filtri">Azzera filtri</button><input placeholder="Cerca un illustratore…"><p id="status">Aggiunto a Erba</p><p id="account-name">Catalogo</p><select id="favorite-list"><option>Espansioni</option></select><button class="card-name">Fuoco</button><div class="locale-switch"><button data-ui-language="it"></button><button data-ui-language="en"></button></div></body></html>');
  const saved=new Map(),context=createContext({document,CustomEvent:window.CustomEvent,localStorage:{getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)}});
  new Script(messages).runInContext(context);new Script(engine).runInContext(context);return{document,api:context.TCG_I18N,saved};
}
test('La lingua aggiorna testi, attributi e messaggi dinamici senza cambiare carte o liste personali',()=>{
  const {document,api,saved}=fixture(),button=document.querySelector('#label');
  api.setLanguage('en');
  assert.equal(document.documentElement.lang,'en');assert.equal(button.textContent,'Reset filters');assert.equal(button.title,'Reset filters');
  assert.equal(document.querySelector('input').getAttribute('placeholder'),'Search artists…');assert.equal(document.querySelector('#status').textContent,'Added to Erba');
  assert.equal(document.querySelector('#account-name').textContent,'Catalogo');assert.equal(document.querySelector('option').textContent,'Espansioni');assert.equal(document.querySelector('.card-name').textContent,'Fuoco');
  assert.equal(document.querySelector('[data-ui-language=en]').getAttribute('aria-pressed'),'true');assert.equal(saved.get('tcg-art-atlas.ui-language'),'en');
  button.textContent='Nuova lista';api.apply(button);assert.equal(button.textContent,'New list');
  api.setLanguage('it');assert.equal(button.textContent,'Nuova lista');assert.equal(button.title,'Azzera filtri');assert.equal(document.querySelector('#status').textContent,'Aggiunto a Erba');
});
test('Le stringhe ricopiate dai selettori e i nomi interpolati restano reversibili e non diventano HTML',()=>{
  const {document,api}=fixture();api.setLanguage('en');
  const node=document.createElement('span');node.textContent='Small';document.body.append(node);api.apply(node);api.setLanguage('it');assert.equal(node.textContent,'Piccole');
  api.setLanguage('en');assert.equal(api.t("Vuoi davvero svuotare la lista '{list}'?",{list:'<img src=x>'}),"Do you really want to clear the list '<img src=x>'?");
  node.textContent="Vuoi davvero svuotare la lista '<img src=x>'?";api.apply(node);assert.equal(node.children.length,0);assert.match(node.textContent,/Do you really/);
  api.setLanguage('it');assert.match(node.textContent,/Vuoi davvero/);
});

test('Tooltip, etichette dei selettori e lingue delle immagini usano la traduzione specifica',()=>{
  const {api}=fixture();api.setLanguage('en');
  assert.equal(api.t('Lista preferiti: Espansioni (3)'),'Favourite list: Espansioni (3)');
  assert.equal(api.t('Ordina per: Uscita più recente'),'Sort by: Newest release');
  assert.equal(api.t('Lingua della carta'),'Card language');
  assert.equal(api.t('Apri Cacnea — 004/103 — Inglese'),'Open Cacnea — 004/103 — English');
  assert.equal(api.t('N.D.'),'N/A');
  assert.equal(api.t('Holo · 1° edizione'),'Holo · 1st edition');
  assert.equal(api.t('Rimuovi filtro: Blue'),'Remove filter: Blue');
  assert.equal(api.t('Karoo inserito in Preferiti'),'Karoo added to Preferiti');
  assert.equal(api.t('Karoo rimosso dalla Collezione'),'Karoo removed from your Collection');
});

test('Le etichette composte ricopiate dai selettori tornano in italiano',()=>{
  const {document,api}=fixture();api.setLanguage('en');
  const button=document.createElement('button');document.body.append(button);
  button.setAttribute('aria-label','Preview size: Medium');api.apply(button);
  api.setLanguage('it');assert.equal(button.getAttribute('aria-label'),'Dimensioni anteprime: Medie');
  button.setAttribute('aria-label','Favourite list: Espansioni (3)');api.apply(button);
  assert.equal(button.getAttribute('aria-label'),'Lista preferiti: Espansioni (3)');
});
