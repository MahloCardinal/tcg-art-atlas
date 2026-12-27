# TCG Art Atlas · Guida operativa

**Leggi questo file all’inizio di ogni sessione**, anche dopo un pull o un cambio di PC. È una guida operativa non vincolante. Le indicazioni attuali del proprietario hanno la precedenza. In caso di dubbi chiedi a lui prima di decidere.

Per comandi e controlli consulta [Operazioni ricorrenti](utility/guida-tecnica.md#operazioni-ricorrenti). Per Firebase segui [Preferiti e osservazioni](utility/guida-tecnica.md#preferiti-e-osservazioni).

## Inizio e fine sessione

1. Controlla il ramo, lo stato Git e le modifiche locali. Preserva il lavoro esistente. Per gli interventi sul sito online verifica anche la versione pubblicata.
2. Leggi le attività aperte e consulta le sezioni pertinenti della [guida tecnica](utility/guida-tecnica.md). Per One Piece vedi anche [fonti e strumenti](utility/optcg/README.md).
3. Prima di usare gli strumenti verifica Node 22.12 o successivo e le dipendenze. Se mancano o sono disallineate, esegui tu `npm ci` dalla radice. Per gli strumenti One Piece che usano Sharp esegui anche `npm ci --prefix utility/optcg`.
4. Verifica le modifiche con i test pertinenti e usa `npm test` prima della pubblicazione. Quando viene richiesto di risolvere un deploy fallito, dopo i test pubblica la correzione su main e verifica il workflow fino alla conclusione. Per le altre attività lavora in locale salvo indicazioni diverse.
5. **Aggiorna sempre il README durante la sessione e prima di interromperti.** Rimuovi i lavori conclusi e aggiorna le istruzioni cambiate. Per ogni attività sospesa lascia il punto raggiunto, i file utili, il prossimo passo e gli eventuali dubbi da chiarire. Evita cronologie, registri dei deploy ed esportazioni di osservazioni.

## Skill grafiche su un nuovo PC

Le skill sono globali e non arrivano con il pull. Cercare `$CODEX_HOME/skills/<nome>/SKILL.md` (di norma `~/.codex/skills/`, su Windows `%USERPROFILE%\.codex\skills\`). Se mancano, usare lo skill-installer di Codex con queste fonti e conservare anche le sottocartelle di ciascuna skill.

- [design-taste-frontend](https://github.com/Leonxlnx/taste-skill) per composizione e tipografia.
- [emil-design-eng](https://github.com/emilkowalski/skills) per interazioni e movimento.
- [impeccable](https://github.com/pbakaus/impeccable) per revisione e accessibilità.

Riavviare Codex dopo l’installazione. Non installare nella repository né creare `.agents`.

## Interfaccia

La valuta del menu Account segue la libreria sincronizzata per gli utenti autenticati (`currency`). Gli ospiti usano solo la chiave locale `atlas.currency`. Acquisti e file esportati restano in euro. Usare il cambio più recente per i totali e il cambio storico per il grafico. Cardmarket privilegia il minimo, poi il trend. I prezzi della guida Cardmarket sono aggregati per prodotto. Solo i link alle offerte filtrano per lingua della stampa e condizione minima Near Mint. Mantenere i link dei venditori nella valuta originale.

Per Preferiti e Collezione l’ordine personalizzato corrisponde all’array `favorites` della lista. Conservare gli ID delle singole stampe e verificare il riordino con una ricerca attiva e dopo una modifica da un altro dispositivo. La scelta dell’ordinamento è locale per utente e lista. Il quaderno parte con una pagina utilizzabile a destra e una controcopertina fissa a sinistra, esclusa dal conteggio. Limite di dieci pagine vuote totali per lista e formato, anche consecutive. Se si svuotano altre pagine, conservare le prime dieci vuote e tutte le carte. Su touch lo swipe orizzontale gira pagina, la maniglia sposta la carta. Conservare il numero di pagine in `binder.pages` per formato anche se le ultime tasche sono vuote. Il percorso `#preferiti/gioco/quaderno/idLista/formato/pagina` vale anche per `#collezione`. Navigazione per viste 1, 2-3, 4-5 e così via. Inserire dopo l’ultima facciata visibile. Eliminare solo facciate vuote e conservare almeno una pagina. Usare `data-turn` per il quaderno e `data-step` solo per la scheda carta. Ogni lista conserva in `binder.slots` posizioni indipendenti per 2×2 e 3×3, sincronizzate con la libreria per gli utenti autenticati e locali per gli ospiti. Selezionare una tasca vuota per inserire una carta. La × libera solo la tasca, mentre rimuovere dalla lista libera entrambi i formati. Nel quaderno si può selezionare la maniglia, cambiare pagina e selezionare la destinazione.

Per One Piece conservare `editionDates` sui prodotti ANNIV e le immagini in `public/logos/onepiece/ANNIV_*.webp`. Per i primi tre set le date internazionali della confezione giapponese sono quelle delle schede Bandai [1](https://en.onepiece-cardgame.com/products/other/goods_set_1st-anniversary.php), [2](https://en.onepiece-cardgame.com/products/other/goods_set_2nd-anniversary.php) e [3](https://en.onepiece-cardgame.com/products/other/anniversaryset3rd.php). Le confezioni inglesi hanno date distinte. Per ANNIV_4 verificare la data internazionale quando sarà pubblicata. [Febbraio 2027](https://essential-japan.com/news/one-piece-card-game-announces-4th-anniversary-set-as-9-new-promo-cards-revealed/) è la previsione per la prima spedizione in Giappone.

La scheda carta usa #carta/gioco/id/prodotto/lingua. Verificare apertura diretta, sezioni info, prezzi e varianti e ritorno alla posizione della lista filtrata.

La pagina `public/info.html` è raggiungibile da Account e dal footer. Il proprietario aggiungerà il video di installazione della web app. Su desktop da 1000 px il menu è laterale, su tablet orizzontale, su telefono in basso. Nella home conservare tre immagini di carte esistenti senza SAMPLE. I loghi delle espansioni speciali Pokémon sono referenziati nei singoli prodotti di `public/catalog.js` tramite `image` e `symbol`. Fonti per i loghi mancanti [Pokellector EN](https://www.pokellector.com/sets) e [JP](https://jp.pokellector.com/sets).

Il font variabile Manrope è servito localmente da `public/fonts` con licenza OFL. La palette neutra condivisa è in `public/style.css` (variabili di `:root`). Per i componenti e gli adattamenti mobile vedi `public/layout.css`. Mantieni i filtri diretti a clic singolo dove possibile. Le rarità Pokémon si distribuiscono su più righe secondo lo spazio, senza scorrimento orizzontale né una riga obbligatoria per famiglia.

## Regole per le carte

Se una carta viene eliminata, rimuoverla anche dai preferiti interessati senza creare alias. Riepilogare al proprietario carte, liste e utenti coinvolti, indicando se non è stato possibile verificare Firebase.

- Prima di aggiornare le carte, consulta le regole su [dati, immagini e prodotti](utility/guida-tecnica.md#dati-immagini-e-prodotti) e, per le promozionali, sulle [date delle promo](utility/guida-tecnica.md#date-promo).

## Lavori aperti

- **TCGplayer One Piece** — Controllare le finiture PRB e le promo ancora prive di un ID univoco oltre alle 7.548 associazioni già registrate con `utility/optcg/tcg-compare.cjs`. Per PRB01 e PRB02 più stampe possono usare la stessa immagine. Il generatore condivide la quotazione inglese a parità di codice, set, prodotto e file inglese se i riferimenti di mercato concordano. Per distinguere Jolly Roger Foil e Reprint (OP04-089, OP04-100, OP05-015 e OP05-034) cercare dati di finitura anche quando le foto coincidono. Dopo il prossimo push verificare il primo aggiornamento congiunto Cardmarket, TCGplayer e cambio BCE su GitHub Actions.

- **Allenatori Pokémon** — Tutte le 5.955 stampe Allenatore hanno nomi italiani e francesi. Le 3.027 con effetto inglese hanno le due traduzioni. Per le promo giapponesi senza equivalente italiano documentato conservare i titoli provvisori finché si trova una scansione o un elenco ufficiale della stampa corrispondente. Per i nomi italiani specifici della stampa consultare prima `titlesIt` in `utility/trainer-translations.json` (ID, titolo originale e fonte). Per le carte senza testo inglese cercare prima set e numero esatti in TCGdex. Mantenere i prefissi XY, TG, GG e SV. In `utility/trainer-data.mjs` per integrare gli effetti dalle ristampe richiedere identico testo inglese e traduzione univoca. Per le scansioni italiane consultare `scansIt` in `utility/trainer-translations.json` prima di trascrivere. Per gli effetti multilingue usare `prints` con il riferimento alla stampa di origine. Le traduzioni editoriali di `utility/trainer-translations.json` colmano solo i campi mancanti. Verificare anche la copertura con `node --test utility/gameplay-filters.test.mjs`.

- **Pokémon** — TCGplayer contiene 19.475 associazioni in `utility/pokemon-usd-bindings.json`. Le stampe con `regionalSourceId` riusano la scansione e la quotazione Cardmarket della stessa lingua. Non eliminare la stampa di origine. Verificare le nuove voci `unlisted` Cardmarket e le scansioni giapponesi senza prodotto o numero univoco. Per Spada e Scudo controllare le quattro promo Professor Program ancora aperte nel gruppo TCGCSV 2332 — Kabu 186, Friends in Galar 140 Top 8, Kamado 149 e Professor Laventon 162. Escludere 556967 per Top 8. La scansione mostra soltanto Professor Program. Restano da verificare separatamente 5 varianti di Sole e Luna. Ultra Ball 135 STAFF Europa, STAFF Oceania e Top 8 Nord America richiedono il timbro esatto. Per Fennekin 15 manca un prodotto verificato, per Melmetal 129 manca la foto di 276390 e 264434 è senza timbro. Per Scarlatto e Violetto restano 66 varianti speciali e 4 promo. Le immagini locali di SVP 107–109 non riportano il numero del mazzo Pikachu necessario a distinguere le stampe Battle Academy 2024 (gruppo 23520). Per Terapagos & Friends verificare il prodotto Horizons. Non dedurre il numero della stampa dal solo artwork. Ricalcolare le coperture linguistiche dopo il recupero delle stampe. Completare i 607 nomi italiani e le descrizioni di attacchi e abilità mancanti (1.119 italiane e 2 francesi). I nomi francesi sono completi. Per elencare i campi mancanti senza riscrivere il catalogo eseguire `python utility/pokemon_sources.py --missing temp/traduzioni.csv`. Per Golbat (Skyridge 60) manca un nome nella descrizione francese su Poképédia. Per Bronzor (Platinum Arceus 34) cercare una fonte francese che riporti 30 + 30 danni. Usare esclusivamente testi attestati e sostituire le vecchie rese editoriali quando si trova la fonte. Registrare stampa, mossa, testo originale e URL in `utility/pokemon-sourced.json`. Vedi la guida tecnica per la rigenerazione.

- **Varianti Pokémon** — Il pannello di gioco copre 34.692 su 35.677 stampe Pokémon. Restano 985 schede. Per le ristampe identiche verificate sulla scansione usare ruleRef e registrare il percorso in source senza duplicare gli effetti. Conservare le corrispondenze verificate con Limitless e TCGdex in utility/pokemon-supplement.json, letto da utility/pokemon-effects.py. Estendere le firme degli effetti ai prodotti senza dati completi. Vedi la guida tecnica. Non dedurre equivalenze dal solo nome.

- **Scansioni One Piece** — Cercare originali puliti per le 161 ricostruzioni ancora senza riferimento. Il CDN TCGplayer restituisce HTTP 403 per le nove scansioni con ID noto (otto EB06 e ST21-017). Cercare una fonte alternativa prima di riprovare. Il conteggio aggiornato viene da `utility/optcg/processed.json` (campo `reference` nullo). Rigenerare `temp/onepiece-aggiornamento.html` con `node utility/optcg/report-final.mjs`. Vedere [strumenti e fonti](utility/optcg/README.md). Verificare visivamente lingua, bordi, timbri e finitura prima di sostituire i file. Conservare SAMPLE in assenza di una scansione autentica pulita.

- **Prezzi** — Proseguire dai casi aperti in [report Cardmarket](utility/cardmarket-da-verificare.html). In attesa di un catalogo successivo ai 13.373 prodotti del 27 dicembre 2026 o di riscontri diretti sulle finiture. Per ST37 e ST38 il catalogo del 27 dicembre 2026 riporta rispettivamente le edizioni 7006 e 7005. Le 34 alternative sono collegate a TCGplayer. Su Cardmarket ogni mazzo ha 17 codici con un solo prodotto candidato per codice e 34 stampe inglesi locali (normale e alternativa). Confermare lingua e finitura prima di collegare una delle due stampe. Restano senza corrispondenza 16 voci EB06, 10 Best Selection 7 EN e 5 Best Selection 2 JP. Per EB06 e Best Selection 2 e 7 usare `node utility/optcg/check-previews.mjs temp/cm-current.json` con il nuovo catalogo prodotti One Piece. Controllare i candidati prima di aggiungere `--apply` e rigenerare il report con `npm run cardmarket:da-verificare`. Distinguere le associazioni mancanti dai prodotti già collegati senza quotazione.

## Solo su richiesta esplicita

Escludere questa attività da richieste generiche come “prosegui con le cose da fare nel README”.

- **Scan** — Riguardo lo scan One Piece, i DON dello scan continuano a mostrare “DON” 3 volte, mentre devono mostrare il nome e l’eventuale espansione. Da cosa deriva quel “DON” 3 volte? Inoltre ancora non riconosce affatto leader e promo, non sembra identificarli bene. Inoltre lo scan Pokémon continua a fallire.

- **Aggiornamento sezioni** — Si potrebbero unire le sezioni 'Preferiti' e 'Collezione'. In tal caso sarebbe da gestire l'inserimento nella nuova lista unificata, e la navigazione tra carte possedute e non nella sezione unificata.

## Dove conservare i file

- `public/` contiene il sito e i dati pubblici. Usa `utility/catalog.mjs` per rigenerare il catalogo.
- `utility/` contiene test, strumenti, tabelle, documentazione e report da ritrovare sull’altro PC. Mantieni qui anche i materiali necessari per riprendere lavori incompleti.
- `temp/` contiene solo file sacrificabili. Può essere svuotata fra le sessioni. Ricreala se manca.
- I manifesti npm e i lockfile vanno in Git. Ogni PC installa localmente le proprie dipendenze. Conserva credenziali e token fuori dalla repository. Limita le regole di `.gitignore` ai percorsi locali esistenti.
- Lascia nella radice i file di configurazione di Git, npm e Firebase. I workflow restano in `.github/workflows/`. Non creare `.agents`.
