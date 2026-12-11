# CronacheApp 2.0 — rapporto del 5 dicembre 2026

Branch `feature/cronacheapp-2.0`, punto di ripristino: tag Git locale `pre-2.0`. **Niente è stato pubblicato** e, alla data del rapporto, le modifiche non sono ancora in un commit.

Questa è una prima fase: fondamenta, salvataggio, dashboard, esportazione, prestazioni di caricamento. Gran parte delle richieste più ampie (editor a livelli, caroselli, Brand Kit, libreria risorse, PWA offline) **non è stata realizzata**: l'elenco è nella sezione 8.

Nel testo, «verificato» significa provato con test o nel browser; «da analisi» significa dedotto dal codice senza riprodurre il difetto; «proposto» significa non realizzato.

## In breve

| Voce | Prima | Dopo |
| --- | --- | --- |
| Test client | 88 (11 file) | 111 (15 file), tutti superati |
| Test server | 36 | 40, tutti superati |
| Esportazione dei 10 template | riferimento | identica a vista: differenza massima 4 livelli su 255 |
| Bozze e progetti | assenti | salvataggio automatico locale |
| Costi nuovi | — | nessuno |

## 1. Analisi iniziale

- Frontend React 19 con Create React App, React Router, Konva (FullTime, News, Classifica) e poster HTML esportati con html-to-image (gli altri).
- Backend Express su Render con scraping Flashscore (HTTP, fallback Puppeteer). Frontend su Firebase Hosting. Nessun database né autenticazione in uso.
- Il push su `main` pubblica il frontend tramite GitHub Actions.
- Esisteva già un [audit del 5 novembre 2026](ANALISI_TECNICA_2026-11-05.md), usato come punto di partenza.

## 2. Problemi individuati

- Nessuna persistenza: cambiando pagina o ricaricando si perdeva il lavoro.
- Tailwind caricato come compilatore nel browser da CDN, più uno script html2canvas mai usato.
- Pipeline di esportazione duplicata in 8 editor.
- Chiave di cache di html-to-image senza query string: stemmi diversi serviti dal proxy potevano confondersi (da analisi).
- Alcuni aggiornamenti di stato modificavano gli oggetti sul posto (LineUp, spostamento elementi su canvas).
- `/api/scrape` controllava il dominio iniziale ma non i reindirizzamenti.
- Nessun limite di richieste sugli endpoint che consumano quote AI o scaricano pagine.
- Il componente `Spotlight` esiste ma non è collegato a nessuna pagina.

## 3. Modifiche effettuate

- **Esportazione unificata** (`exportPoster.js`): attesa di font e immagini, limite di 30 secondi, protezione dal doppio clic, font incorporati una sola volta, due passate di riscaldamento a risoluzione ridotta.
- **Persistenza** (`projectStore.js`, `snapshot.js`, `useProject.js`): IndexedDB, immagini conservate come file originali, dati importati accettati solo se compatibili con il template. Collegata a 11 editor.
- **Tailwind compilato** in fase di build al posto del CDN.
- **Caricamento su richiesta** delle pagine, con anticipo al passaggio del mouse sui link.
- **Server**: reindirizzamenti controllati su `/api/scrape`; limite di richieste ogni 10 minuti (`generate-bio` 20, `find-team-info` 30, `scrape` 60, `instagram-image` 60).
- **Sicurezza dei dati ripristinati**: l'HTML delle notizie proveniente da bozza, file o link viene ripulito.

### Cambiamenti di comportamento da conoscere

1. La pagina iniziale ora è la dashboard. **FullTime è su `/fulltime`**: eventuali preferiti vanno aggiornati.
2. Riaprendo un editor si ritrova l'ultima bozza, non il template vuoto. Per ripartire: **Progetto → Ricomincia dal template iniziale**.

## 4. Miglioramenti grafici

I template delle grafiche non sono stati ridisegnati. È cambiata l'interfaccia attorno: variabili grafiche condivise (`ui.css`), dashboard, voce attiva nella navbar, menu Progetto, notifiche, ricerca rapida, segnaposto di caricamento, adattamento della navbar agli schermi piccoli.

Il design system copre per ora solo i componenti nuovi: i pannelli dei singoli editor conservano i loro stili.

## 5. Nuove funzionalità

| Funzione | Verifica |
| --- | --- |
| Dashboard con strumenti per categoria, preferiti, bozze e progetti | browser |
| Bozza automatica e ripristino, immagini comprese | browser (News, Player Stats) e test |
| Annulla e ripeti | browser e test |
| Progetti salvati: apri, duplica, elimina con doppia conferma | browser; il preferito del progetto non è stato provato a mano |
| Esporta e importa JSON, rifiuto dei file estranei | browser e test |
| Link diretto `#data=` ([formato](FORMATO_PROGETTI.md)) | browser e test |
| Formato JPG, PNG, WebP e larghezza 1080 o 2160 | browser (Player Stats) |
| Controlli prima dell'esportazione (immagini mancanti o poco definite, testo tagliato, font), non bloccanti | solo copertura indiretta: **nessun test dedicato** |
| Ricerca rapida `Ctrl+K` | browser e test |
| Risultati e calendario in dashboard | risultati provati con dati reali; «Prossime partite» non provata a mano |
| Creazione multipla di tabellini (massimo 10, senza sovrascrivere) | browser con dati reali (2 partite: punteggi, stemmi e marcatori compilati) e test |

## 6. Errori corretti

Preesistenti:

- Cache di esportazione senza query string (da analisi).
- Modifiche dirette agli oggetti di stato.
- Rilascio anticipato degli URL delle immagini, incompatibile con annulla.
- Reindirizzamenti non controllati su `/api/scrape`.

Introdotti durante questo lavoro e corretti prima della consegna:

- La barra progetto era coperta dalle barre comandi di FullTime e News: spostata nella navbar.
- Le nuove icone della navbar facevano scaricare circa 147 kB di font in più su tre pagine: sostituite con SVG.
- «Ultimi risultati» includeva partite non giocate, che sarebbero diventate tabellini 0-0 inventati: ora sono escluse.
- Con il database locale bloccato da un'altra scheda il salvataggio restava in attesa senza avviso: aggiunti limite di tempo e rilascio della connessione.
- Un link `#data=` aperto con l'editor già a schermo veniva ignorato.
- Errore di lint che avrebbe fatto fallire la build in CI, e 6 test di Squad non superati.

## 7. Prestazioni

### Caricamento a freddo

Condizioni: build di produzione servita in locale con gzip, Microsoft Edge 158 senza interfaccia, schermo 390×844, CPU rallentata 4 volte, rete 10 Mbit/s con 40 ms di latenza, mediana di 5 caricamenti. Non è Lighthouse e non sono dati di utenti reali. I tempi variano tra una sessione e l'altra (il primo contenuto della versione precedente è risultato tra 1,0 e 1,5 s).

| Pagina | LCP (ms) | Primo contenuto (ms) | CLS | Blocco del thread (ms) | JavaScript (kB) | Totale (kB) |
| --- | --- | --- | --- | --- | --- | --- |
| `/` (prima FullTime, ora dashboard) | 2204 → 1064 | 1460 → 596 | 0,055 → 0 | 1246 → 132 | 374 → 88 | 2075 → 358 |
| `/fulltime` | 2156 → 1928 | 1508 → 616 | 0,055 → 0,028 | 1278 → 631 | 374 → 221 | 2075 → 1928 |
| `/news` | 2160 → 1576 | 1516 → 612 | 0,001 → 0 | 1101 → 443 | 358 → 206 | 1154 → 1007 |
| `/lineup` | 1472 → 1404 | 1468 → 632 | 0,062 → 0,001 | 1094 → 281 | 249 → 97 | 726 → 581 |
| `/classifica` | 2412 → 2028 | 1488 → 580 | 0,002 → 0,002 | 1654 → 1058 | 351 → 198 | 2964 → 2817 |

Il pacchetto principale dell'app è invece cresciuto (77,5 → 82,8 kB compressi, CSS 2,2 → 8,3 kB): il guadagno viene dall'eliminazione degli script CDN.

### Altre misure

- **Esportazione** (Player Stats, browser dell'app visibile, 5 prove): mediana 408 → 258 ms. Gli altri template non sono stati cronometrati.
- **Digitazione** nello stesso browser, senza rallentamento CPU: evento più lungo 24 ms prima, 16–32 ms dopo.
- **Sessione lunga**: 10 giri su tutte le sezioni. Nodi DOM e ascoltatori costanti. La memoria cresce lentamente in entrambe le versioni (13,5 → 15,0 MB prima, 6,2 → 7,8 MB dopo).

### Obiettivi

| Obiettivo | Stato |
| --- | --- |
| LCP < 2,5 s | rispettato nelle 5 pagine misurate, solo in laboratorio |
| CLS < 0,1 | rispettato nelle stesse condizioni |
| INP < 200 ms | **non dimostrato** (vedi sotto) |
| 60 FPS nelle interazioni | non misurato |
| Lighthouse > 95 | non misurato |
| Nessun memory leak | non dimostrato: crescita lenta, presente anche prima, causa non individuata |

**Anomalia aperta.** In Edge senza interfaccia, con CPU rallentata, la nuova versione ha riportato in alcune prove un primo tasto con durata di 1,5–2,7 s su Player Stats. I fotogrammi misurati in parallelo restavano sotto 35 ms, senza attività lunghe, e nel browser dell'app il fenomeno non si è presentato. La causa non è stata individuata: conviene controllare la digitazione su un telefono reale prima di pubblicare.

## 8. Non implementato

| Area | Non realizzato | Motivo |
| --- | --- | --- |
| Editor grafico | pannelli laterali comuni, selezione multipla, gruppi, livelli, guide, snap, righelli, rotazione | richiede di riscrivere gli editor su un modello comune, con rischio alto per i template |
| Testi | adattamento intelligente del titolo, rilevamento sovrapposizioni, preset tipografici | fase successiva |
| Immagini | libreria, recenti, nuovi filtri, nuova rimozione sfondo, elaborazione in Web Worker | fase successiva |
| Squadre e calciatori | libreria centralizzata, alias greci e italiani, colori dei club | servono dati verificati |
| Importazioni | cartellini, statistiche, nuove fonti, anteprima modificabile unificata | non affrontate; le importazioni esistenti non sono state riscritte |
| Sezioni | miglioramenti specifici di Classifica, Lineup, Squad, Key Players, Player Stats, Campionati | solo salvataggio ed esportazione comuni |
| Caroselli | intero sistema, ZIP | dipende dal modello comune |
| Progetti | cartelle, tag, cronologia versioni, sincronizzazione tra dispositivi | la sincronizzazione richiede account e un archivio remoto |
| Brand Kit | intera sezione | fase successiva |
| Interfaccia | modalità chiara | richiede di rivedere gli stili di ogni editor |
| PWA | service worker e uso offline | rischio di servire versioni vecchie senza una strategia di aggiornamento |
| Formati | impaginazioni dedicate 1080×1080 e 1080×1920 | ogni template va ridisegnato |
| Automazioni e AI | traduzioni, generazione di testi, interfaccia MCP | possibili costi; disponibile solo il link `#data=` |
| Accesso | autenticazione | serve una decisione sul fornitore |

## 9. Problemi rimanenti

- L'API è pubblica (CORS aperto, nessuna autenticazione). Il limite di richieste è in memoria, riparte a ogni riavvio e si basa sull'indirizzo ricevuto dal proxy: il comportamento su Render va controllato dopo la pubblicazione.
- `/api/scrape` e `/api/find-team-info` non risultano usati dal client. Sono stati mantenuti; rimuoverli è una decisione da prendere.
- Bozze e progetti vivono in un solo browser. La cancellazione dei dati del sito li elimina.
- Non provati: Safari e iOS, Firefox, un telefono reale, la generazione AI della bio.
- Sui telefoni i pulsanti nuovi della navbar misurano circa 32 px, sotto i 44 consigliati.
- Create React App non è più mantenuto.
- `Spotlight` resta non raggiungibile.
- I file `test_*.json` nella cartella principale erano già presenti e non sono stati toccati.

## 10. Verifiche eseguite

- Test automatici client e server, build di produzione.
- Confronto tra la build di `pre-2.0` e la nuova: esportazione di tutti i 10 template. FullTime, News, Classifica e Player Stats identici al pixel; negli altri sei differiscono al massimo 1.737 pixel, di non oltre 4 livelli su 255. Il confronto usa i contenuti iniziali dei template, non progetti compilati.
- Schermate di confronto in [screenshots-2.0](screenshots-2.0):

| Prima | Dopo |
| --- | --- |
| ![Home prima](screenshots-2.0/home-prima.jpg) | ![Home dopo](screenshots-2.0/home-dopo.jpg) |
| ![Player Stats prima](screenshots-2.0/player-stats-prima.jpg) | ![Player Stats dopo](screenshots-2.0/player-stats-dopo.jpg) |
| ![Classifica prima](screenshots-2.0/classifica-prima.jpg) | ![Classifica dopo](screenshots-2.0/classifica-dopo.jpg) |
| ![FullTime mobile prima](screenshots-2.0/fulltime-mobile-prima.jpg) | ![FullTime mobile dopo](screenshots-2.0/fulltime-mobile-dopo.jpg) |

## 11. File principali

- Nuovi: `client/src/Dashboard/`, `client/src/components/ui/`, `client/src/hooks/useProject.js`, `client/src/utils/` (`exportPoster`, `exportSettings`, `posterChecks`, `projectStore`, `snapshot`, `sanitizeHtml`, `fulltimeImport`, `notify`, `activeProject`, `objectUrls`), `client/src/config/`, `client/scripts/serve-build.cjs`, `server/lib/rateLimit.js`.
- Modificati: `client/src/App.js`, `NavBar`, i file principali degli editor, `saveImage.js`, `exportStage.js`, `useCanvasElements.js`, `client/public/index.html`, `manifest.json`, `server/server.js`, `README.md`, `.claude/launch.json`.

## 12. Dipendenze e costi

Una sola dipendenza di sviluppo aggiunta: `tailwindcss` 3, necessaria per compilare in build gli stili che prima generava il CDN. Nessuna nuova dipendenza di produzione, nessun servizio a pagamento, nessun costo ricorrente.

## 13. Proposte, in ordine di priorità

1. Provare la build su telefono (digitazione, esportazione, salvataggio su iOS) e pubblicare questa fase.
2. Adattamento intelligente del titolo in News, come opzione.
3. Brand Kit locale e libreria delle immagini recenti, sopra l'archivio già presente.
4. Caroselli per News, con esportazione numerata.
5. Test dedicati ai controlli pre-esportazione e confronto automatico dei template con contenuti compilati.
6. Passaggio da Create React App a Vite, in un lavoro separato.
7. Decisione su autenticazione e sincronizzazione tra dispositivi.

## 14. Avvio, test e pubblicazione

Avvio e test:

```sh
npm ci
npm run dev
npm test
npm run build
node client/scripts/serve-build.cjs client/build 4173
```

La build servita sulla porta 4173 usa il backend su `localhost:5000`.

Pubblicazione, **solo dopo autorizzazione**:

1. Commit del branch e pull request verso `main`.
2. L'unione in `main` avvia il deploy del frontend su Firebase; Render deve ricostruire il backend dallo stesso branch.
3. Controllare `revision` in `/api/health-check`, poi provare un'esportazione e un'importazione Flashscore in produzione.
4. Ripristino: annullare il commit di unione. Il tag `pre-2.0` è solo locale finché non viene inviato.

Le bozze create dalla nuova versione restano nel browser anche dopo un ripristino, senza effetti sulla versione precedente.
