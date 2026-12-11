#!/usr/bin/env node
// Genera public/esempi/index.html da public/esempi/esempi.json.
// La pagina è HTML statico: si legge anche senza JavaScript, quindi
// la consultano allo stesso modo le persone e gli assistenti AI.
// Uso: node client/scripts/build-esempi.cjs
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'public', 'esempi');
const doc = JSON.parse(fs.readFileSync(path.join(dir, 'esempi.json'), 'utf8'));

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const lines = rows => `<pre class="txt">${esc(rows.join('\n'))}</pre>`;

const example = (tipo, item, n) => {
  const id = `${tipo.id}-${n}`;
  const images = item.immagini.map((src, i) => `<a href="${esc(src)}"><img src="${esc(src)}" loading="lazy" width="270" height="338" alt="${esc(`${tipo.titolo}, esempio ${n}${item.immagini.length > 1 ? `, slide ${i + 1}` : ''}`)}"></a>`).join('');
  const parts = [`<article id="${id}"><h3>Esempio ${n} · <a href="${esc(item.post)}">post su Instagram</a></h3>`, `<div class="imgs">${images}</div>`];
  if (item.note) parts.push(`<p>${esc(item.note)}</p>`);
  if (item.testo) parts.push('<h4>Testo della grafica (righe come vanno a capo)</h4>', lines(item.testo));
  if (item.evidenziate) parts.push(`<p><strong>Evidenziate:</strong> ${item.evidenziate.map(esc).join(' · ')}</p>`);
  if (item.fonte) parts.push(`<p><strong>Fonte:</strong> ${esc(item.fonte)}</p>`);
  if (item.slide_interne) parts.push('<h4>Slide interne</h4>', item.slide_interne.map((rows, i) => `<p class="small">Slide ${i + 2}</p>${lines(rows)}`).join(''));
  if (item.caption) parts.push(`<details><summary>Caption (${item.caption.length} caratteri)</summary><pre class="cap">${esc(item.caption)}</pre></details>`);
  parts.push('</article>');
  return parts.join('\n');
};

const section = tipo => [
  `<section id="${tipo.id}"><h2>${esc(tipo.titolo)}</h2>`,
  tipo.editor ? `<p>Editor: <a href="${esc(tipo.editor)}">${esc(tipo.editor)}</a> · ${tipo.esempi.length} esempi</p>` : `<p>${tipo.esempi.length} esempi</p>`,
  `<ul class="rules">${tipo.regole.map(r => `<li>${esc(r)}</li>`).join('')}</ul>`,
  ...tipo.esempi.map((item, i) => example(tipo, item, i + 1)),
  '<p class="top"><a href="#indice">↑ Indice</a></p></section>',
].join('\n');

const html = `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(doc.titolo)} · CronacheApp</title>
<meta name="description" content="Post reali di Cronache Elleniche divisi per tipo, da usare come riferimento per nuove grafiche e caption.">
<link rel="alternate" type="application/json" href="/esempi/esempi.json" title="Catalogo degli esempi">
<style>
:root{color-scheme:dark;--bg:#00061b;--panel:#0b1433;--line:#1f2b55;--text:#e8ecf8;--muted:#9aa6c9;--accent:#b4ff00}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{max-width:1180px;margin:0 auto;padding:24px 20px 64px}a{color:var(--accent)}
h1{font-size:28px;margin:8px 0}h2{font-size:24px;margin:48px 0 4px;padding-top:16px;border-top:2px solid var(--accent)}
h3{font-size:17px;margin:0 0 10px}h4{font-size:14px;margin:14px 0 4px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
nav ul{display:flex;flex-wrap:wrap;gap:8px;padding:0;list-style:none}nav a{display:block;padding:6px 12px;border:1px solid var(--line);border-radius:999px;text-decoration:none}
article{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px;margin:16px 0}
.imgs{display:flex;gap:10px;overflow-x:auto;padding-bottom:6px}.imgs img{display:block;width:270px;height:auto;border-radius:8px}
pre{white-space:pre-wrap;margin:0;font:15px/1.45 ui-monospace,Consolas,monospace;background:#050c26;border-radius:8px;padding:10px 12px}
.cap{font-family:inherit}.rules{color:var(--muted)}.small{margin:10px 0 4px;color:var(--muted);font-size:13px}.top{text-align:right}
summary{cursor:pointer;margin-top:12px;color:var(--accent)}
</style>
</head>
<body>
<main>
<p><a href="/">← CronacheApp</a></p>
<h1>${esc(doc.titolo)}</h1>
<p>${esc(doc.uso)}</p>
<p>Profilo: <a href="${esc(doc.profilo)}">${esc(doc.profilo)}</a> · Aggiornato al ${esc(doc.aggiornato)} · Versione per programmi: <a href="/esempi/esempi.json">esempi.json</a> · Guida per assistenti AI: <a href="/llms-full.txt">llms-full.txt</a></p>
<nav id="indice" aria-label="Tipi di post"><ul>${doc.tipi.map(t => `<li><a href="#${t.id}">${esc(t.titolo)} (${t.esempi.length})</a></li>`).join('')}</ul></nav>
${doc.tipi.map(section).join('\n')}
</main>
</body>
</html>
`;

fs.writeFileSync(path.join(dir, 'index.html'), html);
console.log(`esempi/index.html: ${doc.tipi.reduce((n, t) => n + t.esempi.length, 0)} esempi in ${doc.tipi.length} sezioni`);
