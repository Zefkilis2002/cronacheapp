/* eslint-env worker */
/* eslint-disable no-restricted-globals */
import { separate, pointSelector, layers } from './subjectSeparation.js';
import { hdSize, upscale } from './hd.js';
import { sport } from './sport.js';
import { webglUpscale } from './webglUpscale.js';

const progress = (message, percent) => self.postMessage({ progress: { message, percent } });
let canvas, select;
async function processPhoto({ action, file, mobile, points, mask, raw, fast, manual, cleanup, subject }) {
  if (file) {
    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
      throw new Error('Questo browser non supporta i filtri in background. Prova con un browser aggiornato.');
    }
    const source = await createImageBitmap(file);
    const { width, height } = source;
    if (action === 'hd' && (width >= 1440 || height >= 1800)) {
      source.close();
      return { unchanged: true };
    }
    if (width * height > (mobile ? 6500000 : 24000000) || Math.max(width, height) > 8192) {
      source.close();
      throw new Error('Foto troppo grande per la memoria disponibile. Riduci la risoluzione e riprova.');
    }
    canvas = new OffscreenCanvas(width, height);
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(source, 0, 0);
    source.close();
  }
  const { width, height } = canvas;
  if (action === 'mask') {
    select = pointSelector(canvas, progress);
    if (manual) return { mask: new Uint8ClampedArray(width * height), width, height };
    try {
      return { mask: await separate(canvas, progress, mobile), width, height };
    } catch (error) {
      console.warn('Ritaglio manuale', error);
      return { mask: new Uint8ClampedArray(width * height), width, height,
        warning: 'Ritaglio automatico non disponibile. Prova i punti o il pennello Aggiungi.' };
    }
  }
  if (action === 'points') {
    try { return { mask: await select(points) }; }
    catch { throw new Error('SlimSAM non disponibile. Riprova o usa il pennello.'); }
  }
  if (action === 'layers') return layers(canvas, mask, progress, cleanup, subject);
  let base, warning;
  if (action === 'hd') {
    const [w, h] = hdSize(width, height);
    if (!fast) {
      try { canvas = await upscale(canvas, progress, mobile); }
      catch (error) {
        console.warn('HD WebGL', error);
        warning = 'IA non disponibile. Ho usato il miglioramento WebGL.';
      }
    }
    if (fast || warning) {
      progress('Elaborazione WebGL…');
      try { canvas = webglUpscale(canvas, w, h); }
      catch { throw new Error('HD non disponibile. Controlla la rete e il supporto WebGL.'); }
    }
    base = await canvas.convertToBlob();
  }
  if (!raw) return { blob: base, base, warning, width, height };
  progress('Regolo luce e dettagli…', 65);
  const ctx = canvas.getContext('2d');
  const im = ctx.getImageData(0, 0, canvas.width, canvas.height);
  sport(im.data, im.width, im.height, raw);
  ctx.putImageData(im, 0, 0);
  return { blob: await canvas.convertToBlob(), base, warning, width, height };
}

self.onmessage = async ({ data }) => {
  try {
    const result = await processPhoto(data);
    self.postMessage({ result }, result.mask ? [result.mask.buffer] : []);
  } catch (error) {
    self.postMessage({ error: error.name === 'Error' ? error.message : 'Impossibile elaborare questa foto. Prova un file più piccolo.' });
  }
};
