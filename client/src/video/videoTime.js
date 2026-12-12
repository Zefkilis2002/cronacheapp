// Tempi dei video nel canvas: taglio, ripetizione e fotogrammi dell'export.
// Tutto in secondi. Il «tempo di uscita» parte da 0 all'inizio del video
// finale; il «tempo sorgente» è la posizione dentro il file caricato.

export const FPS = 30;
export const MIN_CLIP = 0.5;
export const MAX_OUTPUT = 90;
// Un video non in loop resta fermo sull'ultimo fotogramma: si chiede un
// istante prima della fine, dove il fotogramma esiste ancora.
const END_GUARD = 0.001;

const finite = (value, fallback) => (
  value !== null && value !== '' && value !== undefined && Number.isFinite(Number(value)) ? Number(value) : fallback
);
const round3 = value => Math.round(value * 1000) / 1000;

/** Inizio e fine validi: dentro la durata, con almeno MIN_CLIP di video. */
export function normalizeTrim({ start, end, duration }) {
  const total = Math.max(0, finite(duration, 0));
  if (!total) return { start: 0, end: 0 };
  const minimum = Math.min(MIN_CLIP, total);
  let from = Math.min(Math.max(0, finite(start, 0)), total - minimum);
  let to = Math.min(Math.max(finite(end, total), from + minimum), total);
  if (to - from < minimum) from = Math.max(0, to - minimum);
  return { start: round3(from), end: round3(to) };
}

/** Durata della parte tenuta del video. */
export function clipLength(item) {
  const { start, end } = normalizeTrim(item);
  return Math.max(0, end - start);
}

/** Posizione nel file per un dato tempo di uscita. */
export function sourceTime(item, outputTime) {
  const { start, end } = normalizeTrim(item);
  const length = end - start;
  if (length <= 0) return start;
  const t = Math.max(0, finite(outputTime, 0));
  if (t < length) return round3(start + t);
  if (item.loop) return round3(start + (t % length));
  return round3(Math.max(start, end - END_GUARD));
}

/** Durata del video esportato: il video più lungo, entro il limite. */
export function outputDuration(items, limit = MAX_OUTPUT) {
  const lengths = items.map(clipLength).filter(length => length > 0);
  if (!lengths.length) return 0;
  // Se sono tutti in loop vale comunque il più lungo, non un tempo infinito.
  return round3(Math.min(limit, Math.max(...lengths)));
}

export function frameCount(duration, fps = FPS) {
  const total = Math.max(0, finite(duration, 0));
  return total ? Math.max(1, Math.round(total * fps)) : 0;
}

export const frameTime = (index, fps = FPS) => round3(index / fps);

/** Tempo sorgente di ogni fotogramma, per un video. */
export function frameSchedule(item, duration, fps = FPS) {
  return Array.from({ length: frameCount(duration, fps) }, (_, index) => sourceTime(item, frameTime(index, fps)));
}

/** Copertina: un tempo dentro il taglio (predefinito: l'inizio). */
export function posterTime(item) {
  const { start, end } = normalizeTrim(item);
  const poster = finite(item.poster, start);
  return round3(Math.min(Math.max(poster, start), Math.max(start, end - END_GUARD)));
}

/** Secondi rimanenti stimati dal ritmo tenuto finora. */
export function estimateRemaining(elapsedMs, done, total) {
  if (!done || done >= total || elapsedMs <= 0) return done >= total ? 0 : null;
  return Math.round(((elapsedMs / done) * (total - done)) / 1000);
}

/** 75.4 → "1:15.4"; con `decimals` 0 → "1:15". */
export function formatTime(seconds, decimals = 1) {
  const value = Math.max(0, finite(seconds, 0));
  const minutes = Math.floor(value / 60);
  const rest = value - minutes * 60;
  const factor = 10 ** decimals;
  let text = (Math.floor(rest * factor) / factor).toFixed(decimals);
  if (rest < 10) text = '0' + text;
  return `${minutes}:${text}`;
}
