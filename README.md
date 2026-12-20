# TCG Art Atlas · Guida operativa

**Leggi questo file all’inizio di ogni sessione**, anche dopo un pull o un cambio di PC. È una guida operativa non vincolante. Le indicazioni attuali del proprietario hanno la precedenza. In caso di dubbi chiedi a lui prima di decidere.

Prima del push eseguire `npm test` fino alla fine. Dopo i test unitari viene eseguito anche `utility/site.mjs --test`. Tenere la registrazione degli eventi dei moduli fuori dai blocchi di funzioni caricati in isolamento da questo controllo.

Per i filtri One Piece verificare con `node --test utility/gameplay-filters.test.mjs` che la selezione multipla dei costi escluda la Vita dei Leader. In italiano mantenere il termine Counter.

Su Android verificare i link dei prezzi dalla PWA installata. Il tocco normale richiede Chrome esterno e mantiene come alternativa il link HTTPS. Verificare anche la ricerca Cardmarket senza quotazione.

Nel popup verificare il cambio lingua su desktop e mobile. Ogni lingua propone le proprie stampe e conserva la selezione fino alla chiusura. Il grafico usa EUR o USD, i listini mantengono la valuta del venditore. I dati simulati sono indicati e solo locali.

Per verificare le regole Pokémon nel popup usare Dragapult ex, che presenta sia la regola ex sia Teracristal. I simboli Energia in `public/popup/pokemon-symbols.png` usano le coordinate del [foglio di stile Pokémon](https://www.pokemon-card.com/assets/css/card-search/detail.css) riportate in `public/card-extras.js`.

## Inizio e fine sessione

1. Controlla il ramo, lo stato Git e le modifiche locali. Preserva il lavoro esistente. Per gli interventi sul sito online verifica anche la versione pubblicata.
2. Leggi le attività aperte e consulta le sezioni pertinenti della [guida tecnica](utility/guida-tecnica.md). Per One Piece vedi anche [fonti e strumenti](utility/optcg/README.md).
3. Prima di usare gli strumenti verifica Node 22.12 o successivo e le dipendenze. Se mancano o sono disallineate, esegui tu `npm ci` dalla radice. Per gli strumenti One Piece che usano Sharp esegui anche `npm ci --prefix utility/optcg`.
4. Verifica le modifiche con i test pertinenti e usa `npm test` prima della pubblicazione. Quando viene richiesto di risolvere un deploy fallito, dopo i test pubblica la correzione su main e verifica il workflow fino alla conclusione. Per le altre attività lavora in locale salvo indicazioni diverse.
5. **Aggiorna sempre il README durante la sessione e prima di interromperti.** Rimuovi i lavori conclusi e aggiorna le istruzioni cambiate. Per ogni attività sospesa lascia il punto raggiunto, i file utili, il prossimo passo e gli eventuali dubbi da chiarire. Evita cronologie, registri dei deploy ed esportazioni di osservazioni.

## Regole per le carte

Se una carta viene eliminata, rimuoverla anche dai preferiti interessati senza creare alias. Riepilogare al proprietario carte, liste e utenti coinvolti, indicando se non è stato possibile verificare Firebase.

- Prima di aggiornare le carte, consulta le regole su [dati, immagini e prodotti](utility/guida-tecnica.md#dati-immagini-e-prodotti) e, per le promozionali, sulle [date delle promo](utility/guida-tecnica.md#date-promo).

Misurare le traduzioni con `node utility/translation-coverage.cjs`. Verificare che la lingua del sito controlli il testo di gioco e quella del popup solo stampa, varianti e mercati. Il report esclude le schede prive della sola quotazione.

## Lavori aperti

- Dopo il prossimo deploy verificare le correzioni delle osservazioni ancora aperte direttamente sul sito prima della pulizia Firestore. Cercare immagini definitive con SAMPLE del set inglese 1° anniversario di Ono Tako. La checklist Bandai contiene ancora segnaposto NOW DESIGNING.

- Completare le traduzioni Allenatore mancanti. Rigenerare con utility/trainer-data.mjs dai dati TCGdex e utility/artwork-versions.mjs dopo modifiche alle stampe One Piece.

- **Pagina Info** — Descrivere il sito e aggiungere un video che mostri come installarlo come web app sul telefono.

- **Pokémon** — Proseguire con i set successivi a EX Power Keepers. Le 3.132 associazioni TCGplayer sono in utility/pokemon-usd-bindings.json. Controllare il primo refresh giornaliero dopo il push. Completare le descrizioni di attacchi e abilità (5.406 italiane e 1.969 francesi mancanti) e 3.433 nomi italiani. Tutti i nomi francesi e le 3.612 regole in entrambe le lingue sono presenti. Verificare le schede ufficiali italiane in `utility/pokemon-official-it.json` per URL, nome ed effetto. Conservare le integrazioni editoriali in `utility/pokemon-move-names.json` e `utility/pokemon-effect-phrases.json` usate da `utility/pokemon-italian.py` quando manca una corrispondenza. Vedi la guida tecnica per la rigenerazione.

- **Varianti Pokémon** — Il pannello di gioco copre 31.062 su 32.184 stampe Pokémon. Restano 1.122 schede. Conservare le corrispondenze verificate con Limitless e TCGdex in utility/pokemon-supplement.json, letto da utility/pokemon-effects.py. Estendere le firme degli effetti ai prodotti senza dati completi. Vedi la guida tecnica. Non dedurre equivalenze dal solo nome.

- **Da fare · Pre-release One Piece** — Verificare le stampe reali con timbro anniversario, scritta dorata Pre-Release o altri segni distintivi e sostituire le immagini condivise con le versioni senza timbro.

- **One Piece** — Per i sottotipi usare il campo feature di Bandai e conservare i nomi inglesi per il confronto con gli effetti. Sono presenti in francese tutti i 2.722 effetti e i 546 inneschi. Conservare le integrazioni editoriali in `utility/optcg/french-effects.json` e `utility/optcg/french-clauses.mjs`. Dopo la rigenerazione verificare anche con `node --test utility/gameplay-filters.test.mjs`. Per i Leader evento con codice P leggere anche ATLAS_GAME.byCard, perché la Vita cambia tra stampe. Le bozze italiane sono sospese in `utility/optcg/italian-draft.json`. Il generatore le esclude dal sito salvo opzione esplicita. Eseguire `node --test utility/optcg/italian.test.mjs` dopo la rigenerazione. TCGplayer copre 7.354 registrazioni su 8.726 con inglese disponibile. Per le 1.372 rimanenti verificare in particolare le finiture PRB e le promo senza un ID univoco con utility/optcg/tcg-compare.cjs. Dopo il push su main verificare la prima esecuzione del refresh congiunto CardMarket, TCGplayer e cambio BCE su GitHub Actions.
Leggi prima i commenti salvati in [Carte da verificare](utility/cardmarket-da-verificare.html), nel blocco JSON `review-notes`. Usa il filtro “Con commenti” per le singole carte. Il pulsante “Salva HTML” permette di sostituire il file nella cartella `utility`. Le bozze nel browser sono visibili solo sullo stesso PC.

- **Scansioni One Piece** — Cercare originali puliti per le 199 ricostruzioni ancora senza riferimento. Il conteggio aggiornato viene da `utility/optcg/processed.json` (campo `reference` nullo). Rigenerare `temp/onepiece-aggiornamento.html` con `node utility/optcg/report-final.mjs`. Vedere [strumenti e fonti](utility/optcg/README.md). Verificare visivamente lingua, bordi, timbri e finitura prima di sostituire i file. Conservare SAMPLE in assenza di una scansione autentica pulita.

- **Prezzi** — Proseguire dai casi aperti in [report Cardmarket](utility/cardmarket-da-verificare.html). Per ST37, ST38, EB06 e Best Selection 2 e 7 usare `node utility/optcg/check-previews.mjs temp/cm-current.json` con il nuovo catalogo prodotti One Piece. Controllare i candidati prima di aggiungere `--apply` e rigenerare il report con `npm run cardmarket:da-verificare`. Distinguere le associazioni mancanti dai prodotti già collegati senza quotazione.

## Dove conservare i file

- `public/` contiene il sito e i dati pubblici. Usa `utility/catalog.mjs` per rigenerare il catalogo.
- `utility/` contiene test, strumenti, tabelle, documentazione e report da ritrovare sull’altro PC. Mantieni qui anche i materiali necessari per riprendere lavori incompleti.
- `temp/` contiene solo file sacrificabili. Può essere svuotata fra le sessioni. Ricreala se manca.
- I manifesti npm e i lockfile vanno in Git. Ogni PC installa localmente le proprie dipendenze. Conserva credenziali e token fuori dalla repository. Limita le regole di `.gitignore` ai percorsi locali esistenti.
- Lascia nella radice i file di configurazione di Git, npm e Firebase. I workflow restano in `.github/workflows/`. Non creare `.agents`.

## Operazioni ricorrenti

- Per integrare lo storico dei prezzi usa gli [archivi giornalieri TCGCSV](https://tcgcsv.com/faq) in formato PPMd. Estrai con 7-Zip in `temp/archive/AAAA-MM-GG/{3,68}/gruppo/prices` e lancia `node utility/tcgplayer-history.mjs`. Usa le associazioni e le finiture del catalogo corrente. Non interpolare. Il grafico usa gli ultimi 31 giorni.
- Le rarità internazionali Pokémon seguono [Bulbapedia](https://bulbapedia.bulbagarden.net/wiki/Rarity_%28TCG%29). Conservare le categorie storiche e regionali distinte. Per One Piece mantenere inglesi tipi e attributi anche con interfaccia italiana.

Per verificare la navigazione mobile, toccare ciascuna voce della barra inferiore durante lo scorrimento inerziale del catalogo. Il primo tocco deve eseguire una sola azione. Controllare anche «Torna su» nella lista degli illustratori e la centratura dei testi di ricerca su telefono.

- Mostrare il modulo delle osservazioni anche in anteprima locale, con lo stesso aspetto del sito online. In locale il pulsante Invia non salva e non trasmette dati. Online le osservazioni vengono inviate a Firestore. Il report CardMarket conserva le proprie annotazioni indipendenti.

- `npm run dev` avvia il sito locale. `npm run cardmarket:da-verificare` rigenera il report in utility.
- `node utility/pokemon-numbers.mjs --download` controlla i numeri inglesi con [Pokémon TCG Data](https://github.com/PokemonTCG/pokemon-tcg-data) e i riscontri visivi in `utility/pokemon-numbers-checked.json`. Esamina `temp/pokemon-numbers.json` prima di usare `--apply`. Il numero regionale è salvato nella versione dell’immagine.
- `npm run note:leggi` rilegge Firestore. Mostra al proprietario le note prive della parola iniziale esatta **ADMIN** e attendi conferma. Dopo aver corretto e verificato online una nota, elimina soltanto il documento risolto se invariato dalla lettura e ricontrolla le note rimaste. Non conservarne lo storico.
