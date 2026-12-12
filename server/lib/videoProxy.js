// Proxy dei video di Instagram (reel e post video) per il browser, che non
// può scaricarli direttamente dal CDN per via del CORS.
// Il file passa in streaming (pipe con contropressione): il server non lo
// tiene mai tutto in memoria, importante sul piano gratuito di Render.
const axios = require('axios');
const { validateRemoteUrl, validateRedirect } = require('./remoteUrl');

const VIDEO_DOMAINS = ['cdninstagram.com', 'fbcdn.net', 'instagram.com'];
const MAX_VIDEO_BYTES = 300 * 1024 * 1024;
const RANGE = /^bytes=\d*-\d*$/;

function createVideoProxy({
  http = axios,
  validate = url => validateRemoteUrl(url, VIDEO_DOMAINS),
  checkRedirect = options => validateRedirect(options, VIDEO_DOMAINS),
  maxBytes = MAX_VIDEO_BYTES,
} = {}) {
  return async function proxyVideo(req, res) {
    const url = req.query.url;
    if (typeof url !== 'string' || !url || url.length > 4096) return res.status(400).json({ status: false, message: 'URL mancante o non valido' });
    const validation = validate(url);
    if (!validation.valid) return res.status(validation.status).json({ status: false, message: validation.message });

    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
      Accept: 'video/mp4,video/*;q=0.9,*/*;q=0.5',
      Referer: 'https://www.instagram.com/',
    };
    if (typeof req.headers.range === 'string' && RANGE.test(req.headers.range)) headers.Range = req.headers.range;

    const controller = new AbortController();
    res.on('close', () => controller.abort());
    let upstream;
    try {
      upstream = await http.get(url, {
        responseType: 'stream',
        timeout: 20000,
        maxRedirects: 3,
        beforeRedirect: options => checkRedirect(options),
        headers,
        signal: controller.signal,
        validateStatus: status => status === 200 || status === 206,
        decompress: false,
      });
    } catch (error) {
      if (res.headersSent || controller.signal.aborted) return undefined;
      const status = error.response?.status;
      error.response?.data?.destroy?.();
      if (status === 403 || status === 410) return res.status(410).json({ status: false, message: 'Il link del video è scaduto: ricarica il post da Instagram e riprova.' });
      return res.status(502).json({ status: false, message: 'Video non scaricabile da Instagram in questo momento.' });
    }

    const stream = upstream.data;
    const type = String(upstream.headers['content-type'] || '').toLowerCase();
    if (!type.startsWith('video/')) {
      stream.destroy();
      return res.status(502).json({ status: false, message: 'La risorsa non è un video.' });
    }
    const length = Number(upstream.headers['content-length']);
    if (Number.isFinite(length) && length > maxBytes && upstream.status === 200) {
      stream.destroy();
      return res.status(413).json({ status: false, message: `Il video supera il limite di ${Math.round(maxBytes / 1048576)} MB.` });
    }

    res.status(upstream.status);
    res.set({
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=3600',
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Expose-Headers': 'Content-Length, Content-Range',
    });
    if (Number.isFinite(length)) res.set('Content-Length', String(length));
    if (upstream.headers['content-range']) res.set('Content-Range', upstream.headers['content-range']);

    // Limite anche senza Content-Length affidabile: si contano i byte.
    let received = 0;
    stream.on('data', chunk => {
      received += chunk.length;
      if (received > maxBytes) {
        stream.destroy();
        res.destroy();
      }
    });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
    return undefined;
  };
}

module.exports = { createVideoProxy, VIDEO_DOMAINS, MAX_VIDEO_BYTES };
