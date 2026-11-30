# TCG Art Atlas

Catalogo Pokémon e One Piece con frontend statico, accesso Google tramite Firebase Authentication e sincronizzazione dei preferiti su Cloud Firestore. Il progetto Firebase e il sito Hosting sono entrambi `tcg-art-atlas`.

## Versione recuperata

Il sito e la configurazione Firebase sono stati recuperati dalla versione pubblicata il 29 novembre 2026 alle 22:26, ora italiana: `6897b736bbc2fdd3`. Firebase è l'unica fonte di verità per frontend, catalogo, immagini, configurazione Hosting, regole e indici Firestore. Gli strumenti di avvio e verifica sono predisposti localmente: Firebase Hosting conserva i file pubblicati, non gli strumenti di sviluppo.

Il frontend comprende `app.js`, `auth.js`, `library.js`, `catalog.js`, `review-notes.js`, `style.css` e `layout.css`, oltre a HTML e immagini. I percorsi `/__/` sono riservati e gestiti automaticamente da Firebase Hosting: non copiarli in `public/`.

L'inventario della release e il confronto degli hash sono in `temp/firebase-recovery-2026-11-30/`, esclusa da Git e dalla pubblicazione. Il sito contiene 47.163 stampe e 55.531 file pubblici. Le 375 immagini presenti soltanto nella vecchia copia locale sono escluse da `public/`.

## Sviluppo e verifica

Richiesto Node.js >=20. Gli strumenti JavaScript usano i moduli integrati di Node: non serve `npm install`.

```sh
npm run dev
npm test
npm run build
```

Il server locale è disponibile su `http://127.0.0.1:5300`. La build verifica sintassi, risorse HTML, relazioni del catalogo e immagini; i test verificano anche ricerca, import/export, formato dei preferiti, unione delle modifiche cloud e separazione degli account.

`site.mjs` nella root contiene il server locale e i controlli di test/build. Deve restare versionato per eseguire gli stessi controlli anche su GitHub prima della pubblicazione; non viene incluso nel sito pubblico.

L'accesso Google e i preferiti online usano il progetto Firebase reale. Attualmente i domini autorizzati sono `tcg-art-atlas.web.app` e `tcg-art-atlas.firebaseapp.com`: per il login usare il sito pubblicato. Il catalogo e i preferiti locali funzionano anche sul server di sviluppo. Il modulo Osservazioni del frontend recuperato punta a `/api/card-observations`, ma la release Firebase non contiene un backend o un rewrite per questo percorso; il server locale riproduce questa condizione.

## Pubblicazione

Ogni push su `main` avvia il workflow `.github/workflows/firebase.yml`: esegue i test e pubblica Hosting, regole e indici Firestore sul progetto `tcg-art-atlas`. L'autenticazione usa Workload Identity Federation, limitata a questo repository, al ramo `main` e al workflow di pubblicazione. Non richiede chiavi permanenti o secret Firebase su GitHub. Le esecuzioni sono visibili nella scheda Actions del repository; il sito viene aggiornato quando il workflow termina con successo.

Per mantenere le versioni sincronizzate, caricare le modifiche con commit e push su GitHub. I comandi seguenti restano disponibili per verifica e pubblicazione manuale.

La CLI Firebase deve essere installata e autenticata con un account autorizzato sul progetto. Su questo PC è già disponibile. Su un altro PC usare `npm install -g firebase-tools` e `firebase login`.

```sh
npm run deploy:check
npm run deploy
```

`deploy:check` esegue una verifica senza rilasciare sito o regole. `deploy` pubblica soltanto `public/` su Hosting e avvia prima la build. Le intestazioni HTTP in `firebase.json` riproducono la configurazione della release recuperata, comprese quelle necessarie ai popup Google.

Le regole Firestore e gli indici sono stati recuperati dal progetto attivo. Per pubblicare deliberatamente modifiche a questi file:

```sh
npm run deploy:firestore
```

I dati degli utenti restano su Firestore; il recupero del codice non li esporta e non li modifica. Non inserire credenziali amministrative nel repository. La configurazione Firebase presente nel frontend è la configurazione pubblica dell'app web.

## Manutenzione del catalogo

Modificare il catalogo pubblicato in `public/catalog.js`. Non usare inventari o importatori della precedente versione Git per ripristinare automaticamente stampe o immagini eliminate da Firebase. Gli strumenti storici non fanno parte degli strumenti attivi e non vengono pubblicati.

Non creare `.agents`. Conservare un solo README. Non committare, effettuare push o pubblicare senza una richiesta. Prima di pubblicare, eseguire test e build e verificare il comportamento interessato nel browser. Conservare ID, preferiti e relazioni delle stampe; non dedurre illustratori, tipi o corrispondenze linguistiche senza prove.
