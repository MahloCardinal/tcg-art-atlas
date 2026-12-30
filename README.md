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

- **Schede di gioco Pokémon** — Copertura completa delle 35.677 stampe di categoria `Pokemon`. Per le nuove stampe controllare numero, attacchi, costi, debolezze e resistenze sulla scansione. Nelle promo distinguere il numero di catalogo «No.» dal codice stampato. Registrare la scansione in `source` e la fonte esterna in `reference` in `utility/pokemon-supplement.json`, letto da `utility/pokemon-effects.py`. Usare `ruleRef` soltanto per ristampe con regole identiche. Dopo modifiche a regole o carte Allenatore eseguire `node utility/pokemon-battle.mjs` per rigenerare i gruppi delle schede. `pokemon-effects.py` lo esegue già a fine importazione. Verificare la copertura con `node --test utility/pokemon-groups.test.mjs`.

## Lavori aperti


## Lavori bloccati

Ignorare l’intera sezione quando viene chiesto di proseguire con il README. Riprendere un punto solo se il titolare lo richiede esplicitamente, anche se nel frattempo sono disponibili nuovi dati.

- **Traduzioni Pokémon** — Restano 3 nomi italiani da verificare sulle scansioni. Anche le immagini di [Lapras](https://www.pokemonmillennium.net/wp-content/uploads/2018/04/HGSS14.jpg) e [Porygon-Z](https://www.pokemonmillennium.net/wp-content/uploads/2018/04/DP35.jpg) su Pokémon Millennium sono in inglese. Lapras HGSS14 (Ferry) ha una stampa italiana. Per Porygon-Z DP35 (Install, Learning) [LPP](https://www.lppcollecting.it/pokemon/ricercacarte.php?poke_idrarita=0&poke_idserie=3001003&poke_ricerca=&poke_tipocarta=tutte) elenca solo la versione inglese. Verificare la distribuzione prima di tradurre. Per le carte senza edizione locale lasciare l'inglese senza copiarlo nei campi locali.
  - Eseguire `python utility/pokemon_sources.py --missing temp/traduzioni.csv --english-fallback temp/inglese.csv` e aggiornare i conteggi dopo ogni lotto. Dei 1.082 campi lasciati in inglese, 450 riguardano edizioni senza localizzazione o nomi lasciati in bianco. Sono provvisori i 622 campi delle stampe solo giapponesi nel catalogo e i 10 di prodotti senza una stampa italiana documentata nei repertori consultati. Rivederli se emergono nuove fonti. Vedi la guida tecnica per i criteri.

- **TCGplayer One Piece** — 7.747 associazioni. Tutte le carte EN PRB02 sono collegate. Per le 19 stampe EN PRB01 rimaste distinguere ristampe ordinarie e finiture speciali. Per OP04-036 e OP02-117 le Jolly Roger con il motivo a teschi e le Textured sono già collegate separatamente. Per i DON!! controllare la finitura di OP10 (624357) e di EB03 Heroines (710745) prima di scegliere tra Normal e Foil. Non dedurre Jolly Roger o Textured dal solo termine Foil. In `utility/optcg/tcg-bindings.mjs`, `reviewedFinishes` indica la scheda inglese OP.TCG e il prodotto verificato. Le copie della stessa stampa inglese possono condividere il prezzo. Usare `utility/optcg/tcg-compare.cjs` per altri candidati. Per le promo controllare anche `sourceLabel`, timbri e premi. Per Ryuma P-072 verificare la firma di Oda prima di associare 626673. P-043 Convention Promo 2024 usa il quinto campo per la finitura Foil.

- **Prezzi** — [Report Cardmarket](utility/cardmarket-da-verificare.html). ST37 e ST38 completati per codice e versione. Le V.2 sono identificate dalla coppia univoca di ID Cardmarket per codice ed edizione, dalle foto delle basi, dalle schede V.2 di [ST37](https://holotrends.com/one-piece/starter-deck-the-desert-princess-and-the-pirates/) e [ST38](https://holotrends.com/one-piece/starter-deck-baroque-works/) e dalle parallele TCGplayer. Nel catalogo del 30 dicembre 2026 restano senza corrispondenza 16 EB06, 10 Best Selection 7 EN e 5 Best Selection 2 JP. Con un catalogo più recente eseguire `node utility/optcg/check-previews.mjs temp/cm-current.json`, controllare prima di aggiungere `--apply` e rigenerare con `npm run cardmarket:da-verificare`. Distinguere le associazioni mancanti dai prodotti già collegati senza quotazione.

- **Scansioni One Piece** — Cercare originali puliti per le 153 ricostruzioni ancora senza riferimento. Per nuove pubblicazioni provare anche [ExBurst](https://exburst.dev/opcg/cards/EB06-008), verificando il codice inglese e le eventuali varianti. Su 23 ricostruzioni con ID TCGplayer, 22 immagini ad alta risoluzione restituiscono HTTP 403. Per P-043 Convention Promo il prodotto 552131 mostra l’immagine generica, senza il riflesso della stampa foil. Conservare la scansione foil. Cercare una fonte alternativa prima di riprovare. Il conteggio aggiornato viene da `utility/optcg/processed.json` (campo `reference` nullo). Rigenerare `temp/onepiece-aggiornamento.html` con `node utility/optcg/report-final.mjs`. Vedere [strumenti e fonti](utility/optcg/README.md). Verificare visivamente lingua, bordi, timbri e finitura prima di sostituire i file. Conservare SAMPLE in assenza di una scansione autentica pulita.

- **Allenatori Pokémon** — Tutte le 5.955 stampe Allenatore hanno nomi italiani e francesi. Le 3.027 con effetto inglese hanno le due traduzioni. Per le promo giapponesi senza equivalente italiano documentato conservare i titoli provvisori finché si trova una scansione o un elenco ufficiale della stampa corrispondente. Per i nomi italiani specifici della stampa consultare prima `titlesIt` in `utility/trainer-translations.json` (ID, titolo originale e fonte). Per le carte senza testo inglese cercare prima set e numero esatti in TCGdex. Mantenere i prefissi XY, TG, GG e SV. In `utility/trainer-data.mjs` per integrare gli effetti dalle ristampe richiedere identico testo inglese e traduzione univoca. Per le scansioni italiane consultare `scansIt` in `utility/trainer-translations.json` prima di trascrivere. Per gli effetti multilingue usare `prints` con il riferimento alla stampa di origine. Le traduzioni editoriali di `utility/trainer-translations.json` colmano solo i campi mancanti. Verificare anche la copertura con `node --test utility/gameplay-filters.test.mjs`.

- **Pokémon** — TCGplayer contiene 21.886 associazioni in `utility/pokemon-usd-bindings.json`. Al 29 dicembre 21.751 hanno un prezzo. Restano 142 stampe EN senza prodotto, comprese 60 varianti con suffisso `-v-`. Per aggiornare le corrispondenze usare gruppi TCGCSV espliciti con `node utility/pokemon-tcgplayer.mjs --expand ID` e verificare separatamente i timbri STAFF e Winner. Per i Mondiali usare l’anno nel nome del mazzo e il giocatore indicato nella [lista dei mazzi](https://bulbapedia.bulbagarden.net/wiki/World_Championships_Deck_(TCG)). I gruppi interni possono riportare l’anno di vendita successivo. Verificare la scansione di Grass Energy Prize Pack Series Two, priva del timbro del prodotto 492719. Le stampe con `regionalSourceId` riusano la scansione e la quotazione Cardmarket della stessa lingua. Non eliminare la stampa di origine. Verificare le nuove voci `unlisted` Cardmarket e le scansioni giapponesi senza prodotto o numero univoco. Per Spada e Scudo controllare le quattro promo Professor Program ancora aperte nel gruppo TCGCSV 2332 — Kabu 186, Friends in Galar 140 Top 8, Kamado 149 e Professor Laventon 162. Tra i 70 prodotti del gruppo 2332 al 30 dicembre, solo 556967 corrisponde a uno di questi numeri. Escluderlo per Top 8. La scansione mostra soltanto Professor Program. Restano da verificare separatamente 5 varianti di Sole e Luna. Ultra Ball 135 STAFF Europa, STAFF Oceania e Top 8 Nord America richiedono il timbro esatto. Per Fennekin 15 manca un prodotto verificato, per Melmetal 129 manca la foto di 276390 e 264434 è senza timbro. Per Scarlatto e Violetto restano 20 varianti speciali e 3 promo. Escludere Carmine 615010 per STAFF, Pidgeot ex 694712 per Great Ball League e Glass Trumpet 688885 per Asia Championship perché i timbri non corrispondono. Le immagini locali di SVP 107–109 non riportano il numero del mazzo Pikachu necessario a distinguere le stampe Battle Academy 2024 (gruppo 23520). Non dedurre il numero della stampa dal solo artwork. Ricalcolare le coperture linguistiche dopo il recupero delle stampe.

## Solo su richiesta esplicita

Escludere questa attività da richieste generiche come “prosegui con le cose da fare nel README”.

- **Aggiornamento sezioni** — Si potrebbero unire le sezioni 'Preferiti' e 'Collezione'. In tal caso sarebbe da gestire l'inserimento nella nuova lista unificata, e la navigazione tra carte possedute e non nella sezione unificata.

## Dove conservare i file

- `public/` contiene il sito e i dati pubblici. Usa `utility/catalog.mjs` per rigenerare il catalogo.
- `utility/` contiene test, strumenti, tabelle, documentazione e report da ritrovare sull’altro PC. Mantieni qui anche i materiali necessari per riprendere lavori incompleti.
- `temp/` contiene solo file sacrificabili. Può essere svuotata fra le sessioni. Ricreala se manca.
- I manifesti npm e i lockfile vanno in Git. Ogni PC installa localmente le proprie dipendenze. Conserva credenziali e token fuori dalla repository. Limita le regole di `.gitignore` ai percorsi locali esistenti.
- Lascia nella radice i file di configurazione di Git, npm e Firebase. I workflow restano in `.github/workflows/`. Non creare `.agents`.
