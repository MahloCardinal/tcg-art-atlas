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
| `scripts/cardmarket.mjs` | Associazioni curate carta/variante/lingua, aggiornamento del listino e controlli CardMarket |
| `scripts/cardmarket-images.mjs` | Strumento facoltativo per raccogliere riferimenti pubblici e confrontare immagini; produce candidati, senza assegnazioni automatiche |
| `.github/workflows/firebase.yml` | Pubblicazione automatica su Firebase dopo ogni push su main |
| `.firebaserc`, `firebase.json`, `firestore.rules` | Progetto Firebase, Hosting e permessi dati |
| `package.json`, `.gitattributes`, `.gitignore` | Comandi e trasferimento Git; gitignore volutamente vuoto |

Conservare soltanto materiale utile al funzionamento o alla manutenzione del sito e questo unico README. `temp/` è uno spazio di lavoro da svuotare al termine: non pubblicare o committare download diagnostici, cache, dipendenze temporanee, esportazioni private delle note o log. Gli annidamenti profondi sono ammessi in `public/cards/` per gioco e prodotto.

## Lavoro locale e pubblicazione

Serve Node >=20; non è necessario installare dipendenze del progetto.

- `npm run dev`: sito locale su `http://127.0.0.1:5300`.
- `npm test`: controlli funzionali e regressioni dei dati.
- `npm run build`: sintassi, riferimenti, inventario immagini, configurazione e dimensioni.
- `npm run note:leggi` (oppure `-- --all`): osservazioni aperte (oppure tutte), con Firebase CLI installata globalmente e account autorizzato.
- `npm run hosting:pulisci`: elimina soltanto versioni precedenti non servite da alcun canale, proteggendo live, preview e caricamenti più recenti.
- `npm run cardmarket:aggiorna`: scarica Product Catalog e Price Guide pubblici ufficiali e aggiorna il listino statico, mantenendo le associazioni curate.
- `npm run cardmarket:verifica`: controlla copertura, lingue e identificatori del listino.
- `npm run cardmarket:report -- ja`: elenca le carte giapponesi con prezzi disponibili, distinguendo Trend, minimo e medie.
- `npm run cardmarket:candidati -- OP18`: propone prodotti da confrontare per codice/espansione senza assegnarli automaticamente. Gli output diagnostici possono essere indirizzati a `temp/`.
- `npm run deploy -- --project tcg-art-atlas`: pubblica Hosting e regole Firestore, con verifica predeploy.

La destinazione è [tcg-art-atlas.web.app](https://tcg-art-atlas.web.app), progetto Firebase `tcg-art-atlas`. Il contenuto statico può essere aperto anche con `public/index.html`; account e osservazioni richiedono un’origine supportata da Firebase e connessione. Il server locale non scrive più note in un documento locale.

Ogni push su `main` avvia il workflow GitHub che esegue test, autenticazione Google Cloud tramite identità federata, pulizia dello storico, pubblicazione di `public/` e regole Firestore, e conservazione della sola versione online. Non serve un deploy manuale aggiuntivo: attendere l’esito in [GitHub Actions](https://github.com/MahloCardinal/tcg-art-atlas/actions/workflows/firebase.yml). In caso di errore rimane online l’ultima pubblicazione riuscita; correggere l’errore e rilanciare il workflow oppure fare un nuovo push. È disponibile anche l’avvio manuale da Actions per `main`. I deploy sono serializzati per evitare pubblicazioni sovrapposte. Mantenere i percorsi dei comandi sincronizzati con `package.json`; non aggiungere chiavi private o credenziali al repository. La manutenzione tramite CLI usa la sessione Firebase/ADC già autorizzata, senza trasferire credenziali tra PC.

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

Le associazioni CardMarket per OP18 sono esplicite in `scripts/cardmarket.mjs`, separate per edizione internazionale e asiatica. L’aggiornamento dei prezzi non deve cambiare automaticamente carta o variante. Non ricavare l’ID di una versione dall’ordine delle immagini: oro, manga, traduzioni e finiture possono avere prodotti distinti; OP18-009 include anche un prodotto francese separato. Per nuovi abbinamenti usare codice, espansione, versione e confronto visivo, poi aggiornare la tabella e i test. I prodotti senza corrispondenza certa restano esclusi e compaiono nel report, senza un collegamento all’edizione sbagliata. Per riprodurre un aggiornamento offline: `node scripts/cardmarket.mjs refresh --source-dir temp`, con i file ufficiali `cm-products.json` e `cm-prices.json`. Conservare gli script; rimuovere soltanto i download e le immagini diagnostiche temporanee.

Per il confronto facoltativo delle immagini serve `sharp`, separato dalle dipendenze del sito: installarlo in `temp/cardmarket-tools` e impostare `TCG_SHARP_MODULE` sul percorso assoluto `temp/cardmarket-tools/node_modules/sharp`. `node scripts/cardmarket-images.mjs index temp en URL` raccoglie immagini e manifesto dall’indice pubblico Holotrends specificato; `compare temp manifesto.json OP18` confronta il manifesto con le scansioni locali e scrive i candidati in `temp/`. Anche immagini esterne apparentemente corrispondenti possono essere fallback della carta base: controllarle visivamente prima di modificare le associazioni. Nessuna immagine diagnostica viene aggiunta al frontend; eliminare a fine lavoro anche la dipendenza temporanea.

- Header desktop con sezioni e login; menu a tre linee soltanto mobile. Home apre Catalogo del gioco corrente. Filtri e ricerca si conservano separatamente per gioco/sezione; Azzera filtri è il reset esplicito.
- Aprire/chiudere menu e filtri modifica soltanto il relativo controllo. Le selezioni senza cambiamenti non devono ricalcolare la pagina. `renderCardResults` aggiorna galleria, paginazione e chip; `reconcileChildren` riusa e riordina i nodi delle carte. La dimensione immagini cambia il solo attributo della galleria. Le espansioni riusano le tessere e filtrano con `hidden`. Non ripristinare `innerHTML` sull’intera galleria per ogni interazione.
- I menu personalizzati devono mantenere larghezza del controllo, focus e opzioni DOM quando cambiano soltanto le selezioni. Non duplicare listener o gesti touch. Altri filtri su mobile usa un solo click; la chiusura non deve attivare il contenuto sottostante. Lo stesso vale per il menu account.
- Immagini differite con `loadVisibleImages`, IntersectionObserver e massimo sei nuovi download simultanei per galleria. Conservare gli elementi immagine e riagganciare i listener delle richieste ancora in corso quando si rinnova l’osservatore. Mostrare attesa/errore, evitando icone native di immagine mancante. Non precaricare l’intero catalogo.
- Toolbar: ricerca, quantità 100/200/300 (default 100), dimensioni a destra della quantità e paginazione N/M. Mobile usa Mostra. Nessun contatore del totale filtrato nei cataloghi. Pokémon non ha filtro Standard/Alternativo né ordinamento numerico; One Piece li conserva. Default: Uscita più recente.
- Popup: cambio variante/lingua conserva scroll e focus, senza animare l’immagine. Il selettore lingua usa nomi completi e pulsanti segmentati. Varianti sotto Osservazioni, tre colonne e titoli di massimo due righe; scroll interno su desktop, flusso principale delle info su mobile. Le frecce seguono le carte filtrate all’ingresso.
- Pokémon: Tipologie sotto Lingua mostra solo finiture particolari. Omettere Standard/Non holo e la riga se vuota. Rarità senza sigle, Amazing Rare unificata, EX maiuscolo. One Piece: Leader prima di Personaggio; Promo (P) dopo Leader; Special Card (SP CARD) include le stampe speciali.
- Prezzo (trend) sotto Uscita: una riga per espansione, importo e sola icona del link, oppure N.D. Un prodotto associato conserva il link anche senza Trend; il link filtra la lingua dell’immagine attiva (`language=1` inglese, `language=7` giapponese). Il Trend ufficiale è aggregato sul prodotto, non un prezzo garantito per una singola lingua/condizione. Non sostituirlo con minimo, media o Trend dell’altra edizione. Il listino resta statico; non inventare valori o collegamenti. Allineare otticamente l’icona al testo.
- Schermo intero: X/Escape e, desktop, click sullo schermo; chiusura senza traslazioni. Mobile con didascalia sotto l’immagine. Torna su risale fino ai filtri senza mettere il focus nella ricerca; resta trascinabile lungo X e attivo al primo tocco durante lo scorrimento.
- Pagina del singolo illustratore: stessi controlli dell’indice, ricerca per nome carta/espansione, nessun totale filtrato e dimensioni Piccole iniziali su mobile.

## Preferiti e osservazioni

Le liste ospite sono separate dagli account e tornano visibili al logout. Non trasferirle o unirle automaticamente. Le liste account appartengono all’UID e si sincronizzano fra dispositivi; cache e risposte tardive non devono contaminare un altro account. Conservare le modifiche offline in attesa di sincronizzazione. Le regole Firestore consentono accesso ai preferiti soltanto al proprietario.

Le liste ammettono spazi nel nome, hanno import/export del contenuto e nuove liste in alto. Salva è disattivato senza liste selezionate. Aggiornare solo i cuori interessati quando si salva una carta; rigenerare i risultati dei preferiti quando cambia il contenuto visibile. Export/import usa gli ID attuali e preserva riferimenti fuori catalogo. Non cancellare dati personali durante pulizie di file o catalogo.

Le osservazioni di debug sono documenti privati `cardObservations` con carta, prodotto, versione, lingua, immagine e messaggio della stampa attiva. L’invio funziona anche per ospiti tramite Auth anonima, senza cambiare le liste o il menu account. Non reintrodurre un selettore di file locale e non pubblicare le note in `public/`.

Per correggere le note usare accesso amministrativo alle sole segnalazioni. Conservare testo, autore e variante originali; dopo correzione e pubblicazione verificata aggiungere `status: resolved`, `resolution`, `resolutionVersion` e `resolvedAt`, controllando che il documento non sia cambiato nel frattempo. Le regole client continuano a vietare elenco, modifica e cancellazione delle segnalazioni. Non creare utenti, liste o note di prova nel database: usare i test simulati.
