/* global BigInt, BigInt64Array */
import { infer, pixels } from './models.js';
import { expandMask, fillHoles, refine, cutout } from './mask.js';
import { inpaint } from './inpaint.js';

const side = 1024;
const dims = [1, 3, side, side];

export async function separate(canvas, progress, mobile) {
  const { width: w, height: h } = canvas;
  let mask;
  async function segment(key) {
    const light = key === 'light';
    const input = pixels(canvas, side, side, side, !light);
    if (light) for (let i = 0; i < input.length; i++) input[i] -= 0.5;
    return infer(key, progress, async (session, Tensor) => {
      const { output_image: output } = await session.run({ input_image: new Tensor('float32', input, dims) });
      const values = output.data;
      let min = Infinity, max = -Infinity;
      for (let i = 0; i < values.length; i++) {
        min = Math.min(min, values[i]);
        max = Math.max(max, values[i]);
      }
      if (!(max - min > 0.05)) throw new Error('Maschera uniforme');
      if (light) {
        for (let i = 0; i < values.length; i++) {
          const a = (values[i] - min) / (max - min);
          values[i] = Math.log((a + 1e-6) / (1 - a + 1e-6));
        }
      }
      return expandMask(values, side, w, h);
    });
  }
  if (!mobile && navigator.gpu) {
    try {
      const gpu = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (gpu && gpu.limits.maxStorageBufferBindingSize >= 1024 ** 3) {
        mask = await segment(gpu.features.has('shader-f16') ? 'half' : 'cut');
      }
    } catch (error) {
      console.warn('Passo a ISNet', error);
    }
  }
  if (!mask) mask = await segment('light');
  progress('Rifinisco i bordi…', 90);
  const rgba = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  return refine(fillHoles(mask, w, h), rgba, w, h);
}

// Un solo embedding per foto e solo su richiesta. Il decoder restituisce tre
// candidati: scegli il migliore che rispetta i punti di inclusione/esclusione.
export function pointSelector(canvas, progress) {
  const { width: w, height: h } = canvas;
  const scale = side / Math.max(w, h);
  const width = Math.max(1, Math.round(w * scale)), height = Math.max(1, Math.round(h * scale));
  let embeddings;
  return async points => {
    if (!embeddings) {
      const input = pixels(canvas, width, height, side);
      embeddings = await infer('encoder', progress, (session, Tensor) =>
        session.run({ pixel_values: new Tensor('float32', input, dims) }));
    }
    const coords = points.flatMap(p => [p.x * width / w, p.y * height / h]);
    const labels = points.map(p => BigInt(p.positive ? 1 : 0));
    const mask = await infer('decoder', progress, async (session, Tensor) => {
      const result = await session.run({
        ...embeddings,
        input_points: new Tensor('float32', Float32Array.from(coords), [1, 1, points.length, 2]),
        input_labels: new Tensor('int64', BigInt64Array.from(labels), [1, 1, points.length]),
      });
      const logits = result.pred_masks.data;
      const scores = Array.from(result.iou_scores.data, (score, i) => {
        for (let j = 0; j < points.length; j++) {
          const index = Math.floor(coords[j * 2 + 1] / 4) * 256 + Math.floor(coords[j * 2] / 4);
          if ((logits[i * 65536 + index] > 0) !== points[j].positive) score -= 1;
        }
        return score;
      });
      const start = scores.indexOf(Math.max(...scores)) * 65536;
      return expandMask(logits.subarray(start, start + 65536), 256, w, h, width / 4, height / 4);
    });
    return refine(mask, canvas.getContext('2d').getImageData(0, 0, w, h).data, w, h);
  };
}

// I tratti di pulizia allargano solo l'area da ricostruire. L'alpha del
// giocatore deve rimanere identico anche dopo più ritocchi dello sfondo.
export function backgroundMask(mask, cleanup, ctx) {
  if (!cleanup?.length) return mask;
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const { size, path } of cleanup) {
    ctx.beginPath();
    ctx.lineWidth = size;
    if (path.length === 2) {
      ctx.arc(path[0], path[1], size / 2, 0, 2 * Math.PI);
      ctx.fill();
    } else {
      ctx.moveTo(path[0], path[1]);
      for (let i = 2; i < path.length; i += 2) ctx.lineTo(path[i], path[i + 1]);
      ctx.stroke();
    }
  }
  const { width, height } = ctx.canvas;
  const overlay = ctx.getImageData(0, 0, width, height).data;
  const combined = mask.slice();
  for (let i = 0; i < combined.length; i++) {
    if (overlay[4 * i + 3]) combined[i] = 255;
  }
  return combined;
}

export async function layers(canvas, mask, progress, cleanup, subject) {
  if (!mask.some(a => a > 32)) throw new Error('Seleziona almeno un soggetto prima di applicare.');
  const { width: w, height: h } = canvas;
  const rgba = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  progress('Ricostruisco lo sfondo…', 20);
  const output = new OffscreenCanvas(w, h);
  const ctx = output.getContext('2d');
  const bg = inpaint(rgba, backgroundMask(mask, cleanup, ctx), w, h);
  ctx.putImageData(new ImageData(bg, w, h), 0, 0);
  const background = await output.convertToBlob({ type: 'image/png' });
  if (subject) return { subject, background };
  progress('Pulisco i bordi…', 75);
  ctx.putImageData(new ImageData(cutout(rgba, bg, mask), w, h), 0, 0);
  return { subject: await output.convertToBlob(), background };
}
