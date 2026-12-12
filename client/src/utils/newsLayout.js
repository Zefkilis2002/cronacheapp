import { NEWS_LAYOUT } from '../config/layoutConstants';

// Impaginazione automatica del testo principale della News (canvas 1440 × 1800):
// sceglie dove andare a capo e la dimensione più grande che riempie la
// larghezza senza superare lo spazio che il testo occupa nei post del profilo.

// Margine minimo, in pixel del canvas, a sinistra, a destra e in basso.
export const NEWS_TEXT_MARGIN = 60;
// Nei post del profilo il testo occupa circa un quarto dell'altezza.
export const NEWS_TEXT_HEIGHT_SHARE = 0.26;
// Con un inizio fisso (sotto le virgolette) il blocco scende al massimo fin qui.
const BOTTOM_LIMIT = NEWS_LAYOUT.STAGE.HEIGHT - 40;
const MAX_FONT_SIZE = 400;
const MAX_LINES = 12;
const REFERENCE_SIZE = 100;

// Stessa interlinea usata dal canvas (CanvasNews).
export const lineSpacing = font => {
  if (font === 'Kuunari-Black-Condensed') return 0.84;
  if (font === 'SkateSans-Regular') return 0.85;
  return 1;
};

const linesFromText = text => String(text || '').replace(/\r\n?/g, '\n').split('\n').map(line => [{ text: line, color: null }]);

// Le righe dell'editor diventano un unico flusso di parole: l'impaginazione
// decide da sola dove andare a capo. Ogni parola conserva colori e asterischi.
function toWords(lines) {
  const words = [];
  let current = null;
  let open = false; // evidenziazione *…* aperta
  const finish = () => {
    if (current && current.pieces.length) {
      current.endsOpen = open;
      words.push(current);
    }
    current = null;
  };
  lines.forEach(segments => {
    finish(); // a capo = spazio
    segments.forEach(({ text, color = null }) => {
      for (const char of String(text || '').replace(/ /g, ' ')) {
        if (/\s/.test(char)) { finish(); continue; }
        if (!current) current = { pieces: [], startsOpen: open, highlight: false };
        if (char === '*') open = !open;
        else if (open) current.highlight = true;
        const last = current.pieces[current.pieces.length - 1];
        if (last && last.color === color) last.text += char;
        else current.pieces.push({ text: char, color });
      }
    });
  });
  finish();
  return words;
}

const plainWord = word => word.pieces.map(piece => piece.text).join('').replace(/\*/g, '');

const spanOf = (widths, space) => {
  const prefix = [0];
  widths.forEach(width => prefix.push(prefix[prefix.length - 1] + width));
  return (from, to) => prefix[to] - prefix[from] + space * (to - from - 1);
};

// A capo su `count` righe il più possibile uguali (somma dei quadrati minima)
// senza superare `limit`; solo una parola da sola può superarlo (non si spezza). Il ciclo interno si ferma appena la riga supera il
// limite, quindi il costo cresce con le parole per riga, non con il totale.
// @returns {Array<[number, number]>|null} null se non ci stanno
function evenBreaks(widths, space, count, limit) {
  const n = widths.length;
  const span = spanOf(widths, space);
  const max = limit + 1e-6;
  const cost = Array.from({ length: count + 1 }, () => new Array(n + 1).fill(Infinity));
  const from = Array.from({ length: count + 1 }, () => new Array(n + 1).fill(0));
  cost[0][0] = 0;
  for (let k = 1; k <= count; k += 1) {
    for (let i = k; i <= n; i += 1) {
      for (let j = i - 1; j >= k - 1; j -= 1) {
        const width = span(j, i);
        if (width > max && i - j > 1) break;
        const value = cost[k - 1][j] + width * width;
        if (value < cost[k][i]) { cost[k][i] = value; from[k][i] = j; }
      }
    }
  }
  if (!Number.isFinite(cost[count][n])) return null;
  const breaks = [];
  for (let k = count, i = n; k > 0; k -= 1) { breaks.unshift([from[k][i], i]); i = from[k][i]; }
  return breaks;
}

// Meno righe possibili con nessuna più larga di `limit` (riempimento avido:
// è il minimo). Una parola più larga del limite sta da sola su una riga.
function greedyLineCount(widths, space, limit) {
  let count = 0;
  let current = null;
  widths.forEach(width => {
    if (current !== null && current + space + width <= limit + 1e-6) current += space + width;
    else { count += 1; current = width; }
  });
  return count;
}

// Partizioni bilanciate per ogni numero di righe fino a `maxLines`: per
// ciascuno la riga più larga è la più corta possibile.
function balancedLayouts(widths, space, maxLines) {
  const n = widths.length;
  const span = spanOf(widths, space);
  // best[k][i]: larghezza massima minima per mettere le prime i parole in k righe.
  const best = Array.from({ length: maxLines + 1 }, () => new Array(n + 1).fill(Infinity));
  const cut = Array.from({ length: maxLines + 1 }, () => new Array(n + 1).fill(0));
  best[0][0] = 0;
  for (let k = 1; k <= maxLines; k += 1) {
    for (let i = k; i <= n; i += 1) {
      for (let j = k - 1; j < i; j += 1) {
        const value = Math.max(best[k - 1][j], span(j, i));
        if (value < best[k][i]) { best[k][i] = value; cut[k][i] = j; }
      }
    }
  }
  // A capo definitivi: righe il più possibile uguali senza superare la
  // larghezza della riga più larga, così la dimensione scelta non cambia.
  const breaksFor = count => {
    const even = evenBreaks(widths, space, count, best[count][n]);
    if (even) return even;
    const breaks = [];
    for (let k = count, i = n; k > 0; k -= 1) { breaks.unshift([cut[k][i], i]); i = cut[k][i]; }
    return breaks;
  };
  return Array.from({ length: maxLines }, (_, index) => ({ count: index + 1, widest: best[index + 1][n], breaksFor }));
}

// Righe del canvas: le evidenziazioni che attraversano un a capo vengono
// chiuse a fine riga e riaperte all'inizio della successiva.
function buildLine(words, space) {
  const pieces = [];
  const push = (text, color) => {
    const last = pieces[pieces.length - 1];
    if (last && last.color === color) last.text += text;
    else pieces.push({ text, color });
  };
  if (words[0].startsOpen) push('*', words[0].pieces[0].color);
  words.forEach((word, index) => {
    if (index > 0) push(space, word.pieces[0].color);
    word.pieces.forEach(piece => push(piece.text, piece.color));
  });
  const last = words[words.length - 1];
  if (last.endsOpen) push('*', last.pieces[last.pieces.length - 1].color);
  return pieces;
}

/**
 * @param {object} options
 * @param {Array} [options.richText] righe dell'editor ([{text, color}] per riga)
 * @param {string} [options.text] testo semplice, se `richText` è vuoto
 * @param {string} options.font
 * @param {(text: string, size: number) => number} options.measure larghezza in pixel
 * @param {number|null} [options.top] inizio fisso (sotto le virgolette); altrimenti in basso
 * @param {number|null} [options.fontSize] dimensione scelta a mano: a capo e posizione si adattano a questa
 * @param {boolean} [options.boxes] gli asterischi disegnano riquadri (servono i margini)
 * @param {number} [options.sourceFontSize] spazio per la fonte sotto il testo
 * @returns {{lines: Array, fontSize: number, position: {x, y}, sourcePosition: {x, y}, fillsWidth: boolean}|null}
 */
export function layoutNewsText({ richText, text, font, measure, top = null, boxes = true, sourceFontSize = 0, fontSize: fixedSize = null }) {
  const source = Array.isArray(richText) && richText.length ? richText : linesFromText(text);
  const words = toWords(source);
  if (!words.length) return null;

  const { WIDTH, HEIGHT } = NEWS_LAYOUT.STAGE;
  const available = WIDTH - 2 * NEWS_TEXT_MARGIN;
  const spacing = lineSpacing(font);
  const sourceSpace = sourceFontSize ? Math.round(sourceFontSize * 1.3) : 0;
  const maxBlock = top === null ? HEIGHT * NEWS_TEXT_HEIGHT_SHARE : BOTTOM_LIMIT - top - sourceSpace;
  const lineHeight = size => Math.round(size * spacing);

  // Larghezze a dimensione 100: scalano in proporzione.
  const widths = words.map(word => measure(plainWord(word), REFERENCE_SIZE));
  const space = measure(' ', REFERENCE_SIZE);
  const padding = boxes && words.some(word => word.highlight) ? 0.2 * REFERENCE_SIZE : 0;
  const byHeightFor = count => {
    let size = Math.min(MAX_FONT_SIZE, Math.floor(maxBlock / count / spacing) + 1);
    while (size > NEWS_LAYOUT.MIN_FONT_SIZE && count * lineHeight(size) > maxBlock) size -= 1;
    return size;
  };

  let count;
  let breaks;
  let fontSize;
  let fillsWidth;
  if (fixedSize) {
    // Dimensione scelta a mano: le righe sono le meno possibili che entrano
    // in larghezza a quella dimensione, rese il più uguali possibile; la
    // posizione segue il blocco. Il calcolo resta leggero anche con testi
    // lunghissimi (niente ricerca su tutti i numeri di righe).
    fontSize = Math.max(NEWS_LAYOUT.MIN_FONT_SIZE, Math.round(fixedSize));
    const cap = (available * REFERENCE_SIZE) / fontSize - padding;
    // Una parola più larga della riga sta da sola; le altre righe restano
    // comunque dentro i margini.
    fillsWidth = Math.max(...widths) <= cap + 1e-6;
    count = greedyLineCount(widths, space, cap);
    breaks = evenBreaks(widths, space, count, cap);
  } else {
    // Per ogni numero di righe: righe bilanciate e dimensione più grande che
    // sta in larghezza e in altezza. Vince la più grande che riempie tutta la
    // larghezza; se nessuna ci riesce, la più grande in assoluto.
    const options = balancedLayouts(widths, space, Math.min(words.length, MAX_LINES)).map(option => {
      const byWidth = Math.floor((available * REFERENCE_SIZE) / (option.widest + padding));
      const byHeight = byHeightFor(option.count);
      return { ...option, byWidth, byHeight, size: Math.min(byWidth, byHeight, MAX_FONT_SIZE), fills: byWidth <= byHeight };
    });
    const filling = options.filter(option => option.fills);
    const pool = filling.length ? filling : options;
    const chosen = pool.reduce((winner, option) => (option.size > winner.size ? option : winner));
    fontSize = Math.max(NEWS_LAYOUT.MIN_FONT_SIZE, chosen.size);
    count = chosen.count;
    breaks = chosen.breaksFor(count);
    fillsWidth = chosen.fills;
  }

  const blockHeight = count * lineHeight(fontSize);
  const y = top === null ? Math.max(NEWS_TEXT_MARGIN, HEIGHT - NEWS_TEXT_MARGIN - blockHeight - sourceSpace) : top;
  return {
    lines: breaks.map(([from, to]) => buildLine(words.slice(from, to), ' ')),
    fontSize,
    position: { x: 0, y },
    sourcePosition: { x: 0, y: y + blockHeight + Math.round(fontSize * 0.1) },
    fillsWidth,
  };
}
