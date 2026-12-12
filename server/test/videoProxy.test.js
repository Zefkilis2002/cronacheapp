const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const { createVideoProxy } = require('../lib/videoProxy');
const { normalizeMedia } = require('../execution/instagram');
const app = require('../server');

let upstream;
let upstreamBase;
let proxy;
let proxyBase;
let mainServer;
let mainBase;
const SIZE = 3 * 1024 * 1024;
const body = Buffer.alloc(SIZE, 7);

before(async () => {
  upstream = http.createServer((req, res) => {
    if (req.url === '/image') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end('x'); }
    if (req.url === '/expired') { res.writeHead(403); return res.end(); }
    if (req.url === '/nolength') {
      res.writeHead(200, { 'Content-Type': 'video/mp4' });
      let sent = 0;
      const push = () => {
        while (sent < SIZE) {
          sent += 65536;
          if (!res.write(Buffer.alloc(65536, 1))) return res.once('drain', push);
        }
        return res.end();
      };
      return push();
    }
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
    if (range) {
      const start = Number(range[1]);
      const end = range[2] ? Number(range[2]) : SIZE - 1;
      res.writeHead(206, { 'Content-Type': 'video/mp4', 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${SIZE}` });
      return res.end(body.subarray(start, end + 1));
    }
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': SIZE });
    return res.end(body);
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  upstreamBase = `http://127.0.0.1:${upstream.address().port}`;

  const testApp = express();
  testApp.get('/proxy-video', createVideoProxy({ validate: () => ({ valid: true }), checkRedirect: () => {}, maxBytes: 2 * 1024 * 1024 }));
  testApp.get('/big', createVideoProxy({ validate: () => ({ valid: true }), checkRedirect: () => {}, maxBytes: 8 * 1024 * 1024 }));
  await new Promise(resolve => { proxy = testApp.listen(0, '127.0.0.1', resolve); });
  proxyBase = `http://127.0.0.1:${proxy.address().port}`;

  await new Promise(resolve => { mainServer = app.listen(0, '127.0.0.1', resolve); });
  mainBase = `http://127.0.0.1:${mainServer.address().port}`;
});

after(async () => {
  await new Promise(resolve => upstream.close(resolve));
  await new Promise(resolve => proxy.close(resolve));
  await new Promise(resolve => mainServer.close(resolve));
});

const via = (path, target, init) => fetch(`${proxyBase}${path}?url=${encodeURIComponent(upstreamBase + target)}`, init);

test('il video passa in streaming con lunghezza e tipo', async () => {
  const res = await via('/big', '/video.mp4');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'video/mp4');
  assert.equal(res.headers.get('content-length'), String(SIZE));
  assert.match(res.headers.get('access-control-expose-headers'), /Content-Length/);
  assert.equal((await res.arrayBuffer()).byteLength, SIZE);
});

test('le richieste Range vengono inoltrate (serve per lo scorrimento del video)', async () => {
  const res = await via('/big', '/video.mp4', { headers: { Range: 'bytes=10-19' } });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), `bytes 10-19/${SIZE}`);
  assert.equal((await res.arrayBuffer()).byteLength, 10);
});

test('oltre il limite di peso il video viene rifiutato', async () => {
  const res = await via('/proxy-video', '/video.mp4');
  assert.equal(res.status, 413);
});

test('senza Content-Length il trasferimento si interrompe al limite', async () => {
  const res = await via('/proxy-video', '/nolength');
  assert.equal(res.status, 200);
  await assert.rejects(res.arrayBuffer());
});

test('una risorsa che non è un video viene rifiutata', async () => {
  const res = await via('/proxy-video', '/image');
  assert.equal(res.status, 502);
});

test('un link scaduto dà un messaggio chiaro', async () => {
  const res = await via('/proxy-video', '/expired');
  assert.equal(res.status, 410);
  assert.match((await res.json()).message, /scaduto/);
});

test('sul server vero solo i domini di Instagram sono ammessi', async () => {
  for (const url of ['http://127.0.0.1/private.mp4', 'file:///etc/passwd', 'https://example.com/v.mp4']) {
    const res = await fetch(`${mainBase}/proxy-video?url=${encodeURIComponent(url)}`);
    assert.ok([400, 403].includes(res.status), url);
  }
  const missing = await fetch(`${mainBase}/proxy-video`);
  assert.equal(missing.status, 400);
});

test('i post video della pagina embed riportano l’URL del file', () => {
  const { items } = normalizeMedia({
    is_video: true, display_url: 'https://scontent.cdninstagram.com/cover.jpg', video_url: 'https://scontent.cdninstagram.com/v.mp4',
    dimensions: { width: 1080, height: 1920 }, video_duration: 14.5,
  });
  assert.equal(items[0].isVideo, true);
  assert.equal(items[0].videoUrl, 'https://scontent.cdninstagram.com/v.mp4');
  assert.equal(items[0].videoDuration, 14.5);
  assert.equal(items[0].url, 'https://scontent.cdninstagram.com/cover.jpg');

  const carousel = normalizeMedia({ edge_sidecar_to_children: { edges: [
    { node: { display_url: 'https://a.cdninstagram.com/1.jpg' } },
    { node: { is_video: true, display_url: 'https://a.cdninstagram.com/2.jpg', video_versions: [{ url: 'https://a.cdninstagram.com/small.mp4', width: 480, height: 854 }, { url: 'https://a.cdninstagram.com/big.mp4', width: 1080, height: 1920 }] } },
  ] } });
  assert.equal(carousel.items[0].videoUrl, null);
  assert.equal(carousel.items[1].videoUrl, 'https://a.cdninstagram.com/big.mp4');
});
