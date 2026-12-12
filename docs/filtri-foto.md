# Foto in News, FullTime e Classifica

I tre editor condividono i controlli in `client/src/filters/PhotoTools.js`. Le immagini sono decodificate, elaborate ed esportate nel browser. Il server Render continua a gestire le importazioni già previste, per esempio da Instagram. Non riceve le foto per l’inferenza.

## Uso

- **Filtro RAW** regola l’intensità da 0 a 100%. «Mostra prima» nasconde l’effetto. Il confronto miscela le due anteprime, mentre «Applica RAW» ricalcola i pixel dalla base. Il bilanciamento del bianco usa i colori quasi neutri e una correzione massima del 3,5%. Il contrasto su due scale tiene conto dei bordi forti e riduce l’effetto sui probabili incarnati. Le zone già bruciate in un JPEG non hanno dettagli recuperabili.
- **Rimuovi filtro** ripristina il riferimento esatto a `originalSrc`. Vale dopo più regolazioni, HD, riapertura di una bozza e importazione di un progetto. Le vecchie bozze prive di originale rimangono visualizzabili, ma il file mancante non è recuperabile.
- **Migliora HD** ingrandisce fino a 2× mantenendo le proporzioni entro 1440 × 1800. Non modifica l’inquadratura. Il modello lavora a tasselli di 128 px, o 64 px in modalità mobile, con 8 px di contesto per lato. Le finestre condividono il contesto interno. I bordi della foto sono usati interamente. Le finestre del tutto trasparenti sono escluse dall’inferenza. Se necessario si può scegliere subito WebGL oppure annullare. La super-risoluzione può interpretare male scritte e numeri.
- **Soggetto / Sfondo** parte dall’originale, come in News prima della modifica. Dopo il ritaglio si possono regolare i livelli separatamente. La sovrapposizione turchese mostra la maschera. «Vedi ritaglio» isola il soggetto su una scacchiera dopo la decontaminazione. «Vedi sfondo» mostra il secondo PNG. «Pulisci sfondo» rimuove i residui indicati con un tratto arancione. «Annulla pulizia» toglie l’ultimo tratto senza toccare la selezione del giocatore. Alla conferma si usano i PNG già calcolati, se la maschera è rimasta invariata. «Solo maschera» aiuta a vedere le lacune. Per un pallone escluso, scegliere Punti IA → Aggiungi, indicare con + il centro del pallone e con − il prato, quindi confermare. Per eliminare una persona indesiderata scegliere Togli e indicare con + quella persona. Pennello e Annulla modifica funzionano anche senza modelli.
- In News il primo elemento di `backgroundImages` è sopra gli altri. La coppia sostituisce la foto nella stessa posizione. In FullTime e Classifica usare Soggetto o Sfondo per scegliere cosa trascinare. Le trasformazioni sono indipendenti. Annulla dell’editor ripristina la foto precedente alla separazione.

## Modelli e pesi

Dimensioni decimali dei file ONNX scelti, senza il motore. I numeri completi e gli SHA-256 sono in `models.js`. Ogni repository Hugging Face è fissato a un commit (`revisions` in `models.js`): un aggiornamento dell’autore non cambia i pesi scaricati. Per passare a pesi nuovi aggiornare insieme commit, dimensione e SHA-256. Se un autore cancella il repository il download fallisce, quindi conviene ospitare una copia dei file. Le licenze riportate sono quelle dichiarate dalle rispettive fonti.

| Modello | Download | Licenza dichiarata | Scelta |
| --- | ---: | --- | --- |
| [BiRefNet Lite per WebGPU](https://huggingface.co/wonfy/BiRefNet_lite-ONNX-webgpu) | 123,21 MB FP16 oppure 244,84 MB FP32 | MIT | Ritaglio principale a 1024². Sul trofeo mantiene anche diversi compagni. Richiede un adattatore con limite per singolo buffer di almeno 1 GiB. La precisione ridotta richiede shader-f16. |
| [ISNet general use](https://huggingface.co/Ko033/isnet-general-use-onnx) | 45,90 MB INT8 | Apache-2.0 sulla conversione | Ritaglio a 1024² in WASM su dispositivi touch, con poca memoria o senza GPU adatta. Sul trofeo privilegia la persona centrale. |
| [SlimSAM 77](https://huggingface.co/Xenova/slimsam-77-uniform) | 23,28 + 16,56 MB | Apache-2.0 | Solo per i punti. Encoder a 1024 px, decoder nativo a 256 px e rifinitura sui colori originali. Una manica indicata da sola può selezionare solo parte del giocatore. |
| [Swin2SR lightweight ×2](https://huggingface.co/Xenova/swin2SR-lightweight-x2-64) | 8,08 MB | Apache-2.0 nel [progetto di origine](https://github.com/mv-lab/swin2sr), conversione senza licenza separata indicata | Super-risoluzione 2× con limite sulle variazioni di colore. WebGPU, poi WASM, poi WebGL. |
| [BiRefNet completo](https://huggingface.co/onnx-community/BiRefNet-ONNX/tree/main/onnx) | circa 490–973 MB | MIT | Escluso per consumo di memoria e peso. |
| [MODNet](https://huggingface.co/wuchendi/MODNet/blob/main/onnx/model.onnx) | 25,9 MB | Apache-2.0 | Matting da ritratto, meno adatto per la selezione di oggetti e gruppi. |
| [MediaPipe Selfie Multiclass](https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass) | 16,4 MB | Apache-2.0 nella distribuzione indicata | Maschera a 256² per classi del corpo. Non distingue i singoli giocatori e manca una classe per la coppa. |

Le alternative escluse sono state confrontate per caratteristiche e peso. Non è stato eseguito un benchmark quantitativo di accuratezza. La scheda BiRefNet distingue la licenza MIT del modello dai vincoli del dataset DIS5K. Per ISNet la licenza è quella della conversione ONNX, distinta dal [progetto DIS](https://github.com/xuebinqin/DIS). Nessun dataset viene distribuito. Non sono stati aggiunti RMBG di Bria o pacchetti AGPL.

## Esecuzione e memoria

Il worker usa ONNX Runtime Web 1.27.0 da jsDelivr. Richiede un contesto sicuro, OffscreenCanvas e createImageBitmap. Solo i pesi richiesti vengono scaricati da Hugging Face e verificati con SHA-256. Cache Storage usa la chiave `ce-photo-v1`. I pesi in cache evitano nuovi download, ma il caricamento del runtime dipende dalla cache HTTP. Se il browser nega la scrittura il filtro può funzionare senza conservare i pesi. Annulla interrompe il worker. Non esiste un servizio di elaborazione remoto di riserva.

Il controllo di memoria dopo la decodifica limita le foto a 6,5 MP in modalità mobile e 24 MP su PC, con lato massimo di 8192 px. Una foto oltre il limite richiede una riduzione prima dell’elaborazione. Il limite non garantisce memoria sufficiente su ogni dispositivo. La maschera automatica viene campionata in scala logit, poi rifinita alla risoluzione della foto con stima locale dei colori. Si riempiono solo cavità piccole e chiuse per preservare le aperture tra corpo e braccia.

Per lo sfondo si usa una piramide multiscala con margine di sicurezza e interpolazione dei colori. A ogni scala si attenuano le discontinuità. Il dettaglio proviene da piccole finestre di sfondo integre, selezionate per somiglianza cromatica e altezza, e viene sfumato tra finestre sovrapposte. Evita il costo di un secondo modello come LaMa e lavora fino alla risoluzione di partenza. Funziona meglio con prato e spalti sfocati. Non può ricostruire in modo affidabile volti nascosti, scritte o grandi superfici strutturate. Ridurre lo spostamento dei livelli o sfocare lo sfondo in News se sono visibili ripetizioni.

Il progetto resta a schema 1. Oltre a `src` usa `originalSrc`, l’eventuale `hdSrc`, `rawIntensity` e, quando servono, dimensioni di visualizzazione. I livelli separati hanno ciascuno un proprio originale. I riferimenti blob condivisi vengono letti una volta per snapshot. Gli URL ancora necessari ad Annulla o Ripeti rimangono validi. I riferimenti non più raggiungibili vengono revocati insieme alle anteprime chiuse.

## Risultati di sviluppo

PC Windows, Chrome 159, GPU NVIDIA Pascal. Ritagli di 12 post da `client/public/esempi`, larghezza 560 o 960 px, inclusi JPEG con compressione più alta. Tempi di elaborazione con codifica, sessioni e pesi già disponibili per le prove IA. Alcune elaborazioni si sono sovrapposte. Le misure precedono la rifinitura finale dei bordi e dei tasselli. Il server locale ha smesso di rispondere durante il confronto. Non sono misure di latenza del sito pubblicato.

| Prova | Prima | Dopo | Campione nuovo |
| --- | ---: | ---: | ---: |
| Ritaglio con sfondo, BiRefNet FP32 | 194 ms | 16,09 s | 11 |
| Ritaglio con sfondo, ISNet WASM | 194 ms | 13,45 s | 8 |
| RAW 80% | 73 ms | 291 ms | 12 |
| HD Swin2SR | 93 ms | 56,60 s | 1 |

La colonna precedente riporta la mediana delle 12 immagini. Le mediane dei gruppi nuovi non sono confronti appaiati. La prova HD riguarda 560 × 451 → 1120 × 902. Una prova con punti SlimSAM e produzione dei livelli ha richiesto 37,54 s. Ripristino del solo riferimento in Node 24 sotto 1 ms in media su 100.000 chiamate, senza decodifica o ridisegno. Telefono fisico non disponibile.

Per verificare le modifiche in locale eseguire in `client` i test CRA in CI e la build. Provare nei tre editor RAW → HD → RAW → salva → riapri → Rimuovi filtro, quindi separazione → pennello → Annulla modifica → Applica livelli → spostamento separato → Annulla/Ripeti → esportazione. Per misurare un dispositivo reale distinguere primo avvio, cache calda e modalità WebGL rapida.

### Verifiche successive in locale

- Su 12 JPEG, RAW all’80%, serializzazione dei blob in progetto portabile, riapertura e ripristino. Tutti e 12 i file ripristinati coincidono byte per byte con le foto di ingresso.
- Sulla foto 06 del trofeo, il solo riempimento a 960 × 773 ha richiesto una mediana di 100 ms con la maschera BiRefNet e 75 ms con quella ISNet, su 9 esecuzioni per maschera in Node 24. I tempi escludono inferenza e codifica. Le maschere sono state ricavate dai PNG trasparenti generati nel browser. La pulizia manuale ha mantenuto invariato il PNG del soggetto.
- Test di integrazione del motore di export in Node 24, con Konva e un canvas nativo. Una scena con i due livelli spostati è stata esportata e riletta in JPG e PNG. Dimensioni con pixelRatio 2 di 2880 × 3600 per News e FullTime, 2160 × 2700 per Classifica. La prova verifica i livelli, il ripristino di scala, dimensioni e visibilità dei bordi e la decodifica dei sei file. Non copre i template completi né l’interazione nel browser.
- Sulla foto 560 × 451, la nuova suddivisione HD richiede 20 inferenze da 128 × 128 invece di 25, prima dell’eventuale esclusione dei tasselli trasparenti. Il tempo finale sul browser non è stato rimisurato per il timeout del server locale.
