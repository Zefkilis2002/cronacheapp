# Formato dei progetti e link diretti

Un progetto CronacheApp è un documento JSON. Si ottiene da **Progetto → Esporta JSON** e si ricarica con **Importa JSON**. Lo stesso contenuto può essere passato in un link, utile per un assistente AI o uno script che deve preparare una grafica da controllare e scaricare a mano.

Non esiste un'API remota: bozze e progetti restano nel browser (IndexedDB) del dispositivo che li crea.

## Documento

```json
{
  "app": "cronacheapp",
  "schema": 1,
  "editor": "player-stats",
  "name": "Statistiche di esempio",
  "exportedAt": "2026-12-05T20:00:00.000Z",
  "data": {
    "name": "NOME GIOCATORE",
    "stats": [{ "value": "9", "label": "GOL" }]
  }
}
```

`app`, `schema` ed `editor` sono obbligatori per l'importazione da file. `editor` deve corrispondere alla pagina in cui si importa.

## Link diretto

```
https://<sito>/<percorso>#data=<JSON in base64url, UTF-8>
```

Oppure, senza codifica:

```
https://<sito>/<percorso>#json=<JSON così com'è>
```

`#json=` accetta il JSON in chiaro (il browser lo codifica da solo; un `%` letterale va scritto `%25`): è la forma pensata per gli assistenti AI. La guida per gli agenti è servita dal sito in `/llms.txt` e `/llms-full.txt` (sorgenti in `client/public/`).

Nell'editor News `autoLayout` (predefinito `true` per i link senza `textFontSize`) attiva l'impaginazione automatica: l'editor va a capo da solo, sceglie la dimensione che riempie la larghezza e posiziona il testo (in basso, o sotto le virgolette nelle interviste); i `\n` del testo vengono ignorati. Bozze e progetti salvati prima, che hanno `textFontSize`, restano in impaginazione manuale. `richText` e `html` vengono ricavati da `text` se mancano.

Il JSON può essere il documento completo oppure solo l'oggetto `data`. La parte dopo `#` non viene inviata al server. Esempio in JavaScript per `#data=`:

```js
const json = JSON.stringify({ name: 'NOME GIOCATORE' });
const bytes = new TextEncoder().encode(json);
const data = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const link = `${origine}/player-stats#data=${data}`;
```

La bozza presente nell'editor non va persa: **Annulla** la ripristina. Le immagini incorporate in base64 rendono il link molto lungo: per quelle conviene il file JSON.

## Regole di validazione

- Si applicano solo i campi che l'editor conosce. Gli altri vengono ignorati.
- Un valore di tipo incompatibile con il template viene scartato. Numeri e stringhe numeriche sono equivalenti.
- Un elenco ricevuto **sostituisce** quello presente: la sua lunghezza è quella inviata. Ogni elemento è completato con i campi mancanti del template nella stessa posizione.
- Gli indirizzi `javascript:` e `vbscript:` vengono svuotati. L'HTML delle notizie viene ripulito: restano righe, grassetti e colori.
- Le immagini possono essere percorsi dell'app, URL `https` o `data:`. Perché un URL esterno compaia nell'esportazione il suo server deve consentire CORS.
- Il file importato non può superare 40 MB.

## Editor e campi

Per i valori ammessi di ogni campo fa fede il file esportato dall'editor: conviene partire da quello e modificarlo.

| `editor` | Percorso | Campi di `data` |
| --- | --- | --- |
| `fulltime` | `/fulltime` | `selectedTabellino`, `score1`, `score2`, `isPenaltyMatch`, `penaltiesScore1`, `penaltiesScore2`, `scorersTeam1`, `scorersTeam2`, `selectedLogo1`, `selectedLogo2`, `uploadedLogo1`, `uploadedLogo2`, `competitionLogo`, `userImage`, `instagramImage`, `instagramLink`, posizioni e scale (`logo1Position`, `logo2Position`, `competitionLogoPosition`, `imagePosition`, `logo1Scale`, `logo2Scale`, `competitionLogoScale`, `imageScale`, `score1Y`, `score2Y`) |
| `news` | `/news` | `title`, `text`, `html`, `richText`, `backgroundImage`, `backgroundImages`, `logos`, `titleColor`, `textColor`, `highlightColor`, `titleFont`, `textFont`, `titleFontSize`, `textFontSize`, `autoLayout`, `titlePosition`, `textPosition`, `textAboveImages`, `sourceText`, `sourceFont`, `sourceColor`, `sourceFontSize`, `sourcePosition` |
| `classifica` | `/classifica` | `variantId`, `rows`, `userImage`, `imagePosition`, `imageScale` |
| `lineup` | `/lineup` | `teamName`, `subtitle`, `groupName`, `formation`, `players`, `primaryColor`, `secondaryColor`, `globalScale`, `teamBadgeSrc`, `decoLeftSrc` |
| `lineup-v2` | `/lineup-v2` | `competition`, `teamName`, `teamLogo`, `brandLogo`, `formation`, `players`, `baseColor`, `newColor`, `watermark`, `crestStyle`, `spread`, `playerScale` |
| `starting-xi` | `/starting-xi` | `format`, `mode`, `focus`, `title`, `accent`, `accentAuto`, `brandLogo`, `home`, `away` |
| `player-stats` | `/player-stats` | `name`, `stats`, `photo`, `photoPosX`, `photoPosY`, `photoZoom`, `brandLogoSrc`, `numberColor`, `boxColor`, `fadeStrength` |
| `keyplayers` | `/keyplayers` | `sections`, `brandLogoSrc`, `brandPosition`, `defaultCrestSrc`, `pillColor`, `pillTextColor`, `nameColor`, `shapeColor`, `separatorColor`, `separatorSize`, `fontFamily`, `subFontFamily` |
| `squad` | `/squad` | `title`, `sections`, `sectionTitles`, `primaryColor`, `darkColor`, `accentColor`, `showLegend`, `brandLogoSrc`, `tournamentLogoSrc`, `teamBadgeSrc`, `ballSrc` |
| `campionati` | `/campionati` | `title`, `rows`, `titleLogoSrc`, `showTitleLogo`, `titleLogoSize`, `titleLogoX`, `titleLogoY`, `defaultBadgeSrc`, `badgeCircle`, `brandLogoSrc`, `playerSrc`, `playerWidth`, `playerHeight`, `playerOffsetX`, `playerZoom`, `showPlayerAccents`, `playerAccentColor`, `backgroundSrc`, `backgroundBlur`, `tintOpacity`, `glowOpacity`, `panelOpacity`, `palette`, `fontFamily`, `titleFontFamily` |
| `bio-creator` | `/bio-creator` | `inputText`, `generatedBio` |

L'importazione JSON delle rose già presente in **Squad** resta invariata e indipendente da questo formato.
