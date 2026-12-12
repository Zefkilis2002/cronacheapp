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

// Partizioni bilanciate per ogni numero di righe fino a `maxLines`: per
// ciascuno la riga più larga è la più corta possibile.
function balancedLayouts(widths, space, maxLines) {
  const n = widths.length;
  const prefix = [0];
  widths.forEach(width => prefix.push(prefix[prefix.length - 1] + width));
  const span = (from, to) => prefix[to] - prefix[from] + space * (to - from - 1);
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
  // A capo definitivi: righe il più possibile uguali (somma dei quadrati
  // minima) senza superare `cap`, così la dimensione scelta non cambia.
  const breaksFor = (count, cap = best[count][n]) => {
    const limit = cap + 1e-6;
    const cost = Array.from({ length: count + 1 }, () => new Array(n + 1).fill(Infinity));
    const from = Array.from({ length: count + 1 }, () => new Array(n + 1).fill(0));
    cost[0][0] = 0;
    for (let k = 1; k <= count; k += 1) {
      for (let i = k; i <= n; i += 1) {
        for (let j = i - 1; j >= k - 1; j -= 1) {
          const width = span(j, i);
          if (width > limit) break;
          const value = cost[k - 1][j] + width * width;
          if (value < cost[k][i]) { cost[k][i] = value; from[k][i] = j; }
        }
      }
    }
    const table = Number.isFinite(cost[count][n]) ? from : cut;
    const breaks = [];
    for (let k = count, i = n; k > 0; k -= 1) { breaks.unshift([table[k][i], i]); i = table[k][i]; }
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

  // Per ogni numero di righe: righe bilanciate e dimensione più grande che
  // sta in larghezza e in altezza. Vince la più grande che riempie tutta la
  // larghezza; se nessuna ci riesce, la più grande in assoluto.
  // Dimensione scelta a mano: le righe sono le meno possibili che entrano in
  // larghezza a quella dimensione, bilanciate; la posizione segue il blocco.
  const maxLines = fixedSize ? words.length : Math.min(words.length, MAX_LINES);
  const options = balancedLayouts(widths, space, maxLines).map(option => {
    const byWidth = Math.floor((available * REFERENCE_SIZE) / (option.widest + padding));
    const byHeight = byHeightFor(option.count);
    return { ...option, byWidth, byHeight, size: Math.min(byWidth, byHeight, MAX_FONT_SIZE), fills: byWidth <= byHeight };
  });
  let chosen;
  let fontSize;
  if (fixedSize) {
    fontSize = Math.max(NEWS_LAYOUT.MIN_FONT_SIZE, Math.round(fixedSize));
    const fitting = options.find(option => option.byWidth >= fontSize);
    chosen = fitting ? { ...fitting, fills: true } : { ...options[options.length - 1], fills: false };
  } else {
    // Vince la più grande che riempie tutta la larghezza; se nessuna ci riesce, la più grande.
    const filling = options.filter(option => option.fills);
    const pool = filling.length ? filling : options;
    chosen = pool.reduce((winner, option) => (option.size > winner.size ? option : winner));
    fontSize = Math.max(NEWS_LAYOUT.MIN_FONT_SIZE, chosen.size);
  }
  const { count } = chosen;
  // Con la dimensione scelta a mano le righe possono arrivare fino al margine.
  const cap = fixedSize && chosen.fills ? (available * REFERENCE_SIZE) / fontSize - padding : undefined;
  const breaks = chosen.breaksFor(count, cap);

  const blockHeight = count * lineHeight(fontSize);
  const y = top === null ? Math.max(NEWS_TEXT_MARGIN, HEIGHT - NEWS_TEXT_MARGIN - blockHeight - sourceSpace) : top;
  return {
    lines: breaks.map(([from, to]) => buildLine(words.slice(from, to), ' ')),
    fontSize,
    position: { x: 0, y },
    sourcePosition: { x: 0, y: y + blockHeight + Math.round(fontSize * 0.1) },
    fillsWidth: chosen.fills,
  };
}
