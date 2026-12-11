import { buildDocument, decodeLinkData, parseDocument, validateData } from './snapshot';
import { sanitizeHtml } from './sanitizeHtml';
import { withExtension } from './saveImage';
import { inspectPoster } from './posterChecks';

const defaults = {
  title: 'ROSA', score: 0, logo: null, visible: true,
  players: [{ id: 'p-1', name: '', stars: 2 }],
  position: { x: 10, y: 20 },
};

test('imported data is limited to known fields with compatible types', () => {
  const data = validateData(defaults, JSON.parse('{"title":"NUOVA","score":"3","visible":"no","extra":1,"position":{"x":5},"__proto__":{"polluted":true}}'));
  expect(data).toEqual({ title: 'NUOVA', score: 3, position: { x: 5, y: 20 } });
  expect({}.polluted).toBeUndefined();
});

test('values equal to the template defaults are still applied over a modified editor', () => {
  expect(validateData(defaults, { score: 0, title: 'ROSA' })).toEqual({ score: 0, title: 'ROSA' });
});

test('players missing fields are completed and never share an id', () => {
  const { players } = validateData(defaults, { players: [{ name: 'A' }, { name: 'B' }, 'non valido'] });
  expect(players).toHaveLength(2);
  expect(players[0]).toEqual({ id: 'p-1', name: 'A', stars: 2 });
  expect(players[1].id).not.toBe('p-1');
});

test('script URLs are removed from imported strings', () => {
  expect(validateData(defaults, { logo: ' javascript:alert(1)' })).toEqual({ logo: '' });
});

test('project documents are checked for origin, version and editor', () => {
  const text = JSON.stringify(buildDocument('squad', { title: 'X' }, 'prova'));
  expect(parseDocument(text, 'squad').data).toEqual({ title: 'X' });
  expect(() => parseDocument(text, 'news')).toThrow('squad');
  expect(() => parseDocument('{', 'squad')).toThrow('JSON');
  expect(() => parseDocument('{"app":"altro"}', 'squad')).toThrow('CronacheApp');
  expect(() => parseDocument(JSON.stringify({ app: 'cronacheapp', schema: 99, editor: 'squad' }), 'squad')).toThrow('più recente');
});

test('deep link data supports non-latin names', () => {
  const { TextDecoder, TextEncoder } = require('util');
  global.TextDecoder = global.TextDecoder || TextDecoder;
  const bytes = new TextEncoder().encode(JSON.stringify({ title: 'ΠΑΟΚ' }));
  const encoded = Buffer.from(bytes).toString('base64url');
  expect(decodeLinkData(`#data=${encoded}`)).toEqual({ title: 'ΠΑΟΚ' });
  expect(decodeLinkData('#altro')).toBeNull();
});

test('news HTML keeps lines and colours but drops active content', () => {
  const clean = sanitizeHtml('<div onclick="x()"><span style="color: rgb(227, 0, 27); background:url(a)">PAOK</span></div><img src=x onerror=alert(1)><script>alert(1)</script><a href="javascript:x">link</a>');
  expect(clean).toBe('<div><span style="color: rgb(227, 0, 27);">PAOK</span></div>link');
});

test('the file extension follows the produced format', () => {
  expect(withExtension('squad_a.jpg', 'image/png')).toBe('squad_a.png');
  expect(withExtension('squad_a.jpg', 'image/jpeg')).toBe('squad_a.jpg');
  expect(withExtension('squad_a.jpg', 'image/webp')).toBe('squad_a.webp');
});

test('quality checks report broken images without blocking', () => {
  const root = document.createElement('div');
  const image = document.createElement('img');
  image.src = 'https://example.test/missing.png';
  image.alt = 'stemma';
  Object.defineProperty(image, 'complete', { value: true });
  root.appendChild(image);
  expect(inspectPoster(root)).toEqual(['Immagine non caricata: stemma']);
});

test('decodeLinkData accetta JSON in chiaro con #json=', () => {
  const json = JSON.stringify({ title: 'ΠΑΟΚ', text: 'LA *GRECIA* VOLA' });
  expect(decodeLinkData(`#json=${encodeURIComponent(json)}`)).toEqual({ title: 'ΠΑΟΚ', text: 'LA *GRECIA* VOLA' });
  expect(decodeLinkData(`#json=${json}`)).toEqual({ title: 'ΠΑΟΚ', text: 'LA *GRECIA* VOLA' });
});

test('numeri scritti come testo diventano numeri, e viceversa, anche nelle liste', () => {
  const model = { zoom: 1, label: '', sizes: [10], players: [{ id: 'p-1', name: '', stars: 2 }] };
  const data = validateData(model, decodeLinkData('#json={"zoom":"1.5","label":7,"sizes":["12",14],"players":[{"name":9,"stars":"4"}]}'));
  expect(data).toEqual({ zoom: 1.5, label: '7', sizes: [12, 14], players: [{ id: 'p-1', name: '9', stars: 4 }] });
  expect(data.zoom.toFixed(2)).toBe('1.50');
});
