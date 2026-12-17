# Mappatempo – atlante storico 3D

Globo 3D nel browser con i confini politici dal 123000 a.C. a oggi, cursore temporale,
animazione su un intervallo e popup con la fonte di ogni territorio.

## Avviarlo sul proprio PC
Il file `app/index.html` non si apre con un doppio clic (il browser blocca la lettura dei dati locali):
serve un piccolo server locale, già incluso.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools/server.ps1
```

Poi aprire http://localhost:8765/ nel browser.

## Struttura
- `app/index.html` – l'applicazione (MapLibre GL JS 5, proiezione a globo)
- `app/data/cshapes.json` – CShapes 2.0 semplificato (1886–2019)
- `app/data/naturalearth.json` – Natural Earth 1:50M semplificato (dal 2020)
- `app/data/cshapes_europe.json` – CShapes-Europe semplificato (Europa 1816–1885, anno per anno)
- `app/data/gw_indipendenza.json` – periodi di indipendenza di ogni Stato (codice Gleditsch & Ward), convertiti da `raw/gw/iisystem.dat`
- `app/data/hb_eu_<anno>.json` – le istantanee historical-basemaps 1815–1880 con l'area europea ritagliata
- historical-basemaps (le altre istantanee, fino al 1880) è caricato online, da jsDelivr o in alternativa da GitHub
- `tools/build.html` – rigenera i file in `app/data` dai dati originali in `raw/` (aprirlo con il server attivo; `build.html?step=europe` per la parte europea)
- `tools/server.ps1` – server locale

## Fonti e licenze
- historical-basemaps – GPL-3.0 – https://github.com/aourednik/historical-basemaps
- CShapes 2.0 e CShapes-Europe (ETH Zurigo) – CC BY-NC-SA 4.0, solo uso non commerciale – https://icr.ethz.ch/data/cshapes/
- Natural Earth – pubblico dominio – https://www.naturalearthdata.com/
- OpenHistoricalMap – CC0 – https://www.openhistoricalmap.org/
- Wikidata (città e battaglie) – CC0 – https://www.wikidata.org/
- Sfondo NASA Blue Marble tramite GIBS
- Lista degli Stati indipendenti di Gleditsch & Ward (Gleditsch e Ward, *International Interactions* 25, 1999) – http://ksgleditsch.com/statelist.html – file `iisystem.dat`, scaricato il 10/12/2026 (la lista arriva al 2017)

## Limiti noti
- Prima del 1886 la mappa procede a istantanee: tra un'istantanea e la successiva resta ferma (in Europa dal 1816 i confini cambiano invece anno per anno).
- Europa 1816–1885: ai margini del ritaglio sono possibili piccoli vuoti o sovrapposizioni; i frammenti costieri sotto i 3000 km² sono rimossi.
- CShapes-Europe usa il nome dello Stato successore: "Germany" prima del 1871 è mostrato come "Prussia", "Austria-Hungary" prima del 1867 come "Impero austriaco" (il nome originale resta nel popup). Gli altri nomi sono in inglese come nel dataset.
- CShapes usa nomi convenzionali (ad esempio "Russia (Soviet Union)" anche per il 1914): i più comuni sono corretti in base alla data.
- CShapes 2.0 include colonie e territori dipendenti, spesso con il nome dello Stato nato dopo ("Senegal" nel 1918). Una versione è
  segnata come non indipendente (nome in minuscolo, riga "Status" nel popup) se né la sua data di inizio né quella di fine cadono in un periodo
  di indipendenza della lista Gleditsch & Ward. La lista finisce nel 2017: chi è indipendente nel 2017 è considerato tale fino al 2019.
  Lo status è quello della lista (ad esempio l'Etiopia resta indipendente durante l'occupazione italiana 1936–1941).
  Nomi troncati nei dati originali (es. "Hesse-Darmstadt (Ducal") sono completati con la parentesi di chiusura.
- Le geometrie di CShapes sono semplificate: a zoom molto alto i confini sono poco dettagliati.
- Le coste dello sfondo sono quelle attuali.

## Fase 2 – OpenHistoricalMap
Sovrapposizione dai tile vettoriali di OpenHistoricalMap (CC0), filtrati per data nel browser:
- Stati (livelli 1–2), Regioni (3–4, da zoom 3), Province (5–6, da zoom 6), attivabili dal pannello "Livelli"
- clic su un nome OHM: validità, tipo, link alla scheda dell'oggetto su openhistoricalmap.org (dove sono le fonti)
- OHM non fornisce le aree nei tile, solo linee e punti-nome: per questo i territori OHM non sono colorati
- La qualità dipende dai contributori (esempio: la Repubblica Ambrosiana è datata 1449–1500, mentre storicamente durò dal 1447 al 1450)

## Interfaccia
- Anno: cursore, clic sull'anno grande per scriverlo (anche "300 a.C."), ⏮ ⏭ per saltare al cambiamento di confini precedente/successivo nell'area inquadrata
- Evoluzione: da/a (⌖ prende l'anno mostrato), durata, pausa/ripresa, avanzamento sulla barra
- Ricerca per nome (dati locali, poi su richiesta OpenHistoricalMap)
- Link condivisibile: l'indirizzo contiene vista, anno, intervallo e livelli (`#vista=…&anno=…&da=…&a=…&l=b46`)
- Pannelli richiudibili, guida (`?`), scorciatoie da tastiera, rispetto di "riduci animazioni" del sistema

## Formato compatto dei confini (`*.mtc.json`)
Il sito carica `cshapes`, `cshapes_europe`, `naturalearth` e `hb_eu_*` in formato compatto senza perdita
(anelli ripetuti salvati una volta, coordinate intere come differenze), generato da `tools/build.html?step=compact`
(e automaticamente dagli altri passi di build). Il build verifica che la decodifica riproduca esattamente il GeoJSON
originale, che resta in `app/data/*.json` come riferimento leggibile. Dopo aver rigenerato un GeoJSON, rilanciare `step=compact`.
Versioni fisse: MapLibre 5.24.1; historical-basemaps al commit `2bc211ee968eef5706857a171e68c199ae47c80f` (1 dic 2026).
All'avvio si caricano prima i confini 1816–2019 (e quelli attuali se l'anno è dal 2020), poi confini attuali, città e battaglie.

## Indice dei nomi delle istantanee antiche (`hb_names.json`)
Per trovare con la ricerca gli Stati di historical-basemaps senza scaricare tutte le istantanee, `tools/build.html?step=hbnames`
crea `app/data/hb_names.json` (circa 50 KB compresso): per ogni nome, i periodi in cui compare e il riquadro dell'area
(arrotondato a 0,1°). I periodi seguono ciò che la mappa mostra: dal 1816 le istantanee 1815 e 1871–1880 sono usate con
l'Europa ritagliata (`hb_eu_*`), quindi gli Stati solo europei finiscono nel 1816. Il sito lo scarica al primo uso della ricerca.
Va rigenerato se cambiano `HB_YEARS`, il commit di historical-basemaps o i file `hb_eu_*`; se le istantanee non
coincidono con `HB_YEARS` l'app lo ignora e cerca solo nelle istantanee già caricate.

## Fase 3 – Città e battaglie da Wikidata
File statici `app/data/wd_cities.json` e `app/data/wd_battles.json`, generati con `tools/build.html?step=wikidata`
(interroga query.wikidata.org: rilanciarlo per aggiornare i dati).
- Città: istanze di città, grande città, capitale, città antica, polis ecc. con almeno 25 voci Wikipedia.
  Inizio = la più antica tra fondazione (P571, con preferenza per il rango "preferito") e prima attestazione (P1249); fine = scioglimento (P576).
  Senza data documentata la città è mostrata solo dal 2020 (scelta prudente: non si inventano fondazioni).
- Capitali (P36 con P580/P582): si aggiungono le capitali di Stati (P31 sottoclasse di Stato, Stato storico, paese…;
  escluse le sole suddivisioni federali come cantoni e Länder). I periodi da capitale di qualsiasi entità (anche regioni)
  servono come data minima di esistenza (`sk: 'c'`, entità in `sb`). Senza P580 si usa la fondazione dell'entità solo se
  l'entità è terminata e ha avuto una sola capitale; per gli Stati esistenti la città è capitale "oggi" (2020–).
  Nel file: `cp` = [inizio, fine esclusiva, nome Stato, voci Wikipedia dello Stato]. Nella mappa la capitale dell'anno
  mostrato ha il bordo spesso; se lo Stato ha ≥ 40 voci Wikipedia anche punto grande sempre visibile (stato `cap` della feature).
- Battaglie: battaglia, assedio, battaglia navale con coordinate e data (P585 o P580); conflitto da P361.
  Visibili per una finestra di anni dopo la data (5 / 15 / 30 / 60 anni secondo l'epoca), sbiadendo; la precisione della data (giorno … millennio) è rispettata.
- Livelli "Città" e "Battaglie" nel pannello; compaiono nella ricerca per nome; nel link condivisibile sono `c` e `x` dentro `l=`.
- Limiti: nomi attuali (non storici), qualità e completezza variabili, alcune città divise in più schede per epoca (Bisanzio / Costantinopoli / Istanbul).

## Esportazione (immagine e video)
`app/js/esporta.js`, pulsante ⤓ accanto a "Copia link".
- PNG della vista (risoluzione dello schermo o doppia), con riquadro anno/epoca e riga delle fonti attive (prese dai crediti della mappa) e indirizzo del sito.
- Video dell'evoluzione impostata (da/a/durata), registrato nel browser con MediaRecorder: MP4 dove supportato (Chrome, Edge recenti), altrimenti WebM; massimo 1920 pixel di larghezza.
  Mentre registra, il pulsante diventa rosso: cliccandolo si ferma e si salva quanto registrato. La scheda deve restare visibile durante la registrazione.
- I pannelli dell'interfaccia non compaiono nelle immagini; le fonti sì (obbligatorio per le licenze CC BY-NC-SA e GPL).

## Percorsi guidati e mappa incorporata
`app/js/percorsi.js`, pulsante a bandierina nel pannello in alto.
- Un percorso = titolo + tappe; ogni tappa salva anno, vista (centro, zoom, rotazione, inclinazione), livelli accesi,
  eventuale anno del confronto, titolo e testo. La bozza resta nel browser (localStorage `atlante.percorsoBozza`).
- Il link contiene tutto il percorso, compresso (deflate) e codificato in base64: `#percorso=…` (più `&tappa=n`).
  Nessun server: chi apre il link vede il percorso senza registrarsi. Oltre 8000 caratteri compare un avviso.
- Tra due tappe vicine nel tempo (dal 1816, massimo 150 anni) gli anni scorrono, così si vedono le transizioni dei confini.
- Presentazione: scheda in alto a destra, pulsanti Indietro/Avanti, tasti Pagina giù / Pagina su (anche i telecomandi per presentazioni).
- `&embed=1` nel link: modalità da incorporare (iframe) in blog, Moodle, Google Sites: niente pannelli laterali,
  restano anno, barra del tempo, scheda del percorso e il link "apri a schermo intero". Il codice iframe si copia dall'editor
  (sia per il percorso sia per la sola vista attuale).

## Confronto tra due date
`app/js/confronta.js`, pulsante "⇆ Confronta" nella barra dell'evoluzione.
- Una seconda mappa (solo sfondo e confini principali dell'altra data) sta sopra la principale, ritagliata a destra della linea; segue sempre la vista della principale.
- Elenco dei cambiamenti (solo 1816–2019, CShapes-Europe / CShapes 2.0; prima del 1886 solo l'Europa): per l'area inquadrata,
  territori passati da uno Stato all'altro e Stati ingranditi/ridotti/comparsi/scomparsi, in km² calcolati sulla sfera.
  Verificato su Stati attuali: errore sotto l'1-2% (contorni semplificati). Differenze sotto 300 km² escluse.
  I cambi di nome (es. Impero russo → Unione Sovietica) compaiono come passaggi di territorio.
- CSV con separatore ";" (si apre direttamente in Excel italiano), con anni, area, fonte e nota.
- A destra della linea i clic non aprono schede; città, battaglie e livelli OHM sono solo a sinistra.

## Transizioni animate dei confini
`app/js/transizioni.js`, con la libreria polygon-clipping (MIT, da CDN). Vale per CShapes-Europe (1816–1885) e CShapes 2.0 (1886–2019).
- A ogni cambio di confine, solo nell'area inquadrata: si calcolano le parti passate da uno Stato all'altro,
  divise in fasce concentriche attorno al centro dello Stato che le acquista; le fasce cambiano colore in circa 1 secondo.
- È un effetto visivo, non una ricostruzione di come avvenne il passaggio (scritto anche nella guida).
- Salta l'effetto (cambio istantaneo) se i territori cambiati nella vista sono più di 24, se il calcolo supera 160 ms
  (80 ms durante l'evoluzione automatica), se i cambiamenti sono troppo ravvicinati o se il sistema chiede animazioni ridotte.

## Quiz
`app/js/quiz.js`, pulsante a bersaglio in alto. Le domande usano solo CShapes-Europe (1816–1885) e CShapes 2.0 (1886–2019).
- **Che anno è?** – la mappa mostra un'area (Europa dal 1816; Europa orientale e Medio Oriente, Africa, Asia dal 1886) a una data nascosta;
  si sceglie l'anno con un cursore. Punti: 100 fino a 1 anno di errore, poi in calo fino a 0 a 31 anni. Dopo la risposta un indizio:
  lo Stato visibile con la vita più breve.
- **Indovina lo Stato** – uno Stato evidenziato in giallo, nomi nascosti, 4 alternative scelte tra gli Stati più vicini. Solo Stati indipendenti
  di almeno 40.000 km² a quella data (le colonie sono escluse perché CShapes usa spesso il nome dello Stato successore).
- **Sfida del giorno** – 5 domande alternate, generate dalla data (stesso seme per tutti nello stesso giorno, secondo l'ora locale).
  Il risultato e la serie di giorni restano nel browser; «Condividi» copia punteggio e quadratini colorati con il link `#quiz=giorno`.
- Durante il quiz l'anno non va nell'indirizzo, le scorciatoie da tastiera e i nomi al passaggio del mouse sono spenti,
  e restano solo i confini principali. All'uscita tornano anno, vista e livelli di prima.
- Link diretti: `#quiz=giorno`, `#quiz=anno`, `#quiz=stato`.

## Online
**https://mappatempo.riccardoplaisant.workers.dev/**

La cartella del progetto (`D:\Mappatempo`) è collegata al repository GitHub `thereekz/Mappatempo`,
e Cloudflare (Workers & Pages, progetto `mappatempo`, piano gratuito) ripubblica il sito a ogni aggiornamento del repository.
Per aggiornare il sito:
1. modificare i file nella cartella;
2. in GitHub Desktop scrivere un breve riassunto e premere **Commit to main**, poi **Push origin**;
3. dopo qualche minuto il sito è aggiornato (stato e registri in Cloudflare → Workers & Pages → mappatempo → Deployments).

La configurazione è in `wrangler.jsonc`: a ogni pubblicazione Cloudflare copia in `public/` solo `index.html`, `app/` e `LICENZE.md`, e pubblica quella cartella.
Restano quindi fuori dal sito `tools/`, `LEGGIMI.md` e i file di configurazione.
Non vanno nemmeno su GitHub (`.gitignore`): `raw/` (dati originali, CShapes 2.0 supera i 25 MB; si riscaricano dalle fonti), `.claude/`, `public/`.

Il vecchio indirizzo https://mappatempo.netlify.app/ era su Netlify: non si aggiorna più da dicembre 2026 (crediti gratuiti esauriti).
Licenze dei dati: vedi `LICENZE.md`.
