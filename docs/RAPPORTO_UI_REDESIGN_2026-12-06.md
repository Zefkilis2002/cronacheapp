# CronacheApp — nuova interfaccia: rapporto del 6 dicembre 2026

Branch `feature/ui-redesign`, punto di ripristino: tag Git locale `pre-ui-redesign` (fotografia dello stato di lavoro 2.0, nessun branch modificato). **Niente è stato pubblicato, niente è stato inviato (push) e non c'è nessun commit**: le modifiche sono nella cartella di lavoro.

«Verificato» significa provato con test automatici o nel browser; «non verificato» è detto esplicitamente.

## In breve

| Voce | Prima | Dopo |
| --- | --- | --- |
| Grafiche esportate (10 template, PNG e JPG, da 1366 e 375 px) | riferimento | identiche: 0 livelli di differenza su FullTime, News, Classifica, Key Players, Player Stats; gli altri entro il rumore misurato sull'originale (sezione 3) |
| Pulsanti della barra comandi sotto 44 px (telefono e tablet) | 16 su 16 (FullTime), 14 su 14 (News), 2 su 2 (Classifica) | 0 |
| Pulsanti della navbar sotto 44 px (telefono e tablet) | 6 | 0 |
| Scorrimento orizzontale indesiderato (12 pagine × 3 larghezze) | 0 | 0 |
| Altezza barra comandi su PC (FullTime / News) | 173 / 176 px | 81 / 81 px |
| Test client | 111 (15 file) | 126 (18 file), tutti superati |
| Test server | 40 | 40, tutti superati |
| JS totale (gzip) | 322,4 kB | 324,8 kB (+0,7 %) |
| CSS totale (gzip) | 34,9 kB | 34,8 kB |
| Nuove dipendenze, font, icone esterne, servizi a pagamento | — | nessuno |

## 1. Cosa è cambiato

**Design system unico** — `client/src/components/ui/ui.css` è stato esteso, non affiancato: colori, superfici, raggi, spaziature, ombre, campi, pulsanti, schede, sezioni, slider, colori, upload, avvisi, barra comandi, popover, toast, ricerca. Tutte le pagine ora lo usano. I colori Tailwind degli editor (grigi, smeraldo, azzurro, ambra) sono rimappati sui token **solo dentro i pannelli** (`.ce-panel`): i poster non sono mai dentro un pannello, quindi non cambiano.

**Navbar** — logo «CE» con marchio testuale, link con sottolineatura lime sulla pagina attiva, menu «Grafiche» apribile con clic o tastiera (Esc chiude), ricerca con `Ctrl K`. Sotto 960 px i link passano in un menu a tutto schermo con le stesse voci. Su telefono e tablet tutti i pulsanti sono da 44 px.

**Dashboard** — testata nei colori del brand (prima viola), schede con icona su fondo lime tenue, stella dei preferiti disegnata in SVG (prima un carattere ★/☆) da 44 px al tocco, righe partite con stato selezionato visibile.

**Barra comandi in basso** (FullTime, News, Classifica) — un unico componente (`EditorToolbar.js`) con gli **stessi comandi di prima, tutti visibili, nessun menu in più**:
- etichette di gruppo (Logo 1, Logo 2, Img, Punteggi; Titolo, Testo, Elemento) e frecce a icona al posto di «lg1↑», «Tit+», ecc.;
- PC: barra di una riga (81 px invece di 173), tooltip con nome del comando e scorciatoia;
- scorciatoie da tastiera, ignorate mentre si scrive in un campo: FullTime e Classifica `+`/`−` per l'immagine, FullTime `Shift+↑/↓` per i punteggi, News frecce e `+`/`−` per l'elemento selezionato (attive solo con un elemento selezionato);
- telefono: pulsanti da 44 px, frecce a croce per Elemento, margine per le aree sicure (notch, barra di sistema), la pagina riserva in fondo lo spazio esatto della barra così nulla resta coperto; mentre si scrive in un campo la barra scende per lasciare spazio alla tastiera e torna appena il campo perde il focus;
- tenendo premuto un pulsante l'azione si ripete (stesso effetto di più tocchi, il rilascio non aggiunge un passo in più).

**Editor** — FullTime, News, Classifica, LineUp, LineUp v2, Starting XI, Key Players, Player Stats, Campionati, Squad: pannelli laterali, schede (Generale/Flashscore/Squadra 1/Squadra 2; Testi/Immagini & Sfondi; Vision/Gestione dati), campi, pulsanti di download (lime, con icona SVG), finestre di conferma (Esc chiude, focus sul pulsante sicuro), area attorno alla grafica con sfondo a puntini, titoli di pagina. Le icone a emoji del Bio Creator sono sostituite da icone vettoriali; le schede suggerimento sono ora veri pulsanti, raggiungibili da tastiera.

**Accessibilità** — contrasto WCAG AA misurato sui token: testo 16,9:1, testo secondario 8,2:1, testo tenue 5,4:1, lime su blu notte 16,5:1, testo su pulsante lime 15,7:1. Focus da tastiera visibile (anello lime, verificato nel browser). Con «riduci movimento» attivo le animazioni sono disattivate. Pulsanti solo-icona con nome accessibile.

## 2. Cosa non è stato toccato

Canvas Konva e poster HTML (dimensioni, font, colori, posizioni, ombre, immagini), logica degli editor, importazioni, API, scraping, formato di bozze e progetti, link `#data=`. Le regole CSS globali che i poster ereditano (reset `*`, `body`, `h3`) sono state mantenute. La configurazione Tailwind non è cambiata. I file dei poster non sono stati modificati.

## 3. Confronto pixel delle grafiche

Metodo: ogni template esportato con il pulsante reale di download, contenuto iniziale, in PNG e JPG, con finestra da 1366 e da 375 px, prima (build del tag) e dopo (build finale); confronto pixel per pixel. Per stabilire la tolleranza, la build originale è stata esportata **due volte** e confrontata con se stessa.

| Template | Differenza massima prima ↔ dopo | Rumore dell'originale con se stesso |
| --- | --- | --- |
| FullTime, News, Classifica, Key Players, Player Stats | 0 (identici) | 0 |
| Squad | 2 livelli su 255 | 2 |
| LineUp | 3 | 2 |
| Starting XI | 3 | 3 |
| Campionati | 3 | 3 |
| LineUp v2 | 20 su 22 pixel di 2,6 milioni (JPG 375) | 19 su 18 pixel (PNG 1366) |

LineUp v2 non è deterministico neppure senza modifiche: un piccolo gruppo di pixel (meno di 25) cambia tra un'esportazione e l'altra della stessa build originale. Il confronto della build finale con la seconda esportazione originale e con il checkpoint intermedio dà lo stesso schema (da 2 a 23 pixel). **Esito: nessuna regressione.** Dettaglio completo: tabelle prodotte dagli script in `scratchpad` (non incluse nel repository).

## 4. Controllo dei layout (375, 768, 1366 px)

12 pagine × 3 larghezze, con browser automatico (Edge):
- scorrimento orizzontale: 0 pagine;
- pulsanti della barra comandi sotto 44 px su telefono e tablet: 0 (prima tutti);
- pulsanti della navbar sotto 44 px su telefono e tablet: 0 (prima 6);
- su PC link e pulsanti restano compatti (32–40 px), come previsto per il puntatore del mouse.

Su LineUp, LineUp v2 e Key Players lo strumento segnala elementi interni del poster più larghi del contenitore (effetti decorativi già presenti prima): non producono scorrimento della pagina.

Screenshot prima/dopo in [`screenshots-ui-redesign/`](screenshots-ui-redesign/) (`<pagina>-<larghezza>-prima.jpg` e `-dopo.jpg`; FullTime e News anche a 768 px, con barra comandi visibile).

## 5. Prestazioni

Build di produzione, telefono emulato 390×844, CPU rallentata 4×, rete 10 Mbit/s con 40 ms, cache disattivata, mediana di 5 prove (7 per il confronto alternato).

| Pagina | LCP prima | LCP dopo | CLS prima | CLS dopo | Peso prima | Peso dopo |
| --- | --- | --- | --- | --- | --- | --- |
| Dashboard | 1084–1168 ms | 1080–1100 ms | 0 | 0 | 358 kB | 363 kB |
| FullTime | 1476 ms | 1232 ms | 0,029 | 0,005 | 1928 kB | 1819 kB |
| News | 1332 ms | 1312 ms | 0 | 0,005 | 1007 kB | 914 kB |
| Classifica | 1492 ms | 1580 ms | 0 | 0,005 | 2818 kB | 2709 kB |
| LineUp | 1272–1364 ms | 1284–1288 ms | 0,002 | 0,006 | 581 kB | 585 kB |
| Player Stats | 1236 ms | 1156 ms | 0,013 | 0,017 | 323 kB | 328 kB |

Lettura onesta:
- Le differenze di LCP sono dentro la variabilità della misura. Un primo giro aveva dato Dashboard 1320 ms e LineUp 1620 ms dopo le modifiche; ripetendo le misure alternando le due build, i valori sono risultati equivalenti (righe con intervallo).
- CLS resta molto sotto la soglia «buona» di 0,1 ovunque; su News, Classifica, LineUp e Player Stats cresce di 0,004–0,006, su FullTime scende.
- Il peso trasferito scende su FullTime, News e Classifica (circa −110 kB) e cresce di 4–5 kB altrove (CSS del design system nel file principale). Causa verificata dall'elenco delle richieste: il vecchio titolo di pagina usava `POPPINS-EXTRABOLD.TTF` (137 kB), che ora non viene più scaricato; al suo posto l'interfaccia usa tre file Poppins da 8 kB l'uno, dichiarati da sempre in `index.html` e già scaricati dalla dashboard. Nessun nuovo font, foglio di stile o set di icone; la grafica esportata non usa quel file (confronto pixel identico).

## 6. Test

- Client: 126 test in 18 file, tutti superati (`npm test --prefix client -- --watchAll=false`).
- Server: 40 test, tutti superati.
- Nuovi test: barra comandi (ordine e nomi dei comandi, tocco singolo, pressione lunga, scorciatoie ignorate mentre si scrive, comandi disattivati, Ctrl ignorato, altezza pubblicata e rimossa), navbar (menu mobile, Esc, chiusura al cambio pagina, menu Grafiche, ricerca), dashboard (preferiti salvati e mostrati, stella SVG, filtro di ricerca).
- Build di produzione senza errori né avvisi.

## 7. Tema chiaro: valutato, non realizzato

Tecnicamente si potrebbe fare senza toccare le grafiche, perché i colori dell'interfaccia sono ora tutti nei token. Non l'ho realizzato perché:
- il lime del brand su bianco ha contrasto 1,22:1 (serve almeno 3:1 per icone e 4,5:1 per testo): servirebbe un secondo verde scuro, cioè un'identità diversa da quella richiesta;
- l'area attorno alle grafiche deve restare scura per giudicare i poster, che sono quasi tutti su fondo scuro;
- restano colori fissi in alcuni componenti (per esempio le palette degli editor e alcuni stili inline): un tema chiaro parziale produrrebbe contrasti sbagliati.

Se lo vuoi comunque, il lavoro consiste in un set di token alternativo con un verde accessibile, un selettore nella navbar e la verifica pagina per pagina.

## 8. Cosa non è stato fatto o verificato

- **Telefono reale: non provato.** Le verifiche mobile sono in emulazione (Edge/Chromium, 375×812, puntatore touch). Non provati Safari/iOS e Firefox; in particolare restano da confermare su iPhone le aree sicure e il comportamento della barra con la tastiera aperta.
- Lettore di schermo: verificati nomi e ruoli nei test, non una sessione reale con NVDA/VoiceOver.
- La pagina Spotlight, non raggiungibile da nessun percorso dell'app, non è stata ristilizzata.
- Il selettore immagini di News conserva parte del suo CSS storico, ricoperto da regole sui token: aspetto coerente, codice non ancora semplificato.
- Le misure di prestazione sono di laboratorio (emulazione), non dati di utenti reali.

## 9. Come tornare indietro

Il tag `pre-ui-redesign` contiene lo stato precedente completo. Nessun branch è stato modificato e nessun commit è stato creato.
