# Ripresa One Piece
Dalla radice del progetto con Node 22.12+ esegui npm ci e poi npm ci --prefix scripts/optcg.
Porta su Git anche le modifiche a public, ai dati e alle immagini. Non servono temp o node_modules.
series.jsonl contiene le 150 serie con URL originali. linked.json associa serie, ID OP.TCG e ID locale per 8099 riferimenti.
Esegui node scripts/optcg/report-final.mjs per rigenerare temp/onepiece-aggiornamento.html e node scripts/optcg/verifynew.mjs per controllare i collegamenti.
## Da completare
Le 792 nuove schede sono state importate senza pulizia. Esamina logo OP.TCG e SAMPLE separatamente. node scripts/optcg/audit-images.mjs genera temp/optcg-audit.json con punteggi relativi da verificare visivamente.
Le scansioni sono in public/cards/onepiece/OPTCG. Per recuperare un originale usa il campo image della voce in series.jsonl. grab.mjs scarica in massa solo alcuni candidati, sim.mjs confronta temp/scans con il catalogo.
node scripts/optcg/optcg-scan.mjs originale.jpg riferimento-pulito.webp temp/proposta.webp richiede la stessa stampa allineata e interviene solo sul logo superiore. SAMPLE centrale resta da gestire. Preferire scansioni pulite, controllare manualmente prima di sostituire i file.
Per nuove serie scarica https://optcg.app/series/ in temp/series.html e avvia node scripts/optcg/op-fetch.mjs con temp/optcg vuota. Confronta i JSON ottenuti e aggiorna manualmente series.jsonl e linked.json. Non rilanciare le vecchie migrazioni da snapshot.
Mantieni EB04 separato, pre-errata distinte da pre-release e Yamato ST28. Ricontrolla i prezzi delle anteprime quando disponibili. Esegui npm test prima della pubblicazione. Le note Firebase risolte sono da eliminare dopo verifica online.
## Ripartenza senza temp
op-fetch.mjs usa series.html qui salvato se manca quello aggiornato in temp. Le copie di meta e spec sono in formato JSONL, una coppia [nome file, dati] per riga. getmeta.mjs e fetchspec.mjs permettono di recuperare i metadati online. Gli originali JPG sono una cache scaricabile dagli URL di series.jsonl, non sono inclusi. Le vecchie copie di sicurezza precedenti alla migrazione non servono alla ripresa.
