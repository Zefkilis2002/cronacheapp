// Voce «video» nelle liste di livelli (es. backgroundImages di News).
// Il file non entra mai nel progetto: c'è solo `mediaId`, il riferimento al
// Blob salvato a parte in IndexedDB (archivio «media»).
import { normalizeTrim } from './videoTime';

export const isVideo = item => Boolean(item && item.type === 'video');

/** Scala che copre tutto il canvas, come una foto di sfondo a tutta pagina. */
export function coverScale(width, height, stageWidth, stageHeight) {
  if (!(width > 0 && height > 0)) return 1;
  return Math.round(Math.max(stageWidth / width, stageHeight / height) * 10000) / 10000;
}

export function createVideoItem({ mediaId, info, stage, name = '', now = Date.now() }) {
  const { width, height, duration } = info;
  const scale = coverScale(width, height, stage.width, stage.height);
  const trim = normalizeTrim({ start: 0, end: duration, duration });
  return {
    id: `vid-${now}`,
    type: 'video',
    mediaId,
    name,
    hasAudio: info.hasAudio !== false,
    position: { x: stage.width / 2, y: stage.height / 2 },
    scale: { scaleX: scale, scaleY: scale },
    rotation: 0,
    blurRadius: 0,
    displayWidth: width,
    displayHeight: height,
    duration: Math.round(duration * 1000) / 1000,
    start: trim.start,
    end: trim.end,
    muted: false,
    volume: 1,
    loop: false,
    poster: trim.start,
  };
}

/** Campi del video con valori sicuri (dati da link, bozze vecchie, JSON a mano). */
export function sanitizeVideoItem(item) {
  if (!isVideo(item)) return item;
  const duration = Number(item.duration) > 0 ? Number(item.duration) : 0;
  const trim = normalizeTrim({ start: item.start, end: item.end, duration });
  const volume = Number(item.volume);
  return {
    ...item,
    // Un `src` arrivato da fuori non deve far caricare URL arbitrari.
    src: undefined,
    originalSrc: undefined,
    mediaId: typeof item.mediaId === 'string' ? item.mediaId.slice(0, 80) : null,
    duration,
    start: trim.start,
    end: trim.end,
    muted: Boolean(item.muted),
    loop: Boolean(item.loop),
    volume: Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1,
    poster: Number.isFinite(Number(item.poster)) ? Number(item.poster) : trim.start,
  };
}

export function sanitizeVideoList(list) {
  return Array.isArray(list) ? list.map(sanitizeVideoItem).map(item => {
    if (!isVideo(item)) return item;
    const { src, originalSrc, ...rest } = item;
    return rest;
  }) : list;
}

/**
 * Vero se il livello è del tutto fuori dal canvas: in riproduzione si ferma.
 * Si usa il cerchio che contiene il livello ruotato, quindi è prudente.
 */
export function isOffStage(item, stageWidth, stageHeight) {
  const width = (item.displayWidth || 0) * Math.abs(item.scale?.scaleX ?? 1);
  const height = (item.displayHeight || 0) * Math.abs(item.scale?.scaleY ?? 1);
  const radius = Math.hypot(width, height) / 2;
  const { x = 0, y = 0 } = item.position || {};
  return x + radius < 0 || y + radius < 0 || x - radius > stageWidth || y - radius > stageHeight;
}

/** Tutti i mediaId citati in uno stato o in un progetto salvato. */
export function collectMediaIds(value, ids = new Set(), depth = 0) {
  if (depth > 12 || !value || typeof value !== 'object') return ids;
  if (Array.isArray(value)) {
    value.forEach(item => collectMediaIds(item, ids, depth + 1));
    return ids;
  }
  if (value.type === 'video' && typeof value.mediaId === 'string') ids.add(value.mediaId);
  Object.values(value).forEach(item => collectMediaIds(item, ids, depth + 1));
  return ids;
}
