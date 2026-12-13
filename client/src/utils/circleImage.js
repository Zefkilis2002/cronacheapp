// Immagini dentro un cerchio con bordo (es. l'inserto dei post Sky Sport).
// L'elemento vive nell'elenco dei loghi: sta sopra il template e usa gli
// stessi comandi (sposta, ridimensiona, ordine dei livelli, Annulla).

/** Diametro del cerchio nel canvas 1440 × 1800 quando la scala è 1. */
export const CIRCLE_DIAMETER = 640;
export const CIRCLE_ZOOM = { min: 1, max: 8 };
export const CIRCLE_BORDER = { min: 0, max: 40, default: 10 };

export const DEFAULT_CIRCLE = { x: 0.5, y: 0.4, zoom: 1, border: CIRCLE_BORDER.default, color: '#ffffff' };

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const isCircle = item => !!item?.circle;

/**
 * Quadrato della foto (in pixel) che finisce nel cerchio.
 * `circle.x` e `circle.y` sono il centro in frazioni di larghezza e altezza;
 * con zoom 1 il lato è il lato corto della foto. Il quadrato resta dentro la foto.
 */
export function circleCrop(width, height, circle = DEFAULT_CIRCLE) {
  const zoom = clamp(Number(circle.zoom) || 1, CIRCLE_ZOOM.min, CIRCLE_ZOOM.max);
  const size = Math.min(width, height) / zoom;
  const x = clamp((Number(circle.x) || 0) * width - size / 2, 0, width - size);
  const y = clamp((Number(circle.y) || 0) * height - size / 2, 0, height - size);
  return { x, y, size };
}

/** Riporta centro e zoom ai valori ammessi, così il quadrato non esce dalla foto. */
export function clampCircle(width, height, circle) {
  const crop = circleCrop(width, height, circle);
  return {
    ...circle,
    zoom: clamp(Number(circle.zoom) || 1, CIRCLE_ZOOM.min, CIRCLE_ZOOM.max),
    x: (crop.x + crop.size / 2) / width,
    y: (crop.y + crop.size / 2) / height,
  };
}

/** Sposta il centro di (dx, dy) pixel dell'anteprima larga `viewSize` pixel. */
export function panCircle(width, height, circle, dx, dy, viewSize) {
  const { size } = circleCrop(width, height, circle);
  const factor = size / viewSize;
  return clampCircle(width, height, {
    ...circle,
    x: circle.x - (dx * factor) / width,
    y: circle.y - (dy * factor) / height,
  });
}

/** Nuovo elemento per l'elenco dei loghi. */
export function newCircleItem(src, circle, id = `circle-${Date.now()}`) {
  return {
    id,
    src,
    circle: { ...DEFAULT_CIRCLE, ...circle },
    position: { x: 380, y: 460 },
    scale: { scaleX: 1, scaleY: 1 },
    rotation: 0,
    blurRadius: 0,
  };
}
