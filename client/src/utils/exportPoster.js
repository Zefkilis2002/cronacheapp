import * as htmlToImage from 'html-to-image';
import { saveImage } from './saveImage';
import { getExportSettings, FORMATS } from './exportSettings';
import { inspectPoster } from './posterChecks';
import { notify } from './notify';

const TIMEOUT = 30000;
const WARMUP_RATIO = 0.25;

// Una risorsa irraggiungibile non deve lasciare il pulsante bloccato.
export function withTimeout(task, timeout = TIMEOUT) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('La preparazione sta impiegando troppo tempo. Controlla la connessione e riprova.')),
      timeout
    );
    Promise.resolve(task).then(
      value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); }
    );
  });
}

async function waitForAssets(node) {
  if (document.fonts?.ready) await document.fonts.ready;
  const images = Array.from(node.querySelectorAll('img')).filter(image => image.getAttribute('src'));
  await Promise.all(images.map(image => (
    typeof image.decode === 'function' ? image.decode().catch(() => {}) : null
  )));
}

const canvasToBlob = (canvas, mime, quality) => new Promise((resolve, reject) => {
  canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Impossibile codificare l’immagine.'))), mime, quality);
});

const active = new WeakSet();

/**
 * Pipeline unica per i poster DOM. `options` sono quelle di html-to-image
 * specifiche del template (dimensioni di design, pixelRatio, sfondo).
 * Restituisce false se un'esportazione dello stesso poster è già in corso.
 */
export async function exportPoster(node, options, filename) {
  if (active.has(node)) return false;
  active.add(node);
  try {
    const settings = getExportSettings();
    const format = FORMATS[settings.format];
    await withTimeout(waitForAssets(node));

    const base = {
      cacheBust: true,
      // Senza, la cache di html-to-image ignora la query string e tutti gli
      // stemmi serviti dal proxy condividono la stessa chiave.
      includeQueryParams: true,
      ...options,
    };
    const warnings = settings.checks ? inspectPoster(node, { pixelRatio: base.pixelRatio || 1 }) : [];

    // I font si incorporano una sola volta e le passate riusano lo stesso CSS.
    if (!base.fontEmbedCSS) base.fontEmbedCSS = await withTimeout(htmlToImage.getFontEmbedCSS(node, base));

    // Safari può omettere immagini e font alle prime passate. Le passate di
    // riscaldamento caricano le stesse risorse a un sedicesimo dei pixel.
    const warmup = { ...base, pixelRatio: WARMUP_RATIO };
    await withTimeout(htmlToImage.toCanvas(node, warmup));
    await withTimeout(htmlToImage.toCanvas(node, warmup));
    const canvas = await withTimeout(htmlToImage.toCanvas(node, base));
    const blob = await canvasToBlob(canvas, format.mime, base.quality ?? 0.95);
    canvas.width = 0; // libera subito la memoria del canvas ad alta risoluzione

    await saveImage(blob, filename);
    if (warnings.length) notify(`Immagine esportata. Da controllare: ${warnings.join(' · ')}`, 'warning');
    else notify('Immagine esportata.', 'success');
    return true;
  } finally {
    active.delete(node);
  }
}
