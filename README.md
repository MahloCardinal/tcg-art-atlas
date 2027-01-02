# TCG Art Atlas · Guida operativa

**Leggi questo file all’inizio di ogni sessione**, anche dopo un pull o un cambio di PC. È una guida operativa non vincolante. Le indicazioni attuali del proprietario hanno la precedenza. In caso di dubbi chiedi a lui prima di decidere.

Per comandi e controlli consulta [Operazioni ricorrenti](utility/guida-tecnica.md#operazioni-ricorrenti). Per Firebase segui [Preferiti e osservazioni](utility/guida-tecnica.md#preferiti-e-osservazioni).

## Inizio e fine sessione

1. Controlla il ramo, lo stato Git e le modifiche locali. Preserva il lavoro esistente. Per gli interventi sul sito online verifica anche la versione pubblicata.
2. Leggi le attività aperte e consulta le sezioni pertinenti della [guida tecnica](utility/guida-tecnica.md). Per One Piece vedi anche [fonti e strumenti](utility/optcg/README.md).
3. Prima di usare gli strumenti verifica Node 22.12 o successivo e le dipendenze. Se mancano o sono disallineate, esegui tu `npm ci` dalla radice. Per gli strumenti One Piece che usano Sharp esegui anche `npm ci --prefix utility/optcg`.
4. Verifica le modifiche con i test pertinenti e usa `npm test` prima della pubblicazione. Quando viene richiesto di risolvere un deploy fallito, dopo i test pubblica la correzione su main e verifica il workflow fino alla conclusione. Per le altre attività lavora in locale salvo indicazioni diverse.
5. **Aggiorna sempre il README durante la sessione e prima di interromperti.** Rimuovi i lavori conclusi e aggiorna le istruzioni cambiate. Per ogni attività sospesa indica solo il prossimo passo, i file utili e i vincoli da verificare. Evita cronologie, registri dei deploy ed esportazioni di osservazioni.

## Skill grafiche su un nuovo PC

Le skill sono globali e non arrivano con il pull. Cercare `$CODEX_HOME/skills/<nome>/SKILL.md` (di norma `~/.codex/skills/`, su Windows `%USERPROFILE%\.codex\skills\`). Se mancano, usare lo skill-installer di Codex con queste fonti e conservare anche le sottocartelle di ciascuna skill.

- [design-taste-frontend](https://github.com/Leonxlnx/taste-skill) per composizione e tipografia.
- [emil-design-eng](https://github.com/emilkowalski/skills) per interazioni e movimento.
- [impeccable](https://github.com/pbakaus/impeccable) per revisione e accessibilità.

Riavviare Codex dopo l’installazione. Non installare nella repository né creare `.agents`.

## Interfaccia

La valuta del menu Account segue la libreria sincronizzata per gli utenti autenticati (`currency`). Gli ospiti usano solo la chiave locale `atlas.currency`. Acquisti e file esportati restano in euro. Usare il cambio più recente per i totali e il cambio storico per il grafico. Cardmarket privilegia il minimo, poi il trend. I prezzi della guida Cardmarket sono aggregati per prodotto. Solo i link alle offerte filtrano per lingua della stampa e condizione minima Near Mint. Mantenere i link dei venditori nella valuta originale.

Per Preferiti e Collezione l’ordine personalizzato corrisponde all’array `favorites` della lista. Conservare gli ID delle singole stampe e verificare il riordino con una ricerca attiva e dopo una modifica da un altro dispositivo. La scelta dell’ordinamento è locale per utente e lista. Il quaderno parte con una pagina utilizzabile a destra e una controcopertina fissa a sinistra, esclusa dal conteggio. Limite di dieci pagine vuote totali per lista e formato, anche consecutive. Se si svuotano altre pagine, conservare le prime dieci vuote e tutte le carte. Su touch lo swipe orizzontale gira pagina, la maniglia sposta la carta. Conservare il numero di pagine in `binder.pages` per formato anche se le ultime tasche sono vuote. Il percorso `#preferiti/gioco/quaderno/idLista/formato/pagina` vale anche per `#collezione`. Navigazione per viste 1, 2-3, 4-5 e così via. Inserire nella posizione scelta e spostare le facciate successive. Conservare sempre almeno una facciata utilizzabile. Eliminando l’ultima piena, svuotarla e conservare le carte nella lista. Usare `data-turn` per il quaderno e `data-step` solo per la scheda carta. Ogni lista conserva in `binder.slots` posizioni indipendenti per 2×2 e 3×3, sincronizzate con la libreria per gli utenti autenticati e locali per gli ospiti. Selezionare una tasca vuota per inserire una carta. La × libera solo la tasca, mentre rimuovere dalla lista libera entrambi i formati. Nel quaderno si può selezionare la maniglia, cambiare pagina e selezionare la destinazione.

Per One Piece conservare `editionDates` sui prodotti ANNIV e le immagini in `public/logos/onepiece/ANNIV_*.webp`. Per i primi tre set le date internazionali della confezione giapponese sono quelle delle schede Bandai [1](https://en.onepiece-cardgame.com/products/other/goods_set_1st-anniversary.php), [2](https://en.onepiece-cardgame.com/products/other/goods_set_2nd-anniversary.php) e [3](https://en.onepiece-cardgame.com/products/other/anniversaryset3rd.php). Le confezioni inglesi hanno date distinte. Per ANNIV_4 verificare la data internazionale quando sarà pubblicata. [Febbraio 2027](https://essential-japan.com/news/one-piece-card-game-announces-4th-anniversary-set-as-9-new-promo-cards-revealed/) è la previsione per la prima spedizione in Giappone.

La scheda carta usa #carta/gioco/id/prodotto/lingua. Verificare apertura diretta, sezioni info, prezzi e varianti e ritorno alla posizione della lista filtrata.

La pagina `public/info.html` è raggiungibile da Account e dal footer. Il proprietario aggiungerà il video di installazione della web app. Su desktop da 1000 px il menu è laterale, su tablet orizzontale, su telefono in basso. Nella home conservare tre immagini di carte esistenti senza SAMPLE. I loghi delle espansioni speciali Pokémon sono referenziati nei singoli prodotti di `public/catalog.js` tramite `image` e `symbol`. Fonti per i loghi mancanti [Pokellector EN](https://www.pokellector.com/sets) e [JP](https://jp.pokellector.com/sets).

Il font variabile Manrope è servito localmente da `public/fonts` con licenza OFL. La palette neutra condivisa è in `public/style.css` (variabili di `:root`). Per i componenti e gli adattamenti mobile vedi `public/layout.css`. Mantieni i filtri diretti a clic singolo dove possibile. Le rarità Pokémon si distribuiscono su più righe secondo lo spazio, senza scorrimento orizzontale né una riga obbligatoria per famiglia.

## Regole per le carte

Se una carta viene eliminata, rimuoverla anche dai preferiti interessati senza creare alias. Riepilogare al proprietario carte, liste e utenti coinvolti, indicando se non è stato possibile verificare Firebase.

- Prima di aggiornare le carte, consulta le regole su [dati, immagini e prodotti](utility/guida-tecnica.md#dati-immagini-e-prodotti) e, per le promozionali, sulle [date delle promo](utility/guida-tecnica.md#date-promo).

- **Ristampe giapponesi** — Confrontare il numero della stampa con le [checklist giapponesi](https://bulbapedia.bulbagarden.net/wiki/List_of_Japanese_TCG_Expansions) e le scansioni di [Limitless](https://limitlesstcg.com/cards/jp) e [Japanese Poké Cards](https://japanesepokecards.com/sets/). Verificare anche le immagini in `imageVersions` delle carte inglesi. Riutilizzare il file per la stessa stampa, preservando codici di set diversi. Per gli Allenatori con regole identiche usare `reprints` in `utility/trainer-translations.json` con ID originale e URL della fonte.

- **30th Celebration Giappone (M6a)** — [Elenco ufficiale](https://www.pokemon-card.com/card-search/resultAPI.php?pg=961&regulation=all&page=1) di 172 schede. Conservare separate le [due metà LEGEND](https://www.pokemon-card.com/card-search/details.php/card/50728/regu/all) e includere i tre Mew RGB (TCGplayer 717600–717602). Totale 176 stampe.
- **Schede di gioco Pokémon** — Copertura completa delle 37.770 stampe di categoria `Pokemon`. Per le nuove stampe controllare numero, attacchi, costi, debolezze e resistenze sulla scansione. Nelle promo distinguere il numero di catalogo «No.» dal codice stampato. Registrare la scansione in `source` e la fonte esterna in `reference` in `utility/pokemon-supplement.json`, letto da `utility/pokemon-effects.py`. Usare `ruleRef` soltanto per ristampe con regole identiche. Dopo modifiche a regole o carte Allenatore eseguire `node utility/pokemon-battle.mjs` per rigenerare i gruppi delle schede. `pokemon-effects.py` lo esegue già a fine importazione. Verificare la copertura con `node --test utility/pokemon-groups.test.mjs`.

- **Prezzi Pokémon giapponesi** — Per le 538 voci del catalogo Cardmarket usare il controllo in `utility/cardmarket-pokemon.test.mjs`. Le 852 stampe delle otto espansioni giapponesi sono associate. Per le ristampe regionali controllare prima anche `regionalSourceId` e `regionalSourceProduct`. Non dedurre il numero della carta dalla posizione nel listino, in particolare per VSTAR Universe 202–204 e Shiny Star V 087–088. Nel Premium Champion Pack diversi prodotti hanno solo il minimo ordinario. Non sostituire il trend mancante con quello di una finitura diversa.

## Lavori aperti

### One Piece

- **Scansioni** — Filtrare `utility/optcg/processed.json` per `reference === null`. Cercare originali con bordi completi e senza riflessi su [ExBurst](https://exburst.dev/opcg/cards/EB06-008) e nelle [altre fonti](utility/optcg/README.md). Verificare lingua, variante, timbro e finitura. Per PE_OP01 confrontare il testo di prima tiratura con le [errata Bandai](https://en.onepiece-cardgame.com/rules/announcements/op01.php). Non sostituire le foil con scansioni generiche e conservare SAMPLE finché manca l’originale pulito. Rigenerare il confronto con `node utility/optcg/report-final.mjs`.
- **TCGplayer** — Verificare le finiture dei DON!! OP10 (624357) ed EB03 (710745). Per PRB01 cercare nuovi prodotti nel gruppo 23496. Non dedurre Jolly Roger o Textured da Foil. Confrontare timbri, premi e `sourceLabel` con `utility/optcg/tcg-compare.cjs`. Registrare le finiture in `utility/optcg/tcg-bindings.mjs`.
- **Cardmarket** — Per EB06, Best Selection 7 EN e 2 JP scaricare il [listino prodotti](https://downloads.s3.cardmarket.com/productCatalog/productList/products_singles_18.json) in `temp/cm-current.json`. Eseguire `node utility/optcg/check-previews.mjs temp/cm-current.json`, controllare le corrispondenze prima di usare `--apply` e rigenerare il [report](utility/cardmarket-da-verificare.html) con `npm run cardmarket:da-verificare`. Distinguere le associazioni mancanti dai prodotti senza prezzo.

### Pokémon

- **Traduzioni** — Cercare scansioni italiane di Lapras HGSS14 (Ferry) e Porygon-Z DP35 (Install, Learning). Per DP35 verificare prima la distribuzione italiana su [LPP](https://www.lppcollecting.it/pokemon/ricercacarte.php?poke_idrarita=0&poke_idserie=3001003&poke_ricerca=&poke_tipocarta=tutte). Lasciare vuoti i campi locali senza edizione documentata. Riesaminare i casi provvisori con nuove fonti. Eseguire `python utility/pokemon_sources.py --missing temp/traduzioni.csv --english-fallback temp/inglese.csv`.
- **Allenatori** — Per le promo giapponesi cercare i titoli italiani per set e numero in TCGdex o su scansioni ufficiali. Conservare i prefissi XY, TG, GG e SV. Consultare `titlesIt`, `scansIt` e `prints` in `utility/trainer-translations.json`. Riutilizzare effetti solo con testo inglese identico e traduzione univoca. Verificare con `node --test utility/gameplay-filters.test.mjs`.
- **Cardmarket** — Partire dal [report](utility/cardmarket-da-verificare.html) e confrontare numero e finitura con la scansione tramite `utility/cardmarket-pokemon-associate.py`. Controllare le voci `unlisted` e le scansioni giapponesi prive di codice univoco. Per le ristampe regionali seguire `regionalSourceId` e conservare la stampa di origine.
- **TCGplayer** — Confrontare le scansioni EN prive di associazione in `utility/pokemon-usd-bindings.json` con gruppi espliciti (`node utility/pokemon-tcgplayer.mjs --expand ID`). Verificare il timbro esatto. Per i [Mondiali](https://bulbapedia.bulbagarden.net/wiki/World_Championships_Deck_(TCG)) usare giocatore e anno del mazzo.
  - Distinguere Erba 2009 con timbro Pokémon Organized Play dalle Energie ordinarie senza numero.
  - Cercare FINALIST per Tropical Wind DP25 e DP48, CHAMPION per Tropical Beach BW50.
  - Sole e Luna — Ultra Ball 135 STAFF Europa, STAFF Oceania e Top 8 Nord America, Fennekin 15 e Melmetal 129 (verificare la foto di 276390, escludere 264434).
  - Spada e Scudo — Gruppo 2332, Kabu 186, Friends in Galar 140 Top 8 (escludere 556967), Kamado 149 e Professor Laventon 162.
  - Scarlatto e Violetto — Escludere 615010 per Carmine STAFF, 694712 per Pidgeot ex Great Ball League e 688885 per Glass Trumpet Asia Championship. Per SVP 107–109 richiedere il numero del mazzo Pikachu (gruppo 23520). Ricalcolare le coperture linguistiche dopo le correzioni.

## Dove conservare i file

- `public/` contiene il sito e i dati pubblici. Usa `utility/catalog.mjs` per rigenerare il catalogo.
- `utility/` contiene test, strumenti, tabelle, documentazione e report da ritrovare sull’altro PC. Mantieni qui anche i materiali necessari per riprendere lavori incompleti.
- `temp/` contiene solo file sacrificabili. Può essere svuotata fra le sessioni. Ricreala se manca.
- I manifesti npm e i lockfile vanno in Git. Ogni PC installa localmente le proprie dipendenze. Conserva credenziali e token fuori dalla repository. Limita le regole di `.gitignore` ai percorsi locali esistenti.
- Lascia nella radice i file di configurazione di Git, npm e Firebase. I workflow restano in `.github/workflows/`. Non creare `.agents`.
