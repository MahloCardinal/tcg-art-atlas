# Ripresa One Piece
La coda di lavoro è nel [README principale](../../README.md). Qui sono raccolte le istruzioni tecniche.

Per riprendere la ricerca dalla radice, esegui `node utility/optcg/get-op.mjs 569037 569038` sostituendo i numeri con i gruppi da scaricare in `op-index.json`. Il comando prepara una copia temporanea dell’indice e scarica le scansioni in `temp/op-src`. Esegui poi `node utility/optcg/compare-op.mjs` per confrontarle con le ricostruzioni ancora aperte. I risultati in `temp/op-found.json` sono candidati da verificare.

`find-more.mjs` è un modello per ampliare l’indice con pagine Bandai e JSON TCGplayer da procurare prima in temp. `restore-op.mjs`, `op-wiki.mjs` e `wiki-crop.mjs` contengono selezioni specifiche del lotto precedente da adattare prima del riuso. `market-lang-audit.mjs` confronta le stampe per lingua. Non trasferire credenziali, esportazioni delle osservazioni o comandi di cancellazione da un PC all’altro.

Dalla radice del progetto con Node 22.12+ esegui npm ci e poi npm ci --prefix utility/optcg.
Porta su Git anche le modifiche a public, ai dati e alle immagini. Non servono temp o node_modules.
series.jsonl contiene le 150 serie con URL originali. linked.json associa serie, ID OP.TCG e ID locale per 8099 riferimenti.
Esegui node utility/optcg/report-final.mjs per rigenerare temp/onepiece-aggiornamento.html e node utility/optcg/verifynew.mjs per controllare i collegamenti.
## Controllo immagini
Il lotto di 792 schede è già elaborato. processed.json conserva hash iniziali e finali, riferimento utilizzato per la zona superiore e scarto medio sui canali RGB dopo la codifica WebP. Il confronto riguarda solo il ritaglio, non certifica l'intera stampa. Le immagini con reference nullo sono ricostruite e sono elencate nel report per la sostituzione con scansioni originali migliori.
Il campo method distingue una sostituzione integrale (full) da un ritaglio superiore allineato (patch). In questi casi reference è l’URL del file sorgente e previousResult conserva l’hash precedente. Le immagini ufficiali possono ancora contenere SAMPLE. Per una nuova sostituzione controlla codice, lingua, timbri e bordo, aggiorna result con SHA-256 e imageRevision nella scheda con i primi dieci caratteri dell’hash. Rigenera il catalogo con saveCatalog.
Esegui node utility/optcg/audit-images.mjs per generare temp/optcg-audit.json. Il controllo usa logo-edges.json come riferimento fisso. I punteggi di logo e SAMPLE indicano somiglianze da controllare visivamente. SAMPLE va trattato separatamente.
Per riprodurre il lotto solo su una copia con le scansioni originali e senza processed.json, usa una cartella temp/op-clean vuota. Esegui audit-images.mjs, poi clean-batch.mjs e audit-images.mjs --preview dalla cartella radice con il prefisso node utility/optcg/. Controlla i ritagli check-*.png e il report in temp/op-clean. apply-batch.mjs verifica gli hash e la geometria, scrive solo con --apply. Per un nuovo lotto adatta prima la selezione delle immagini e tieni separati i manifest.
## Da completare
Le scansioni sono in public/cards/onepiece/OPTCG. Per recuperare un originale usa il campo image della voce in series.jsonl. grab.mjs scarica in massa solo alcuni candidati, sim.mjs confronta temp/scans con il catalogo.
node utility/optcg/optcg-scan.mjs originale.jpg riferimento-pulito.webp temp/proposta.webp richiede la stessa stampa allineata e interviene solo sul logo superiore. SAMPLE centrale resta da gestire. Preferire scansioni pulite, controllare manualmente prima di sostituire i file.
Per nuove serie scarica https://optcg.app/series/ in temp/series.html e avvia node utility/optcg/op-fetch.mjs con temp/optcg vuota. Confronta i JSON ottenuti e aggiorna manualmente series.jsonl e linked.json. Non rilanciare le vecchie migrazioni da snapshot.
Mantieni EB04 separato, pre-errata distinte da pre-release e Yamato ST28. Ricontrolla i prezzi delle anteprime quando disponibili. Esegui npm test prima della pubblicazione. Le note Firebase risolte sono da eliminare appena corrette, anche in locale.
## Ripartenza senza temp
op-fetch.mjs usa series.html qui salvato se manca quello aggiornato in temp. Le copie di meta e spec sono in formato JSONL, una coppia [nome file, dati] per riga. getmeta.mjs e fetchspec.mjs permettono di recuperare i metadati online. Gli originali JPG sono una cache scaricabile dagli URL di series.jsonl, non sono inclusi. Le vecchie copie di sicurezza precedenti alla migrazione non servono alla ripresa.
