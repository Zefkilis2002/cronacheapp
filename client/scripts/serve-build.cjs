// Serve la build di produzione con fallback SPA, come Firebase Hosting.
//   node client/scripts/serve-build.cjs [cartella] [porta]
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.resolve(process.argv[2] || path.join(__dirname, '..', 'build'));
const port = Number(process.argv[3] || process.env.PORT || 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.otf': 'font/otf', '.ttf': 'font/ttf', '.wasm': 'application/wasm',
};

http.createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  let file = path.join(root, pathname);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
  const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const headers = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' };
  if (pathname.startsWith('/static/')) headers['Cache-Control'] = 'public, max-age=31536000, immutable';
  const compress = /text|javascript|json|svg/.test(type) && /gzip/.test(request.headers['accept-encoding'] || '');
  if (compress) headers['Content-Encoding'] = 'gzip';
  response.writeHead(200, headers);
  const stream = fs.createReadStream(file);
  (compress ? stream.pipe(zlib.createGzip()) : stream).pipe(response);
}).listen(port, () => console.log(`Build servita su http://localhost:${port}`));
