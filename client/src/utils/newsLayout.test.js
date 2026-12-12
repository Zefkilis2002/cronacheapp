import { layoutNewsText, NEWS_TEXT_MARGIN, NEWS_TEXT_HEIGHT_SHARE } from './newsLayout';

// Ogni carattere largo 0,5 × dimensione: misura prevedibile.
const measure = (text, size) => text.length * size * 0.5;
const lineText = line => line.map(piece => piece.text).join('');
const lineWidth = (line, size) => measure(lineText(line).replace(/\*/g, ''), size);
const AVAILABLE = 1440 - 2 * NEWS_TEXT_MARGIN;

const COVER = 'La Grecia si qualifica a Euro 21 per la prima volta dopo il 2001 battendo la Spagna in una partita storica';

test('va a capo da solo e la riga più larga riempie la larghezza', () => {
  const layout = layoutNewsText({ text: COVER, font: 'Kuunari-Black-Condensed', measure });
  expect(layout.lines.length).toBeGreaterThan(1);
  const widest = Math.max(...layout.lines.map(line => lineWidth(line, layout.fontSize)));
  expect(widest).toBeLessThanOrEqual(AVAILABLE);
  expect(widest).toBeGreaterThan(AVAILABLE - layout.fontSize * 0.6);
  expect(layout.fillsWidth).toBe(true);
});

test('il blocco resta nello spazio dei post del profilo, in basso e dentro il canvas', () => {
  const layout = layoutNewsText({ text: COVER, font: 'Kuunari-Black-Condensed', measure });
  const block = layout.lines.length * Math.round(layout.fontSize * 0.84);
  expect(block).toBeLessThanOrEqual(1800 * NEWS_TEXT_HEIGHT_SHARE);
  expect(layout.position.y + block).toBeLessThanOrEqual(1800 - NEWS_TEXT_MARGIN);
});

test('le righe sono bilanciate: niente ultima riga con una parola sola', () => {
  const layout = layoutNewsText({ text: COVER, font: 'Kuunari-Black-Condensed', measure });
  const widths = layout.lines.map(line => lineWidth(line, 100));
  expect(Math.min(...widths) / Math.max(...widths)).toBeGreaterThan(0.7);
});

test('gli a capo scritti a mano non contano: il testo viene reimpaginato', () => {
  const a = layoutNewsText({ text: COVER, font: 'Allotrope-Bold', measure });
  const b = layoutNewsText({ text: COVER.split(' ').join('\n'), font: 'Allotrope-Bold', measure });
  expect(b.lines.map(lineText)).toEqual(a.lines.map(lineText));
});

test('colori ed evidenziazioni restano, anche quando un riquadro va a capo', () => {
  const richText = [[{ text: 'Doppio colpo per il ', color: null }, { text: '*Levadiakos arriva l’ex Arsenal Elneny*', color: '#a7ff03' }, { text: ' e l’ex Roma Gyomber in prestito', color: null }]];
  const layout = layoutNewsText({ richText, font: 'Allotrope-Bold', measure });
  const texts = layout.lines.map(lineText);
  texts.forEach(line => expect((line.match(/\*/g) || []).length % 2).toBe(0));
  expect(layout.lines.flat().some(piece => piece.color === '#a7ff03')).toBe(true);
  expect(texts.join(' ').replace(/\*/g, '')).toBe('Doppio colpo per il Levadiakos arriva l’ex Arsenal Elneny e l’ex Roma Gyomber in prestito');
});

test('intervista: parte sotto le virgolette e la fonte resta dentro il canvas', () => {
  const text = 'Avevamo un attore in campo. Non è da Hollywood, né da Bollywood, né da nessun’altra parte.';
  const layout = layoutNewsText({ text, font: 'SkateSans-Regular', measure, sourceFontSize: 61, top: 1250, boxes: false });
  const block = layout.lines.length * Math.round(layout.fontSize * 0.85);
  expect(layout.position.y).toBe(1250);
  expect(layout.sourcePosition.y).toBeGreaterThanOrEqual(1250 + block);
  expect(layout.sourcePosition.y + 61).toBeLessThanOrEqual(1800);
});

test('una parola sola diventa grande ma resta dentro la larghezza', () => {
  const layout = layoutNewsText({ text: 'RANKING', font: 'Kuunari-Black-Condensed', measure });
  expect(layout.lines).toHaveLength(1);
  expect(lineWidth(layout.lines[0], layout.fontSize)).toBeLessThanOrEqual(AVAILABLE);
});

test('senza testo non propone nulla', () => {
  expect(layoutNewsText({ text: '  \n ', font: 'Allotrope-Bold', measure })).toBeNull();
});

test('dimensione scelta a mano: più grande = più righe, sempre dentro la larghezza e in basso', () => {
  const auto = layoutNewsText({ text: COVER, font: 'Kuunari-Black-Condensed', measure });
  const bigger = layoutNewsText({ text: COVER, font: 'Kuunari-Black-Condensed', measure, fontSize: auto.fontSize + 40 });
  const smaller = layoutNewsText({ text: COVER, font: 'Kuunari-Black-Condensed', measure, fontSize: auto.fontSize - 40 });
  expect(bigger.fontSize).toBe(auto.fontSize + 40);
  expect(bigger.lines.length).toBeGreaterThan(auto.lines.length);
  expect(smaller.lines.length).toBeLessThanOrEqual(auto.lines.length);
  [bigger, smaller].forEach(layout => {
    layout.lines.forEach(line => expect(lineWidth(line, layout.fontSize)).toBeLessThanOrEqual(AVAILABLE));
    const block = layout.lines.length * Math.round(layout.fontSize * 0.84);
    expect(layout.position.y + block).toBe(1800 - NEWS_TEXT_MARGIN);
  });
});

test('dimensione scelta a mano con un testo lunghissimo: veloce e dentro la larghezza', () => {
  const long = Array.from({ length: 600 }, (_, i) => `parola${i % 7}`).join(' ');
  const started = Date.now();
  const layout = layoutNewsText({ text: long, font: 'Allotrope-Bold', measure, fontSize: 60 });
  expect(Date.now() - started).toBeLessThan(500);
  expect(layout.fontSize).toBe(60);
  expect(layout.lines.map(lineText).join(' ').split(' ')).toHaveLength(600);
  layout.lines.forEach(line => expect(lineWidth(line, 60)).toBeLessThanOrEqual(AVAILABLE));
});

test('dimensione scelta troppo grande per una parola: la parola sta da sola e lo segnala', () => {
  const layout = layoutNewsText({ text: 'La Grecia batte la Supercalifragilistichespiralidoso', font: 'Allotrope-Bold', measure, fontSize: 120 });
  expect(layout.fillsWidth).toBe(false);
  expect(layout.lines.map(lineText)).toContain('Supercalifragilistichespiralidoso');
  expect(layout.lines.length).toBeLessThan(5);
  // Le altre righe restano dentro i margini.
  layout.lines
    .filter(line => lineText(line) !== 'Supercalifragilistichespiralidoso')
    .forEach(line => expect(lineWidth(line, 120)).toBeLessThanOrEqual(AVAILABLE));
});

test('parola troppo larga in mezzo a un testo lungo: solo lei esce dai margini', () => {
  const text = 'La Grecia batte la Spagna Supercalifragilistichespiralidoso e vola agli ottavi del Mondiale dopo una partita storica';
  const layout = layoutNewsText({ text, font: 'Allotrope-Bold', measure, fontSize: 120 });
  const over = layout.lines.filter(line => lineWidth(line, 120) > AVAILABLE);
  expect(over.map(lineText)).toEqual(['Supercalifragilistichespiralidoso']);
});
