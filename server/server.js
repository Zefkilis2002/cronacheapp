const express = require('express');
require('dotenv').config(); // Carica le variabili d'ambiente da .env
const axios = require('axios');
const cors = require('cors');
const NodeCache = require('node-cache');
const { createAsyncCache } = require('./lib/asyncCache');
const { createLogoSearch } = require('./lib/logoSearch');
const { createRateLimit } = require('./lib/rateLimit');
const { validateRemoteUrl: validateRequestUrl, validateRedirect } = require('./lib/remoteUrl');
const { getRecentMatches, getMatchDetails, getStandings, getStandingsBundle, prewarmBrowser, getMatchLineups, getMatchesAroundNow } = require('./execution/scrape_flashscore');
const { getPostMedia } = require('./execution/instagram');
const { createVideoProxy } = require('./lib/videoProxy');

const app = express();

// =============================================================================
// CACHE: Dual-TTL per Stale-While-Revalidate
// =============================================================================
// hardTTL = tempo massimo di vita in cache (30 minuti)
// I metadati di freschezza (softTTL) sono salvati nel valore stesso.
const cache = new NodeCache({ stdTTL: 1800, maxKeys: 10000, useClones: false });

const { get: staleWhileRevalidate } = createAsyncCache();

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));



app.disable('x-powered-by');
// In produzione c'è un proxy davanti al processo: senza, tutti i client
// risulterebbero avere lo stesso indirizzo.
app.set('trust proxy', 1);
app.set('query parser', 'simple');
app.use(express.json({ limit: '64kb' }));
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  for (const value of Object.values(req.query)) {
    if (typeof value !== 'string' || value.length > 2048) return res.status(400).json({ status: false, message: 'Parametri non validi' });
  }
  for (const field of ['country', 'league']) {
    if (req.query[field] && !/^[a-z][a-z0-9-]{0,63}$/i.test(req.query[field])) return res.status(400).json({ status: false, message: 'Competizione non valida' });
  }
  if (req.query.matchId && !/^[a-z0-9]{8}$/i.test(req.query.matchId)) return res.status(400).json({ status: false, message: 'ID partita non valido' });
  if (req.query.matchUrl) {
    const validation = validateRequestUrl(req.query.matchUrl, ['flashscore.it', 'flashscore.com']);
    if (!validation.valid) return res.status(validation.status).json({ status: false, message: validation.message });
  }
  if (req.query.season && !/^\d{4}-\d{4}$/.test(req.query.season)) return res.status(400).json({ status: false, message: 'Stagione non valida' });
  next();
});

// Solo gli endpoint che consumano quote AI o scaricano pagine esterne.
const TEN_MINUTES = 10 * 60 * 1000;
[
  ['/api/generate-bio', 20],
  ['/api/find-team-info', 30],
  ['/api/scrape', 60],
  ['/api/instagram-image', 60],
  ['/proxy-video', 30],
].forEach(([path, limit]) => app.use(path, createRateLimit({ limit, windowMs: TEN_MINUTES })));

app.get('/api/health-check', (req, res) => {
  res.status(200).json({ status: true, message: 'Server is running', version: '2026-11-05', revision: process.env.RENDER_GIT_COMMIT || process.env.APP_REVISION || 'local' });
});

// =============================================================================
// INSTAGRAM ENDPOINTS
// =============================================================================
// La logica di estrazione vive in ./execution/instagram.js (pagina di embed +
// fallback Puppeteer): qui resta solo il contratto HTTP.

app.get('/api/instagram-image', async (req, res) => {
  if (!req.query.url) return res.status(400).json({ status: false, message: 'URL mancante' });

  // Il client passa l'URL già encodato: decodifica difensiva (no-op se non lo è).
  let url = req.query.url;
  try { url = decodeURIComponent(url); } catch (_) { /* già decodificato */ }

  // Consenti anche lo shortcode "nudo": in quel caso salta la validazione dominio.
  if (/^https?:\/\//i.test(url)) {
    const validation = validateRequestUrl(url);
    if (!validation.valid) {
      return res.status(validation.status).json({ status: false, message: validation.message });
    }
  }

  try {
    console.log(`[Instagram] Recupero media da: ${url}`);
    const { shortcode, items, isCarousel, source } = await getPostMedia(url);

    const images = items.filter(item => !item.isVideo);
    const primary = images[0] || items[0];

    console.log(`[Instagram] ${shortcode}: ${items.length} slide (${source})`);

    res.json({
      status: true,
      shortcode,
      // Contratto storico (immagine singola / lista piatta)
      imageUrl: primary ? primary.url : null,
      carouselImages: items.map(item => item.url),
      isCarousel,
      imageCount: items.length,
      quality: 'original',
      // Contratto esteso: una voce per slide, con miniatura e flag video
      items,
    });
  } catch (error) {
    const status = error.statusCode || 500;
    console.error('[Instagram] Errore:', error.message);
    res.status(status).json({ status: false, message: error.message, code: error.code || null });
  }
});

// Video di reel e post: streaming dal CDN di Instagram, senza buffer in RAM.
app.get('/proxy-video', createVideoProxy());

app.get('/proxy-image', async (req, res) => {
  try {
    const imageUrl = req.query.url;
    if (!imageUrl) return res.status(400).send('URL missing');

    const validation = validateRequestUrl(imageUrl);
    if (!validation.valid) {
      return res.status(validation.status).json({ status: false, message: validation.message });
    }

    const response = await axios.get(imageUrl, {
      responseType: 'stream',
      timeout: 15000,
      maxRedirects: 3,
      beforeRedirect: options => validateRedirect(options),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/123.0.0.0 Safari/537.36',
        'Accept': 'image/avif,image/webp,image/*,*/*',
        'Referer': 'https://www.instagram.com/'
      }
    });

    const contentType = response.headers['content-type'] || '';
    if (!contentType.toLowerCase().startsWith('image/')) {
      response.data.destroy();
      return res.status(502).send('La risorsa non è un’immagine');
    }
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Content-Type', contentType);
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cache-Control', 'public, max-age=31536000, immutable'); // Salva immagine nel browser per 1 anno
    response.data.on('error', () => res.destroy());
    res.on('close', () => response.data.destroy());
    response.data.pipe(res);
  } catch (error) {
    res.status(500).send('Proxy Error');
  }
});

// --- ENDPOINT DI SCRAPING (Proxy per evitare CORS/Blocchi) ---
app.get('/api/scrape', async (req, res) => {
  const targetUrl = req.query.url;
  if (!targetUrl) return res.status(400).json({ status: false, message: 'URL missing' });

  const validation = validateRequestUrl(targetUrl);
  if (!validation.valid) {
    return res.status(validation.status).json({ status: false, message: validation.message });
  }

  console.log(`[SCRAPE] Request for: ${targetUrl}`);

  const userAgents = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
  ];
  const randomUserAgent = userAgents[Math.floor(Math.random() * userAgents.length)];

  try {
    // Tentativo 1: Richiesta Diretta (più veloce)
    console.log(`[SCRAPE] Trying direct fetch...`);
    const response = await axios.get(targetUrl, {
      headers: {
        'User-Agent': randomUserAgent,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8'
      },
      timeout: 8000,
      // Ogni reindirizzamento deve restare sui domini consentiti.
      maxRedirects: 3,
      beforeRedirect: options => validateRedirect(options)
    });

    console.log(`[SCRAPE] Direct fetch success: ${response.status}`);
    return res.json({ status: true, content: response.data });

  } catch (directError) {
    console.warn(`[SCRAPE] Direct fetch failed: ${directError.message}. Trying fallback...`);

    // Tentativo 2: Fallback via AllOrigins (se IP bannato)
    try {
      const proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`;
      const fallbackResponse = await axios.get(proxyUrl, { timeout: 10000 });

      if (fallbackResponse.data && fallbackResponse.data.contents) {
        console.log(`[SCRAPE] Fallback success`);
        return res.json({ status: true, content: fallbackResponse.data.contents });
      }
    } catch (fallbackError) {
      console.error(`[SCRAPE] Fallback failed: ${fallbackError.message}`);
    }

    res.status(500).json({ status: false, message: "Errore scraping (tutti i metodi falliti)", error: directError.message });
  }
});

// =============================================================================
// AI ENDPOINTS (invariati)
// =============================================================================

// --- ENDPOINT AI PER RICERCA SQUADRE ---
app.get('/api/find-team-info', async (req, res) => {
  const teamName = req.query.teamName;
  if (!teamName) return res.status(400).json({ status: false, message: 'Team name missing' });

  // Token recuperato dalle variabili d'ambiente
  const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
  if (!GITHUB_TOKEN) return res.status(503).json({ status: false, message: 'Ricerca AI non configurata sul server' });

  try {
    const response = await axios.post(
      "https://models.inference.ai.azure.com/chat/completions",
      {
        messages: [
          {
            role: "system",
            content: "You are a football expert assistant. Your task is to identify the football team provided by the user. You must return a valid JSON object (and nothing else) with the following fields:\n- \"country\": The country of the team in English (e.g., \"Italy\", \"Spain\").\n- \"teamName\": The official name of the team.\n- \"slug_variants\": An array of strings containing potential URL-friendly slugs for the team. PRIORITIZE short, common names.\n\nHere are REAL examples of slugs from the target site:\n- \"pisa\" (NOT pisa-sporting-club)\n- \"real-madrid\"\n- \"barcelona\"\n- \"espanyol\"\n- \"psv\" (NOT psv-eindhoven)\n- \"benfica\"\n- \"fc-porto\" (Note the prefix here)\n- \"antwerp\"\n- \"dutch-national-team\"\n\nUse these patterns to generate the variants. Include the simplest form (e.g., 'olympiacos') AND common official forms (e.g., 'olympiacos-fc') if unsure.\n\n- \"countrySlug\": A URL-friendly slug for the country.\n\nExample input: \"Olympiakos\"\nExample output: { \"country\": \"Greece\", \"teamName\": \"Olympiacos FC\", \"slug_variants\": [\"olympiakos\", \"olympiacos\", \"olympiacos-fc\", \"olympiacos-piraeus\"], \"countrySlug\": \"greece\" }"
          },
          {
            role: "user",
            content: `Identify the football team: "${teamName}"`
          }
        ],
        model: "gpt-4o",
        temperature: 0.1,
        max_tokens: 150
      },
      {
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${GITHUB_TOKEN}`
        },
        timeout: 30000
      }
    );

    const content = response.data.choices[0].message.content;

    // Tentativo di pulizia se il modello restituisce markdown code blocks
    let jsonStr = content.trim();
    if (jsonStr.startsWith("```json")) {
      jsonStr = jsonStr.replace(/^```json/, "").replace(/```$/, "");
    } else if (jsonStr.startsWith("```")) {
      jsonStr = jsonStr.replace(/^```/, "").replace(/```$/, "");
    }

    const teamData = JSON.parse(jsonStr);

    res.json({
      status: true,
      data: teamData
    });

  } catch (error) {
    console.error("AI API Error:", error.response ? error.response.data : error.message);
    res.status(500).json({ status: false, message: "Errore durante la ricerca AI", error: error.message });
  }
});

// =============================================================================
// FLASHSCORE ENDPOINTS — con Stale-While-Revalidate
// =============================================================================

// --- ENDPOINT FLASHSCORE: Cerca partite recenti ---
app.get('/api/get-matches', async (req, res) => {
  const { country, league, daysBack } = req.query;

  if (!country || !league) {
    return res.status(400).json({
      status: false,
      message: 'Parametri mancanti: country e league sono obbligatori'
    });
  }

  const days = Math.min(365, Math.max(1, parseInt(daysBack, 10) || 365));
  const cacheKey = `matches_${country}_${league}_${days}`;

  console.log(`[FLASHSCORE] Request: ${country}/${league} (last ${days} days)`);

  // Timeout di sicurezza: 90 secondi (solo per MISS, non per cache HIT/STALE)
  const timeout = setTimeout(() => {
    if (!res.headersSent) {
      res.status(504).json({
        status: false,
        message: 'Timeout: lo scraping ha impiegato troppo tempo. Riprova.'
      });
    }
  }, 90000);

  try {
    const { data, cacheStatus } = await staleWhileRevalidate(
      cacheKey,
      async () => {
        const matches = await getRecentMatches({ country, league, daysBack: days });
        return { status: true, matches, count: matches.length };
      },
      { softTTL: 60, hardTTL: 1800 } // 1 min fresh, 30 min stale max — risultati "live" appena finita la partita
    );

    clearTimeout(timeout);
    if (!res.headersSent) {
      console.log(`[FLASHSCORE] Response [${cacheStatus}]: ${data.count || 0} matches`);
      res.set('X-Cache-Status', cacheStatus);
      res.json(data);
    }
  } catch (error) {
    clearTimeout(timeout);
    console.error('[FLASHSCORE] Error:', error.message);
    if (!res.headersSent) {
      res.status(500).json({
        status: false,
        message: error.message || 'Errore durante lo scraping di Flashscore'
      });
    }
  }
});

// --- ENDPOINT FLASHSCORE: Dettagli partita (marcatori) ---
app.get('/api/get-match-details', async (req, res) => {
  const { matchUrl, matchId } = req.query;

  if (!matchUrl && !matchId) {
    return res.status(400).json({
      status: false,
      message: 'Parametro mancante: matchUrl o matchId è obbligatorio'
    });
  }

  const cacheKey = `match_details_${matchId || matchUrl}`;

  console.log(`[FLASHSCORE] Match details request: ${matchId || matchUrl}`);

  const timeout = setTimeout(() => {
    if (!res.headersSent) {
      res.status(504).json({
        status: false,
        message: 'Timeout: il recupero dei dettagli ha impiegato troppo tempo.'
      });
    }
  }, 65000);

  try {
    const { data, cacheStatus } = await staleWhileRevalidate(
      cacheKey,
      async () => {
        const details = await getMatchDetails(matchUrl, matchId);
        return { status: true, ...details };
      },
      { softTTL: 300, hardTTL: 3600 } // 5 min fresh, 1 ora stale (i risultati non cambiano)
    );

    clearTimeout(timeout);
    if (!res.headersSent) {
      console.log(`[FLASHSCORE] Match details [${cacheStatus}]`);
      res.set('X-Cache-Status', cacheStatus);
      res.json(data);
    }
  } catch (error) {
    clearTimeout(timeout);
    console.error('[FLASHSCORE] Match details error:', error.message);
    if (!res.headersSent) {
      res.status(500).json({
        status: false,
        message: error.message || 'Errore durante il recupero dei dettagli partita'
      });
    }
  }
});

// --- ENDPOINT FLASHSCORE: Partite attorno a oggi (risultati + prossimo turno) ---
// La grafica Starting XI serve soprattutto PRIMA della partita: le formazioni
// ufficiali escono ~1h prima del calcio d'inizio, quindi qui servono anche le
// partite non ancora giocate, che /api/get-matches (solo risultati) non copre.
//   GET /api/get-lineup-matches?country=europa&league=champions-league
app.get('/api/get-lineup-matches', async (req, res) => {
  const { country, league } = req.query;
  if (!country || !league) {
    return res.status(400).json({ status: false, message: 'Parametri mancanti: country e league' });
  }

  const cacheKey = `around_now_${country}_${league}`;

  try {
    const { data, cacheStatus } = await staleWhileRevalidate(
      cacheKey,
      async () => {
        const matches = await getMatchesAroundNow({ country, league });
        return { status: true, matches, count: matches.length };
      },
      { softTTL: 120, hardTTL: 1800 } // 2 min fresh: il calendario cambia di rado
    );

    res.set('X-Cache-Status', cacheStatus);
    res.json(data);
  } catch (error) {
    console.error('[FLASHSCORE] Lineup matches error:', error.message);
    res.status(500).json({ status: false, message: error.message || 'Errore nel recupero delle partite' });
  }
});

// --- ENDPOINT FLASHSCORE: Formazioni ufficiali di una partita ---
//   GET /api/get-lineups?matchId=8G3qc5S6
// Restituisce per entrambe le squadre: nome, logo, modulo, titolari con numero
// di maglia, panchina e allenatore.
app.get('/api/get-lineups', async (req, res) => {
  const { matchId, matchUrl } = req.query;
  if (!matchId && !matchUrl) {
    return res.status(400).json({ status: false, message: 'Parametro mancante: matchId' });
  }

  const cacheKey = `lineups_${matchId || matchUrl}`;

  try {
    const { data, cacheStatus } = await staleWhileRevalidate(
      cacheKey,
      async () => {
        const lineups = await getMatchLineups(matchUrl, matchId);
        return { status: true, ...lineups };
      },
      // TTL corto: prima del match le formazioni passano da assenti a probabili
      // a ufficiali, e una risposta stantia mostrerebbe l'undici sbagliato.
      { softTTL: 60, hardTTL: 600 }
    );

    res.set('X-Cache-Status', cacheStatus);
    res.json(data);
  } catch (error) {
    console.error('[FLASHSCORE] Lineups error:', error.message);
    res.status(500).json({ status: false, message: error.message || 'Errore nel recupero delle formazioni' });
  }
});

// --- ENDPOINT FLASHSCORE: Tutte le classifiche in una sola risposta ---
// Le fasi (regular season, playoff scudetto/Europa, playout, league phase di
// coppa) sono stage Flashscore distinti: un solo round-trip client -> server le
// restituisce tutte, così cambiare variante nel canvas non costa altre fetch.
//   GET /api/standings/all?country=greece[&season=2025-2026]
//   -> { success, data: { regular, scudetto, europa, retrocessione, coppa }, meta }
app.get('/api/standings/all', async (req, res) => {
  const { country = 'greece' } = req.query;
  // Lo slug stagione finisce dentro un URL Flashscore: accetta solo 'AAAA-AAAA'.
  const season = /^[0-9]{4}-[0-9]{4}$/.test(req.query.season || '') ? req.query.season : null;
  const cacheKey = `standings_bundle_${country}_${season || 'current'}`;

  try {
    const { data, cacheStatus } = await staleWhileRevalidate(
      cacheKey,
      async () => {
        const bundle = await getStandingsBundle({ country, season });
        return { success: true, ...bundle };
      },
      { softTTL: 300, hardTTL: 1800 } // 5 min fresh, 30 min stale
    );

    const counts = Object.entries(data.data || {}).map(([k, v]) => `${k}:${v.length}`).join(' ');
    console.log(`[FLASHSCORE] Standings bundle [${cacheStatus}]: ${counts}`);
    res.set('X-Cache-Status', cacheStatus);
    res.json(data);
  } catch (error) {
    console.error('[FLASHSCORE] Standings bundle error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- ENDPOINT FLASHSCORE: Classifica ---
app.get('/api/standings', async (req, res) => {
  const { country = 'greece', league = 'super-league', fast } = req.query;
  const isFast = fast === '1' || fast === 'true';
  const cacheKey = `standings_${country}_${league}`;

  console.log(`[FLASHSCORE] Standings request: ${country}/${league}${isFast ? ' (fast)' : ''}`);

  try {
    const { data, cacheStatus } = await staleWhileRevalidate(
      cacheKey,
      async () => {
        const standings = await getStandings({ country, league, fast: isFast });
        return { success: true, data: standings };
      },
      { softTTL: 300, hardTTL: 1800 } // 5 min fresh, 30 min stale
    );

    console.log(`[FLASHSCORE] Standings [${cacheStatus}]: ${data.data?.length || 0} teams`);
    res.set('X-Cache-Status', cacheStatus);
    res.json(data);
  } catch (error) {
    console.error(`[FLASHSCORE] Standings error:`, error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================================================
// AI BIO ENDPOINT (invariato)
// =============================================================================

app.post('/api/generate-bio', async (req, res) => {
  const { inputText } = req.body;

  if (!inputText) {
    return res.status(400).json({ status: false, message: 'Testo mancante' });
  }

  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    return res.status(500).json({ status: false, message: 'GITHUB_TOKEN mancante nel server. Controlla il file .env' });
  }

  try {
    // Importa dinamicamente le librerie Azure per compatibilità
    const { default: ModelClient, isUnexpected } = await import("@azure-rest/ai-inference");
    const { AzureKeyCredential } = await import("@azure/core-auth");

    const client = ModelClient(
      "https://models.github.ai/inference",
      new AzureKeyCredential(token)
    );

    const response = await client.path("/chat/completions").post({
      body: {
        messages: [
          {
            role: 'system',
            content: `
Obiettivo: Generare una **bio Instagram accattivante e dinamica**, adatta ad una pagina Instagram giornalistica che parla del calcio greco, a partire da un testo iniziale, che può essere scritto in greco ma deve essere **tradotto e adattato in italiano**.

### Struttura della Bio
1. **Titolo di grande impatto**, scritto in **grassetto maiuscolo Unicode**, per un effetto visivo ottimale sui social.
2. **Testo breve e diretto**, con frasi concise, ritmo vivace e scorrevolezza.
3. **Inserimento strategico di emoji** per sottolineare emozioni, concetti chiave e aggiungere personalità.
4. **Organizzazione in sezioni**, quando utile, per presentare risultati, numeri importanti o momenti chiave.
5. **Domanda finale**, inerente al contenuto della bio, progettata per invitare il pubblico all'interazione.

### Specifiche
- Il testo iniziale può essere in greco, ma la bio deve essere **scritta esclusivamente in italiano**.
- Preferire un linguaggio semplice, **diretto e di forte impatto**, evitando periodi lunghi o complessi.

Ecco degli esempi di bio:
1. "💚⚽ 𝗜𝗢𝗔𝗡𝗡𝗜𝗗𝗜𝗦 𝗥𝗔𝗚𝗚𝗜𝗨𝗡𝗚𝗘 𝗜 𝟱𝟬 𝗚𝗢𝗟 𝗖𝗢𝗡 𝗜𝗟 𝗧𝗥𝗜𝗙𝗢𝗚𝗟𝗜𝗢, 𝗠𝗔 𝗡𝗢𝗡 𝗕𝗔𝗦𝗧𝗔!

Il Panathinaikos saluta la UEFA Conference League dopo una serata sfortunata al Franchi.

Nonostante l'uscita di scena, i biancoverdi hanno lottato fino all'ultimo, sfiorando il secondo gol in un secondo tempo dominato per intensità e carattere."

2. "🔥 𝗟𝗢𝗧𝗧𝗔 𝗦𝗖𝗨𝗗𝗘𝗧𝗧𝗢: 𝗥𝗜𝗦𝗨𝗟𝗧𝗔𝗧𝗜 𝗖𝗛𝗘 𝗖𝗔𝗠𝗕𝗜𝗔𝗡𝗢 𝗚𝗟𝗜 𝗘𝗤𝗨𝗜𝗟𝗜𝗕𝗥𝗜 𝗜𝗡 𝗚𝗥𝗘𝗖𝗜𝗔! 🇬🇷💥

🟡⚫ AEK travolgente: cinquina e -2 dall'Olympiacos!
Con una prestazione dominante, l'AEK spazza via l'avversario con un netto 5-0 nell'OPAP Arena a porte chiuse. Marcial e Ljubičić sugli scudi, regalando una vittoria che avvicina i gialloneri alla vetta, ora distante solo due punti.

🟡⚫ L'Aris frena il Panathinaikos con una difesa perfetta!
Il Panathinaikos cade sotto i colpi dell'Aris, che con una prestazione solida e organizzata mantiene il -3 dal PAOK.
❌☘️ Prima sconfitta in campionato per la squadra di Vitoria, che resta a -5 dalla vetta sprecando un'occasione d'oro per ridurre il distacco dall'Olympiacos.

💥 Asteras sorprende l'Olympiacos e lo blocca al Pireo!
I biancorossi non riescono a sfondare nonostante le tante occasioni nel finale e vedono sfumare tre punti importanti nella corsa al titolo.

⚪️⚫ PAOK straripante, travolto l'OFI!
Con una partenza lampo, il PAOK chiude la partita già nei primi 30 minuti e si impone con autorità sull'OFI.
😲 Samatta ritrova la via del gol dopo 454 giorni e firma una doppietta.
I bianconeri si portano a -3 da AEK e Panathinaikos e a -7 dall'Olympiacos, ma con una partita in più.

🔥 La corsa al titolo è apertissima: chi riuscirà a spuntarla? 🤔"

3. "🌟🇬🇷 𝑺𝑻𝑬𝑭𝑨𝑵𝑶𝑺 𝑻𝒁𝑰𝑴𝑨𝑺 𝑨𝑷𝑷𝑹𝑶𝑫𝑨 𝑰𝑵 𝑷𝑹𝑬𝑴𝑰𝑬𝑹 𝑳𝑬𝑨𝑮𝑼𝑬! 🇬🇷🌟

Nel giorno della chiusura del mercato, uno dei talenti emergenti della Grecia, Stefanos Tzimas (19), ha firmato ufficialmente con il Brighton & Hove Albion per una cifra totale di circa 25 milioni di euro.

💰 Affare d'oro per il PAOK!
L'ex club di Tzimas, il PAOK Salonicco, incasserà circa 22 milioni di euro, grazie alla precedente vendita del giocatore al Norimberga per 18 milioni di euro, più un profitto del 15% su una futura cessione, come stabilito dal contratto con il club tedesco.

🔄 Ultimi mesi in Germania, poi la Premier!
Tzimas terminerà la stagione in prestito al Norimberga, prima di approdare definitivamente in Premier League con il Brighton all'inizio della prossima stagione.

🔥 Un nuovo talento greco pronto a brillare in Inghilterra! 🔥"
          `
          },
          {
            role: 'user',
            content: `Testo di partenza: ${inputText}`
          }
        ],
        model: "gpt-4o",
        temperature: 0.75,
        max_tokens: 4096,
        top_p: 1
      }
    });

    if (isUnexpected(response)) {
      throw new Error(response.body.error.message || JSON.stringify(response.body.error));
    }

    const bio = response.body.choices[0].message.content;
    res.json({ status: true, bio });

  } catch (error) {
    console.error("AI Bio Error:", error);
    res.status(500).json({
      status: false,
      message: "Errore durante la generazione della bio",
      error: error.message
    });
  }
});

// =============================================================================
// LOGOS ENDPOINT (invariato)
// =============================================================================

// Lista delle squadre greche locali e nazionali per ricerca istantanea
const LOCAL_TEAMS = [
  // Super League
  { name: "AEK Athens", logoUrl: "/loghi/SuperLeague/aek.png" },
  { name: "AEL Larissa", logoUrl: "/loghi/SuperLeague/ael.png" },
  { name: "Aris Thessaloniki", logoUrl: "/loghi/SuperLeague/aris.png" },
  { name: "Asteras Tripolis", logoUrl: "/loghi/SuperLeague/asteras.png" },
  { name: "Atromitos", logoUrl: "/loghi/SuperLeague/atromitos.png" },
  { name: "Kifisia", logoUrl: "/loghi/SuperLeague/kifisia.png" },
  { name: "Levadiakos", logoUrl: "/loghi/SuperLeague/levadiakos.png" },
  { name: "OFI Crete", logoUrl: "/loghi/SuperLeague/ofi.png" },
  { name: "Olympiakos", logoUrl: "/loghi/SuperLeague/olympiakos.png" },
  { name: "Panathinaikos", logoUrl: "/loghi/SuperLeague/panathinaikos.png" },
  { name: "Panetolikos", logoUrl: "/loghi/SuperLeague/panetolikos.png" },
  { name: "Panserraikos", logoUrl: "/loghi/SuperLeague/panseraikos.png" },
  { name: "PAOK", logoUrl: "/loghi/SuperLeague/paok.png" },
  { name: "Volos", logoUrl: "/loghi/SuperLeague/volos.png" },
  // Super League 2
  { name: "Chrisoupolis", logoUrl: "/loghi/SuperLeague2/chrisoupolis.png" },
  { name: "Egaleo", logoUrl: "/loghi/SuperLeague2/egaleo.png" },
  { name: "Giannina", logoUrl: "/loghi/SuperLeague2/giannina.png" },
  { name: "Hellas Syrou", logoUrl: "/loghi/SuperLeague2/hellas_syrou.png" },
  { name: "Ilioupoli", logoUrl: "/loghi/SuperLeague2/ilioupoli.png" },
  { name: "Iraklis", logoUrl: "/loghi/SuperLeague2/iraklis.png" },
  { name: "Kalamata", logoUrl: "/loghi/SuperLeague2/kalamata.png" },
  { name: "Kallithea", logoUrl: "/loghi/SuperLeague2/kallithea.png" },
  { name: "Kampaniakos", logoUrl: "/loghi/SuperLeague2/kampaniakos.png" },
  { name: "Karditsa", logoUrl: "/loghi/SuperLeague2/karditsa.png" },
  { name: "Kavala", logoUrl: "/loghi/SuperLeague2/kavala.png" },
  { name: "Marko", logoUrl: "/loghi/SuperLeague2/marko.png" },
  { name: "Niki Volou", logoUrl: "/loghi/SuperLeague2/niki_volou.png" },
  { name: "Panionios", logoUrl: "/loghi/SuperLeague2/panionios.png" },
  // Gamma Ethniki
  { name: "Aris Petroupolis", logoUrl: "/loghi/GammaEthniki/aris_petroupolis.png" },
  { name: "Doxa Dramas", logoUrl: "/loghi/GammaEthniki/doxa_dramas.png" },
  { name: "Elassona", logoUrl: "/loghi/GammaEthniki/elassona.png" },
  { name: "Ethnikos Pireas", logoUrl: "/loghi/GammaEthniki/ethnikos_pireas.png" },
  { name: "Ionikos", logoUrl: "/loghi/GammaEthniki/ionikos.png" },
  { name: "Kalamaria", logoUrl: "/loghi/GammaEthniki/Kalamaria.png" },
  { name: "Lamia", logoUrl: "/loghi/GammaEthniki/lamia.png" },
  { name: "Panahaiki", logoUrl: "/loghi/GammaEthniki/panahaiki.png" },
  { name: "Panthrakikos", logoUrl: "/loghi/GammaEthniki/panthrakikos.png" },
  { name: "Pirgos", logoUrl: "/loghi/GammaEthniki/pirgos.png" },
  { name: "Trikala", logoUrl: "/loghi/GammaEthniki/trikala.png" },
  { name: "Zakhintos", logoUrl: "/loghi/GammaEthniki/zakhintos.png" },
  // Nazionali / Altri
  { name: "Grecia", logoUrl: "/loghi/grecia.png" }
];

const logoSearch = createLogoSearch({ localTeams: LOCAL_TEAMS });
app.get('/api/search-logos', async (req, res) => {
  const query = (req.query.q || '').trim();
  if (query.length < 2) return res.json({ status: true, results: [] });
  if (query.length > 100) return res.status(400).json({ status: false, message: 'Ricerca troppo lunga' });
  try {
    const { data, cacheStatus } = await logoSearch.search(query);
    res.set('X-Cache-Status', cacheStatus);
    res.json(data);
  } catch (error) {
    console.warn('[LOGOS] Provider non disponibile:', error.message);
    res.status(error.localResults?.length ? 200 : 503).json({
      status: true, degraded: true, results: error.localResults || [],
      message: 'Ricerca web temporaneamente non disponibile. Riprova tra poco.',
    });
  }
});

// =============================================================================
// ENDPOINT: Ricerca Competizioni/Leghe (per tabellino "general")
// L'utente cerca un paese (es. "portogallo") e riceve tutte le leghe di
// quel paese con il relativo logo, da posizionare al centro del tabellino.
// =============================================================================

// Mappa nomi paese in italiano -> inglese (come richiesto da TheSportsDB).
// Le chiavi sono in minuscolo. Sono incluse anche varianti inglesi comuni
// così l'utente può cercare in entrambe le lingue.
const COUNTRY_IT_TO_EN = {
  'italia': 'Italy', 'italy': 'Italy',
  'inghilterra': 'England', 'england': 'England',
  'regno unito': 'England', 'gran bretagna': 'England',
  'spagna': 'Spain', 'spain': 'Spain',
  'germania': 'Germany', 'germany': 'Germany',
  'francia': 'France', 'france': 'France',
  'portogallo': 'Portugal', 'portugal': 'Portugal',
  'olanda': 'Netherlands', 'paesi bassi': 'Netherlands', 'netherlands': 'Netherlands', 'holland': 'Netherlands',
  'belgio': 'Belgium', 'belgium': 'Belgium',
  'grecia': 'Greece', 'greece': 'Greece',
  'turchia': 'Turkey', 'turkey': 'Turkey',
  'scozia': 'Scotland', 'scotland': 'Scotland',
  'russia': 'Russia',
  'ucraina': 'Ukraine', 'ukraine': 'Ukraine',
  'croazia': 'Croatia', 'croatia': 'Croatia',
  'serbia': 'Serbia',
  'svizzera': 'Switzerland', 'switzerland': 'Switzerland',
  'austria': 'Austria',
  'polonia': 'Poland', 'poland': 'Poland',
  'repubblica ceca': 'Czech Republic', 'cechia': 'Czech Republic', 'czech republic': 'Czech Republic',
  'danimarca': 'Denmark', 'denmark': 'Denmark',
  'svezia': 'Sweden', 'sweden': 'Sweden',
  'norvegia': 'Norway', 'norway': 'Norway',
  'finlandia': 'Finland', 'finland': 'Finland',
  'irlanda': 'Ireland', 'ireland': 'Ireland',
  'galles': 'Wales', 'wales': 'Wales',
  'romania': 'Romania',
  'bulgaria': 'Bulgaria',
  'ungheria': 'Hungary', 'hungary': 'Hungary',
  'brasile': 'Brazil', 'brazil': 'Brazil',
  'argentina': 'Argentina',
  'uruguay': 'Uruguay',
  'cile': 'Chile', 'chile': 'Chile',
  'colombia': 'Colombia',
  'messico': 'Mexico', 'mexico': 'Mexico',
  'stati uniti': 'USA', 'usa': 'USA', 'america': 'USA',
  'canada': 'Canada',
  'giappone': 'Japan', 'japan': 'Japan',
  'corea del sud': 'South Korea', 'south korea': 'South Korea', 'corea': 'South Korea',
  'cina': 'China', 'china': 'China',
  'arabia saudita': 'Saudi Arabia', 'saudi arabia': 'Saudi Arabia',
  'qatar': 'Qatar',
  'emirati arabi uniti': 'United Arab Emirates', 'emirati': 'United Arab Emirates', 'uae': 'United Arab Emirates',
  'australia': 'Australia',
  'egitto': 'Egypt', 'egypt': 'Egypt',
  'marocco': 'Morocco', 'morocco': 'Morocco',
  'tunisia': 'Tunisia',
  'algeria': 'Algeria',
  'sudafrica': 'South Africa', 'sud africa': 'South Africa', 'south africa': 'South Africa',
  'nigeria': 'Nigeria'
};

function resolveCountryName(query) {
  const q = query.toLowerCase().trim();
  if (COUNTRY_IT_TO_EN[q]) return COUNTRY_IT_TO_EN[q];
  // Match parziale: "portog" -> Portogallo
  for (const [key, value] of Object.entries(COUNTRY_IT_TO_EN)) {
    if (key.startsWith(q) || q.startsWith(key)) return value;
  }
  return null;
}

// Catalogo curato delle competizioni principali (nome + paese + logo).
// La API gratuita di TheSportsDB nasconde i campionati di vertice dagli
// endpoint "lista leghe" (restituisce solo le divisioni minori), perciò i
// campionati importanti sono elencati qui con il badge ufficiale del CDN.
// `country` usa la stessa forma inglese prodotta da resolveCountryName().
// Le competizioni internazionali hanno country: null e vengono trovate per
// nome/alias (es. "champions", "mondiale", "europei").
const CDN = 'https://r2.thesportsdb.com/images/media/league/badge';
const MAJOR_LEAGUES = [
  // --- Campionati nazionali (ordine: massima serie -> serie inferiori -> coppa) ---
  { name: 'Premier League', country: 'England', logoUrl: `${CDN}/gasy9d1737743125.png` },
  { name: 'Championship', country: 'England', logoUrl: `${CDN}/ty5a681688770169.png` },
  { name: 'League One', country: 'England', logoUrl: `${CDN}/afedb31688770443.png` },
  { name: 'League Two', country: 'England', logoUrl: `${CDN}/jmb3ms1688770451.png` },
  { name: 'FA Cup', country: 'England', logoUrl: `${CDN}/vk7isd1598802862.png` },
  { name: 'Scottish Premiership', country: 'Scotland', logoUrl: `${CDN}/72d3zc1688333496.png` },
  { name: 'Bundesliga', country: 'Germany', logoUrl: `${CDN}/teqh1b1679952008.png` },
  { name: '2. Bundesliga', country: 'Germany', logoUrl: `${CDN}/hl40981534764789.png` },
  { name: 'DFB-Pokal', country: 'Germany', logoUrl: `${CDN}/tlczpm1780941454.png` },
  { name: 'Serie A', country: 'Italy', logoUrl: `${CDN}/67q3q21679951383.png` },
  { name: 'Serie B', country: 'Italy', logoUrl: `${CDN}/uf5kph1598011132.png` },
  { name: 'Ligue 1', country: 'France', logoUrl: `${CDN}/9f7z9d1742983155.png` },
  { name: 'Ligue 2', country: 'France', logoUrl: `${CDN}/aofb771742983333.png` },
  { name: 'La Liga', country: 'Spain', logoUrl: `${CDN}/ja4it51687628717.png` },
  { name: 'La Liga 2', country: 'Spain', logoUrl: `${CDN}/r7u6821688425700.png` },
  { name: 'Supercopa de España', country: 'Spain', logoUrl: `${CDN}/sp4q7d1641378531.png` },
  { name: 'Super League 1', country: 'Greece', logoUrl: `${CDN}/sni7f51782459204.png` },
  { name: 'Eredivisie', country: 'Netherlands', logoUrl: `${CDN}/5cdsu21725984946.png` },
  { name: 'Pro League', country: 'Belgium', logoUrl: `${CDN}/mjit7n1593634474.png` },
  { name: 'Süper Lig', country: 'Turkey', logoUrl: 'https://www.thesportsdb.com/images/media/league/badge/dikktz1785779891.png' },
  { name: 'Superliga', country: 'Denmark', logoUrl: `${CDN}/28uq381687624585.png` },
  { name: 'Primeira Liga', country: 'Portugal', logoUrl: 'https://www.thesportsdb.com/images/media/league/badge/3tgdke1782689102.png' },
  { name: 'MLS', country: 'USA', logoUrl: `${CDN}/dqo6r91549878326.png` },
  { name: 'NWSL', country: 'USA', logoUrl: `${CDN}/ucoihf1770674182.png` },
  { name: 'Allsvenskan', country: 'Sweden', logoUrl: `${CDN}/denok11707459183.png` },
  { name: 'Liga MX', country: 'Mexico', logoUrl: `${CDN}/mav5rx1686157960.png` },
  { name: 'Brasileirão Serie A', country: 'Brazil', logoUrl: `${CDN}/lywv7t1766787179.png` },
  { name: 'Primera División', country: 'Argentina', logoUrl: `${CDN}/rk9xhx1768238251.png` },
  { name: 'Premjer-Liha (Ucraina)', country: 'Ukraine', logoUrl: `${CDN}/qprvpy1471773025.png` },
  { name: 'Premier League (Russia)', country: 'Russia', logoUrl: `${CDN}/d4yp7g1690178551.png` },
  { name: 'A-League', country: 'Australia', logoUrl: `${CDN}/2u78lm1638459575.png` },
  { name: 'Eliteserien', country: 'Norway', logoUrl: `${CDN}/owo80l1512822583.png` },
  { name: '1. Divisjon', country: 'Norway', logoUrl: `${CDN}/cgyfwu1512823098.png` },
  { name: 'Chinese Super League', country: 'China', logoUrl: `${CDN}/3s59ux1760652414.png` },
  // --- Competizioni internazionali (ricercabili per nome/alias) ---
  { name: 'UEFA Champions League', country: null, logoUrl: `${CDN}/facv1u1742998896.png`, aliases: ['champions', 'champions league', 'coppa dei campioni', 'ucl'] },
  { name: 'UEFA Europa League', country: null, logoUrl: `${CDN}/mlsr7d1718774547.png`, aliases: ['europa', 'europa league', 'uel'] },
  { name: 'UEFA Conference League', country: null, logoUrl: `${CDN}/ymfo5j1718775759.png`, aliases: ['conference', 'conference league'] },
  { name: 'UEFA Super Cup', country: null, logoUrl: `${CDN}/1eimvx1551123834.png`, aliases: ['supercoppa', 'super cup', 'supercoppa europea'] },
  { name: 'Europei UEFA', country: null, logoUrl: `${CDN}/bivzlu1635869135.png`, aliases: ['euro', 'europei', 'european championship', 'campionato europeo'] },
  { name: 'Coppa del Mondo FIFA', country: null, logoUrl: `${CDN}/e7er5g1696521789.png`, aliases: ['mondiale', 'mondiali', 'world cup', 'coppa del mondo'] },
  { name: 'Copa América', country: null, logoUrl: `${CDN}/n78hen1718080720.png`, aliases: ['copa america', 'coppa america'] }
];

app.get('/api/search-competitions', async (req, res) => {
  const query = req.query.q;
  if (!query || query.trim().length < 2) {
    return res.json({ status: true, results: [] });
  }
  if (query.length > 100) return res.status(400).json({ status: false, message: 'Ricerca troppo lunga' });

  const q = query.toLowerCase().trim();
  const country = resolveCountryName(query);

  const cacheKey = `competitions_${q}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    console.log(`[CACHE] Restituite competizioni per: "${q}"`);
    return res.json({ status: true, results: cached });
  }

  console.log(`[COMPETITIONS] Ricerca "${query}" (paese risolto: ${country || 'nessuno'})`);

  const seen = new Set();
  const results = [];
  const push = (item) => {
    if (!item || !item.logoUrl) return;
    const key = item.name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ name: item.name, logoUrl: item.logoUrl, logo_url: item.logoUrl });
  };

  // 1. Campionati curati del paese cercato (in ordine di importanza)
  if (country) {
    for (const lg of MAJOR_LEAGUES) {
      if (lg.country === country) push(lg);
    }
  }

  // 2. Match per nome/alias (top league dirette + competizioni internazionali)
  for (const lg of MAJOR_LEAGUES) {
    const nameMatch = lg.name.toLowerCase().includes(q);
    const aliasMatch = (lg.aliases || []).some(a => a.includes(q) || q.includes(a));
    if (nameMatch || aliasMatch) push(lg);
  }

  // 3. Divisioni minori dal vivo (best-effort): la API gratuita restituisce
  //    solo queste per il paese, utili come complemento ai curati.
  if (country && results.length === 0) {
    const key = encodeURIComponent(process.env.THESPORTSDB_API_KEY || '123');
    const apiUrl = `https://www.thesportsdb.com/api/v1/json/${key}/search_all_leagues.php?c=${encodeURIComponent(country)}&s=Soccer`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await axios.get(apiUrl, { signal: controller.signal, timeout: 5000 });
      clearTimeout(timeoutId);
      const leagues = (response.data && response.data.countries) ? response.data.countries : [];
      for (const l of leagues) {
        push({ name: l.strLeague, logoUrl: l.strBadge || l.strLogo || null });
      }
    } catch (error) {
      clearTimeout(timeoutId);
      console.warn(`[COMPETITIONS] Divisioni minori non disponibili per "${country}":`, error.message);
    }
  }

  const finalResults = results.slice(0, 15);
  // Cache lunga se abbiamo trovato qualcosa, breve altrimenti
  cache.set(cacheKey, finalResults, finalResults.length > 0 ? 86400 : 300);

  return res.json({ status: true, results: finalResults });
});

// =============================================================================
// SERVER START
// =============================================================================

const PORT = process.env.PORT || 5000;
if (require.main === module) app.listen(PORT, () => {
  console.log(`Server aggiornato running on port ${PORT}`);
  // Pre-riscalda Chromium per i percorsi che ancora lo richiedono
  // (classifiche, fallback scraping). Disattivabile con FLASHSCORE_NO_PREWARM=1.
  if (process.env.FLASHSCORE_PREWARM === '1') {
    prewarmBrowser();
  }
});

module.exports = app;
