# TCG Art Atlas — guida agli aggiornamenti

Questo documento descrive struttura e comportamenti da preservare. È una guida aggiornabile, non una fonte completamente autoritativa: le direttive correnti dell’utente prevalgono. Correggerlo quando il progetto cambia; non aggiungere cronologie, resoconti di deploy o registri delle attività. Non creare `.agents`.

## Struttura

Il catalogo è statico e funziona interamente nel browser. Firebase Hosting pubblica soltanto `public/`; Firebase Authentication gestisce gli account e Firestore soltanto preferiti e segnalazioni. Non trasferire carte, immagini o dati del catalogo nel database.

| File | Scopo |
| --- | --- |
| `public/index.html` | Struttura delle sezioni e dei dialoghi |
| `public/app.js` | Navigazione con hash, filtri, gallerie, popup e preferiti |
| `public/style.css` | Stile principale, con modifiche manuali dell’utente da preservare |
| `public/layout.css` | Disposizioni e adattamenti aggiuntivi |
| `public/catalog.js` | Dati statici, prodotti, set e nomi canonici |
| `public/cards/`, `public/logos/`, `public/favicon.svg` | Immagini utilizzate |
| `public/auth.js` | Auth Google e autenticazione anonima per inviare segnalazioni |
| `public/library.js` | Liste ospite/account e sincronizzazione Firestore |
| `public/review-notes.js` | Validazione e invio delle osservazioni sulla stampa attiva |
| `public/cardmarket-prices.json` | Listino statico CardMarket; non è una quotazione in tempo reale |
| `public/privacy.html`, `public/termini.html` | Informazioni legali |
| `scripts/site.mjs` | Server locale, test e verifica predeploy |
| `scripts/firebase.mjs` | Lettura amministrativa delle note e pulizia sicura dello storico Hosting |
| `scripts/cardmarket.mjs`, `scripts/cardmarket-bindings.json` | Listini ufficiali e associazioni curate per OP01–OP18 e ST35 |
| `scripts/cardmarket-images.mjs`, `scripts/cardmarket-associate.py` | Preparazione e confronto facoltativo delle illustrazioni |
| `scripts/promo-release-dates.json` | Didascalie con date di distribuzione e relativi riscontri |
| `scripts/ui.test.mjs` | Regressioni DOM di popup e caricamento progressivo |
| `scripts/hosting.mjs`, `scripts/hosting.test.mjs` | Piano, pubblicazione incrementale e test della sincronizzazione con GitHub |
| `.github/workflows/firebase.yml` | Pubblicazione automatica di Hosting a ogni push rilevante su main |
| `scripts/cardmarket.mjs` | Associazioni curate carta/variante/lingua, aggiornamento del listino e controlli CardMarket |
| `scripts/cardmarket-images.mjs` | Strumento facoltativo per raccogliere riferimenti pubblici e confrontare immagini; produce candidati, senza assegnazioni automatiche |
| `.firebaserc`, `firebase.json`, `firestore.rules` | Progetto Firebase, Hosting e permessi dati |
| `package.json`, `package-lock.json`, `.gitattributes`, `.gitignore` | Comandi, dipendenze dei test e trasferimento Git; `.gitignore` resta vuoto |

Conservare soltanto materiale utile al funzionamento o alla manutenzione del sito e questo unico README. `temp/` è uno spazio di lavoro da svuotare al termine: non pubblicare o committare download diagnostici, cache, dipendenze temporanee, esportazioni private delle note o log. Gli annidamenti profondi sono ammessi in `public/cards/` per gioco e prodotto.

## Lavoro locale e pubblicazione

Serve Node >=20. Il sito statico non ha dipendenze da installare; per i test eseguire `npm ci --ignore-scripts` dopo il pull. LinkeDOM è una dipendenza di sviluppo bloccata dal lockfile. `.gitignore` deve restare vuoto: conservare in Git script, tabelle curate, manifesti e test; rimuovere prima del commit soltanto `temp/`, `.firebase/`, `node_modules/`, log e altri output rigenerabili. Non trasferire credenziali tra PC.

- `npm run dev`: sito locale su `http://127.0.0.1:5300`.
- `npm test`: controlli funzionali e regressioni dei dati.
- `npm run build`: sintassi, riferimenti, inventario immagini, configurazione e dimensioni.
- `npm run note:leggi` (oppure `-- --all`): osservazioni aperte (oppure tutte), con Firebase CLI installata globalmente e account autorizzato.
- `npm run hosting:pulisci`: elimina soltanto versioni precedenti non servite da alcun canale, proteggendo live, preview e caricamenti più recenti.
- `npm run cardmarket:aggiorna`: scarica Product Catalog e Price Guide pubblici ufficiali e aggiorna il listino statico, mantenendo le associazioni curate.
- `npm run cardmarket:verifica`: controlla copertura, lingue e identificatori del listino.
- `npm run cardmarket:report -- ja OP17`: elenca i prezzi giapponesi OP17 disponibili, distinguendo Trend, minimo e medie; omettere OP17 per includere tutte le espansioni configurate.
- `npm run cardmarket:candidati -- OP17`: propone prodotti da confrontare per codice ed edizione inglese/asiatica, senza assegnarli automaticamente. Funziona con tutte le espansioni configurate. Gli output diagnostici possono essere indirizzati a `temp/`.
- `npm run cardmarket:prepara -- temp OP16 OP15`: scarica listini ufficiali e indici pubblici delle espansioni richieste, con gli ID delle anteprime; non modifica le associazioni.
- `python scripts/cardmarket-associate.py temp`: confronta le illustrazioni e produce candidati e fogli di confronto; richiede `python -m pip install Pillow numpy`. Il risultato è diagnostico e richiede revisione delle finiture.
- `npm run deploy -- --project tcg-art-atlas`: pubblica Hosting e regole Firestore, con verifica predeploy.
- `npm run hosting:inizializza`: verifica una volta la corrispondenza tra Git e release online e registra il commit di base nei metadati Hosting. Richiede `public/` completo e senza modifiche locali; non carica immagini.
- `npm run hosting:piano`: confronta il commit attuale con l'ultimo pubblicato correttamente, riutilizza gli hash online e prepara soltanto contenuti nuovi o modificati in `.firebase/`.
- `npm run hosting:pubblica`: applica il piano già testato, controlla il contenuto online e pulisce le vecchie versioni non servite.

La destinazione è [tcg-art-atlas.web.app](https://tcg-art-atlas.web.app), progetto Firebase `tcg-art-atlas`. Il contenuto statico può essere aperto anche con `public/index.html`; account e osservazioni richiedono un’origine supportata da Firebase e connessione. Il server locale non scrive più note in un documento locale.

Un normale `git push origin main` attiva `.github/workflows/firebase.yml` se cambia il sito, la configurazione Hosting o i suoi strumenti. Il runner esegue un checkout parziale, senza scaricare `public/cards/`; legge l'albero Git e il manifesto della release Firebase. Recupera i byte delle sole immagini aggiunte o modificate; le immagini invariate conservano gli hash già presenti su Firebase, mentre quelle eliminate non entrano nella nuova versione. Le rinomine vengono gestite come rimozione e aggiunta. Non dipende da una cache GitHub contenente tutte le immagini.

La prima inizializzazione verifica tutti i file una volta, compresi gli hash gzip Windows/Linux, senza inventare equivalenze. Il commit di riferimento viene salvato nelle etichette della versione Hosting e cambia soltanto con una pubblicazione riuscita. Ogni esecuzione confronta con quel commit, non semplicemente con il commit precedente: include quindi anche push saltati, retry e gruppi di commit. Se cambia la release durante la preparazione, il deploy si ferma; non pubblicare manualmente mentre il workflow è in esecuzione. Le esecuzioni GitHub sono serializzate.

Il workflow esegue i test funzionali e controlla i riferimenti di tutte le immagini usando il manifesto completo; apre soltanto le immagini cambiate. `npm test` senza opzioni continua a verificare tutte le immagini locali. Il solo elenco dei file viene riprocessato a ogni deploy; le immagini invariate non vengono riscaricate o ricalcolate. Cambiamenti ai soli README non avviano pubblicazioni. Se contenuti e configurazione pubblici sono identici non viene creata una nuova release. Opzioni Hosting nuove e non supportate dal convertitore vengono rifiutate, per evitare una pubblicazione con configurazione incompleta.

L'accesso GitHub usa Workload Identity Federation e token temporanei, senza chiavi private: l'identità `github-firebase-deploy@tcg-art-atlas.iam.gserviceaccount.com` ha soltanto Hosting Admin e Service Usage Consumer nel progetto. Il provider accetta esclusivamente il repository e proprietario identificati numericamente, il ramo main, il workflow firebase.yml e gli eventi push/workflow_dispatch. Non è stato cambiato il piano Firebase.

Le regole Firestore restano fuori dall'automatismo: `npm run deploy -- --project tcg-art-atlas` continua a pubblicare manualmente sito e regole. Dopo una pubblicazione manuale usare `npm run hosting:inizializza` sul commit che corrisponde al sito online prima del successivo push automatico. Se la base manca o non corrisponde, il workflow si ferma senza tentare un caricamento completo. La manutenzione locale usa la sessione Firebase/ADC già autorizzata; non trasferire credenziali tra PC e non aggiungerle al repository. Commit e push restano a cura dell'utente, salvo richiesta esplicita.

Prima di intervenire, controllare stato Git e release Firebase, soprattutto se l’utente ha lavorato su un altro PC. La release attiva è il riferimento per un ripristino richiesto dall’utente; Hosting non contiene README, script, configurazioni locali o cronologia Git. Non sovrascrivere modifiche locali senza valutarle. Non committare, effettuare push o pubblicare senza autorizzazione; usare messaggi di commit descrittivi. Non ricreare la configurazione con `firebase init`.

Dopo modifiche funzionali eseguire i test appropriati e verificare desktop/mobile. Prima del deploy controllare quote e spazio dello storico: il catalogo immagini è grande e il margine del piano gratuito è ridotto. Conservare il numero minimo di vecchie release; non eliminare mai quella attiva. In caso di timeout usare `FIREBASE_HOSTING_UPLOAD_CONCURRENCY=50`. Non cambiare piano, fatturazione o servizi senza istruzioni.

Per pubblicazioni da PC diversi preservare gli hash degli asset già verificati: la compressione gzip su sistemi differenti può produrre hash diversi a parità di contenuto. Riutilizzare la cache della CLI solo per file realmente verificati contro il manifesto Hosting, escludendo quelli modificati; non falsificare controlli su contenuti non verificati. Dopo il deploy confrontare i file applicativi online con quelli locali e rimuovere cache e log temporanei.

## Dati, immagini e prodotti

- `catalog.sets` contiene le voci visibili nelle espansioni e nei filtri; `catalog.products` conserva i prodotti originali. Ogni `productVersions: [{productId,setId,languages}]` deve corrispondere al prodotto, al suo set e alle lingue disponibili. Conservare ID delle carte e provenienze delle ristampe.
- One Piece: ogni starter ST01–ST36 e ogni edizione prerelease ha la propria voce. Non riunirli in raccolte annuali; Double Pack rimane in Altri prodotti. Ordinare i filtri espansioni come la pagina delle espansioni. Le date del popup appartengono alla stampa attiva, non al gruppo più recente.
- Pokémon: raggruppare la stessa illustrazione con `artworkGroup`, senza accorpare carte solo perché hanno lo stesso nome. Usare nomi e identificatori reali dei set, ad esempio BASE_SET, JUNGLE, FOSSIL e BASE_SET_2. I codici delle promo sono quelli stampati: non eliminare suffissi che distinguono serie diverse.
- Le traduzioni identiche della stessa versione si alternano tramite lingua, senza una miniatura aggiuntiva. Stampe, timbri, finiture o illustrazioni differenti restano varianti. `cardPopupVersions`, `mergePopupLanguages`, `popupVariantPreviews` e `popupExpansionReferences` preservano queste distinzioni e le espansioni associate alla stessa scansione.
- Conservare le vere differenze delle World Collection Pikachu, i tre Mew RGB e le carte Winner/Finalist/Top Player. Un’impronta visiva simile non basta per eliminare una stampa.
- Preferire una scansione pulita esistente a un SAMPLE ridondante; non cancellare l’unica immagine di una variante o lingua e non rimuovere graficamente la filigrana. Condividere il percorso della scansione tra ristampe identiche. Non creare miniature o copie a risoluzioni diverse; dimensionare via CSS.
- File con underscore singolo, senza suffisso Standard: inglese senza suffisso, giapponese `_JAP`, italiano `_ITA`; preservare gli altri suffissi già usati. Aggiornare tutti i riferimenti prima di eliminare un’immagine. I test rifiutano file WebP inutilizzati.
- Illustratori: nomi personali con iniziali maiuscole e spazi conservati; preservare acronimi, pseudonimi e maiuscole interne verificati. Usare `canonicalIllustrator`/`formatIllustratorName` e aggiungere soltanto equivalenze accertate in `illustratorAliases`. Non esistono alias di migrazione delle carte eliminate.

Fonti utili: [Pokémon ufficiale](https://tcg.pokemon.com/en-us/all-expansions/), [Pokécardex](https://www.pokecardex.com/en/series), [Pokellector](https://www.pokellector.com/sets), [CardCorpus](https://pokemon.cardcorpus.com/), [One Piece ufficiale](https://en.onepiece-cardgame.com/products/), [OnePiece.gg](https://onepiece.gg/sets/), [OP.TCG](https://optcg.app/). Confrontare codice, variante, lingua e immagine. Anche i database esterni contengono crediti errati: il nome stampato sulla scansione ha precedenza. Non assegnare un autore a tutte le carte dello stesso codice e non dedurlo dal copyright. Lasciare mancanti i dati non confermati.

## Interfaccia e aggiornamenti del DOM

Le associazioni CardMarket per OP01–OP18 e ST35 sono esplicite: OP17/OP18 in `scripts/cardmarket.mjs`, gli altri prodotti in `scripts/cardmarket-bindings.json`. Sono separate per carta, prodotto, lingua ed edizione internazionale/asiatica. Il popup usa prima il Trend positivo, poi il minimo positivo dello stesso prodotto (con indicazione “min.”), infine N.D. Non copiare prezzi fra lingue, finiture o ristampe. Un'associazione mantiene sempre il link al prodotto, filtrato per lingua; per stampe non ancora associate si mostra N.D. con un link di ricerca, chiaramente distinto nel testo accessibile. Anche con listino offline rimane la ricerca CardMarket. Le tabelle `unlisted` documentano lingue non verificate, stampe di altri prodotti e associazioni dubbie. `sharedProducts` autorizza soltanto le equivalenze di stampe controllate visivamente: non consente di accorpare nuove finiture.

Le anteprime esterne possono riusare l’immagine base per le alternative: non scegliere dal solo punteggio visivo o dal suffisso locale. Per OP02/OP03 e alcune OP06/OP07 verificare la stampa alternativa e il numero di versione; per le speciali OP05 confrontare anche il catalogo ufficiale Bandai. ST01-012 OP05 V1 e V2 (firma dorata) e le versioni manga hanno prezzi distinti. Le ristampe ST35 hanno identificativi separati dalle buste OP12/OP13. Le motivazioni dei casi dubbi e le fonti dei controlli sono conservate nelle tabelle.

L’aggiornamento dei prezzi non deve cambiare automaticamente carta o variante. Non ricavare l’ID di una versione dall’ordine delle immagini o dai suffissi locali: oro, manga, traduzioni e finiture possono avere prodotti distinti; OP18-009 include anche un prodotto francese separato. Per Kaido OP17-062 le versioni locali p1/p2/p3 corrispondono rispettivamente ad Alternate Art V2, Manga V3 e Super Alternate Art V4. Le anteprime esterne possono riusare l'immagine base per le Pandaman e associare immagini sbagliate alle versioni Kaido; non applicare automaticamente i candidati. Il DON Rocks Pirates inglese base è 904350 (V1), mentre 904167 identifica V2: l'ordine numerico degli ID non descrive la versione. Edward.Newgate OP17-040 Treasure Rare è presente solo in inglese e Lucky.Roux OP17-033 Treasure Rare solo in giapponese nel catalogo attuale.

Per nuovi abbinamenti usare codice, espansione, versione e confronto visivo, poi aggiornare la tabella e i test. I prodotti senza corrispondenza certa restano esclusi e compaiono nel report, senza un collegamento all’edizione sbagliata. Per riprodurre un aggiornamento offline: `node scripts/cardmarket.mjs refresh --source-dir temp`, con i file ufficiali `cm-products.json` e `cm-prices.json`. Conservare script generici, tabelle curate e dati di verifica riutilizzabili. Rimuovere i download e le immagini diagnostiche, cache e script temporanei specifici di un’espansione già completata. I fogli diagnostici non sono una fonte di prezzo: il prezzo proviene solo dai listini ufficiali.

Per il confronto facoltativo delle immagini serve `sharp`, separato dalle dipendenze del sito: installarlo in `temp/cardmarket-tools` e impostare `TCG_SHARP_MODULE` sul percorso assoluto `temp/cardmarket-tools/node_modules/sharp`. `node scripts/cardmarket-images.mjs index temp en URL` raccoglie immagini e manifesto dall’indice pubblico Holotrends specificato; `compare temp manifesto.json OP18` confronta il manifesto con le scansioni locali e scrive i candidati in `temp/`. Anche immagini esterne apparentemente corrispondenti possono essere fallback della carta base: controllarle visivamente prima di modificare le associazioni. Nessuna immagine diagnostica viene aggiunta al frontend; eliminare a fine lavoro anche la dipendenza temporanea.

- Header desktop con sezioni e login; menu a tre linee soltanto mobile. Home apre Catalogo del gioco corrente. Filtri e ricerca si conservano separatamente per gioco/sezione; Azzera filtri è il reset esplicito.
- Aprire/chiudere menu e filtri modifica soltanto il relativo controllo. Le selezioni senza cambiamenti non devono ricalcolare la pagina. `renderCardResults` calcola i risultati e riparte da 100 carte; `appendCardBatch` ne aggiunge altre 100 quando il fondo entra nel margine di caricamento. Il bottone “Carica altre carte” permette anche l’attivazione manuale e funge da sentinella; sparisce quando i risultati sono terminati. Non esiste paginazione. Galleria e chip usano `reconcileChildren`, che riusa e riordina i nodi delle carte. La dimensione immagini cambia il solo attributo della galleria. Le espansioni riusano le tessere e filtrano con `hidden`. Non ripristinare `innerHTML` sull’intera galleria per ogni interazione.
- I menu personalizzati devono mantenere larghezza del controllo, focus e opzioni DOM quando cambiano soltanto le selezioni. Non duplicare listener o gesti touch. Altri filtri su mobile usa un solo click; la chiusura non deve attivare il contenuto sottostante. Lo stesso vale per il menu account.
- Immagini differite con `loadVisibleImages`, IntersectionObserver e massimo sei nuovi download simultanei per galleria. Conservare gli elementi immagine e riagganciare i listener delle richieste ancora in corso quando si rinnova l’osservatore. Mostrare attesa/errore, evitando icone native di immagine mancante. Non precaricare l’intero catalogo.
- Toolbar: ricerca compatta, chip dei filtri accanto alla ricerca quando c’è spazio, dimensioni sulla destra. Mobile adatta la stessa toolbar su più righe. I controlli senza etichette visibili mantengono nomi accessibili; i valori iniziali sono Ogni espansione/tipo/rarità/colore e Artwork standard/Artwork alt/Ogni artwork. Nessun contatore del totale filtrato nei cataloghi. Pokémon non ha filtro Standard/Alternativo né ordinamento numerico; One Piece li conserva. Default: Uscita più recente.
- Popup: cambio variante/lingua conserva scroll, focus e gli stessi nodi delle anteprime. Cambia soltanto l’immagine principale necessaria e i dati della stampa attiva; i titoli delle anteprime hanno due righe da 17 px, altezza fissa 34 px anche in giapponese. La preferenza di lingua rimane nello stesso popup: se una variante non la supporta si mostra una disponibile, senza perdere la preferenza per le varianti successive. Chiusura e nuova carta azzerano le selezioni. Il selettore lingua usa nomi completi e pulsanti segmentati. Varianti sotto Osservazioni, tre colonne e titoli di massimo due righe; scroll interno su desktop, flusso principale delle info su mobile. Le frecce seguono le carte filtrate all’ingresso.
- Pokémon: Tipologie sotto Lingua mostra solo finiture particolari. Omettere Standard/Non holo e la riga se vuota. Rarità senza sigle, Amazing Rare unificata, EX maiuscolo. One Piece: Leader prima di Personaggio; Promo (P) dopo Leader; Special Card (SP CARD) include le stampe speciali.
- Prezzo sotto Uscita: una riga per espansione, importo e icona del link, oppure N.D. Il minimo è marcato “min.”. Il link filtra la lingua dell’immagine attiva (`language=1` inglese, `language=7` giapponese). Il Trend e il minimo ufficiali sono aggregati sul prodotto, non prezzi garantiti per lingua/condizione, e non includono la spedizione. La data del listino compare nel tooltip del link.
- Schermo intero: X/Escape e, desktop, click sullo schermo; chiusura senza traslazioni. Mobile con didascalia sotto l’immagine. Torna su risale fino ai filtri senza mettere il focus nella ricerca; resta trascinabile lungo X e attivo al primo tocco durante lo scorrimento.
- Pagina del singolo illustratore: stessi controlli dell’indice, ricerca per nome carta/espansione, nessun totale filtrato e dimensioni Piccole iniziali su mobile.

## Preferiti e osservazioni

Le liste ospite sono separate dagli account e tornano visibili al logout. Non trasferirle o unirle automaticamente. Le liste account appartengono all’UID e si sincronizzano fra dispositivi; cache e risposte tardive non devono contaminare un altro account. Conservare le modifiche offline in attesa di sincronizzazione. Le regole Firestore consentono accesso ai preferiti soltanto al proprietario.

Le liste ammettono spazi nel nome, hanno import/export del contenuto e nuove liste in alto. Salva è disattivato senza liste selezionate. Aggiornare solo i cuori interessati quando si salva una carta; rigenerare i risultati dei preferiti quando cambia il contenuto visibile. Export/import usa gli ID attuali e preserva riferimenti fuori catalogo. Non cancellare dati personali durante pulizie di file o catalogo.

Le osservazioni di debug sono documenti privati `cardObservations` con carta, prodotto, versione, lingua, immagine e messaggio della stampa attiva. L’invio funziona anche per ospiti tramite Auth anonima, senza cambiare le liste o il menu account. Non reintrodurre un selettore di file locale e non pubblicare le note in `public/`.

Per correggere le note usare accesso amministrativo alle sole segnalazioni. Conservare testo, autore e variante originali; dopo correzione e pubblicazione verificata eliminare la segnalazione risolta, controllando che il documento non sia cambiato nel frattempo; non mantenere uno storico delle risoluzioni. Le segnalazioni sono esaminate dal titolare e non inviate a servizi di IA. Le regole client continuano a vietare elenco, modifica e cancellazione delle segnalazioni. Non creare utenti, liste o note di prova nel database: usare i test simulati.


## Date promo

Le date nelle didascalie giapponesi delle riviste sono la data di vendita indicata tra parentesi, non il mese del numero della rivista. P-007/P-008/P-009/P-010 usano il 4 agosto 2022. Per didascalie di eventi con solo mese/anno si usa il giorno 1 convenzionale, segnalato nel tooltip. Non usare l’apertura di una candidatura (`応募`) come data di distribuzione della carta. Le date della stampa giapponese possono essere condivise con la controparte inglese già collegata, secondo la convenzione richiesta per queste promo; `releaseDateSharedJapanese` lo rende esplicito nel tooltip. Non propagare date ad altre varianti con lo stesso codice ma immagini differenti, né sovrascrivere date regionali già verificate.
