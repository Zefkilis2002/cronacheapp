import { NEWS_LAYOUT } from '../config/layoutConstants';

// Margine minimo, in pixel del canvas (1440 × 1800), a sinistra, a destra e in basso.
export const NEWS_TEXT_MARGIN = 60;
// Il testo occupa al massimo questa parte dell'altezza: sopra resta la foto.
const MAX_HEIGHT_SHARE = 0.6;
const REFERENCE_SIZE = 100;

// Stessa interlinea usata dal canvas (CanvasNews).
export const lineSpacing = font => {
  if (font === 'Kuunari-Black-Condensed') return 0.84;
  if (font === 'SkateSans-Regular') return 0.85;
  return 1;
};

/**
 * Calcola la dimensione del testo principale che riempie la larghezza del
 * canvas lasciando il margine ai lati, e la posizione che lo appoggia in basso
 * con l'ultima riga visibile. `measure(text, size)` restituisce la larghezza
 * in pixel. Con `sourceFontSize` lascia sotto lo spazio per la fonte.
 */
export function fitNewsText({ text, font, measure, sourceFontSize = 0 }) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').filter(line => line.trim());
  if (!lines.length) return null;
  const { WIDTH, HEIGHT } = NEWS_LAYOUT.STAGE;

  // Le evidenziazioni aggiungono 0,1 × dimensione per lato.
  const widest = Math.max(...lines.map(line => {
    const plain = line.replace(/\*/g, '');
    return measure(plain, REFERENCE_SIZE) + (line.includes('*') ? REFERENCE_SIZE * 0.2 : 0);
  }));
  if (!(widest > 0)) return null;

  const spacing = lineSpacing(font);
  const byWidth = (REFERENCE_SIZE * (WIDTH - 2 * NEWS_TEXT_MARGIN)) / widest;
  const byHeight = (HEIGHT * MAX_HEIGHT_SHARE) / (lines.length * spacing);
  const fontSize = Math.max(NEWS_LAYOUT.MIN_FONT_SIZE, Math.floor(Math.min(byWidth, byHeight, 400)));

  const blockHeight = lines.length * Math.round(fontSize * spacing);
  const sourceSpace = sourceFontSize ? Math.round(sourceFontSize * 1.3) : 0;
  const y = Math.max(NEWS_TEXT_MARGIN, HEIGHT - NEWS_TEXT_MARGIN - blockHeight - sourceSpace);
  return {
    fontSize,
    position: { x: 0, y },
    sourcePosition: { x: 0, y: y + blockHeight + Math.round(fontSize * 0.1) },
    // false quando il testo è stato ridotto per non superare l'altezza:
    // conviene riscriverlo su meno righe più lunghe.
    fillsWidth: byWidth <= byHeight,
  };
}
