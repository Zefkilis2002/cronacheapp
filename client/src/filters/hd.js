import { infer, pixels } from './models.js';
import { clamp } from './mask.js';

// Mantieni il rapporto originale dentro il rettangolo di esportazione.
export function hdSize(w, h) {
  const scale = Math.max(1, Math.min(2, 1440 / w, 1800 / h));
  return [Math.round(w * scale), Math.round(h * scale)];
}

// Il bordo esterno non ha bisogno di sovrapposizione. La zona utile
// termina a metà tra due finestre, anche se l'ultima è molto sovrapposta.
export function tilePlan(length, size, pad = 8) {
  const starts = [0];
  const stride = size - 2 * pad;
  if (stride <= 0) throw new RangeError('Margine troppo grande');
  while (starts[starts.length - 1] + size < length) {
    starts.push(Math.min(length - size, starts[starts.length - 1] + stride));
  }
  let end = 0;
  return starts.map((offset, index) => {
    const start = end;
    end = index + 1 === starts.length ? length : Math.floor((offset + size + starts[index + 1]) / 2);
    return { start, end, offset };
  });
}

export async function upscale(source, progress, mobile) {
  const { width: w, height: h } = source;
  const [width, height] = hdSize(w, h);
  if (width === w && height === h) return source;
  return infer('hd', progress, async (session, Tensor, backend) => {
    const target = new OffscreenCanvas(width, height);
    const dst = target.getContext('2d');
    dst.imageSmoothingQuality = 'high';
    // Ogni tassello ha contesto extra, scartato prima di ricomporre.
    const size = mobile ? 64 : 128;
    const columns = tilePlan(w, size), rows = tilePlan(h, size);
    const tile = new OffscreenCanvas(size, size);
    const ctx = tile.getContext('2d', { willReadFrequently: true });
    const output = new OffscreenCanvas(size * 2, size * 2);
    const out = output.getContext('2d', { willReadFrequently: true });
    const total = columns.length * rows.length;
    let count = 0;
    const advance = () => progress('Miglioro i dettagli con ' + backend + '.', Math.round(++count * 100 / total));
    for (const { start: y, end: bottom, offset: sy } of rows) {
      for (const { start: x, end: right, offset: sx } of columns) {
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(source, sx, sy, size, size, 0, 0, size, size);
        const input = pixels(tile, size, size, size, false, true);
        if (!input) {
          advance();
          continue;
        }
        const tensor = new Tensor('float32', input, [1, 3, size, size]);
        const { reconstruction } = await session.run({ pixel_values: tensor });
        const values = reconstruction.data, n = size * size * 4;
        if (values.length !== 3 * n || !Number.isFinite(values[0])) throw new Error('Risultato HD non valido');
        out.clearRect(0, 0, size * 2, size * 2);
        out.drawImage(tile, 0, 0, size * 2, size * 2);
        const im = out.getImageData(0, 0, size * 2, size * 2);
        for (let i = 0; i < n; i++) {
          // Limita le variazioni spurie su pelle, scritte e bordi trasparenti.
          const weight = im.data[i * 4 + 3] / 255;
          for (let c = 0; c < 3; c++) {
            const j = i * 4 + c;
            im.data[j] += weight * clamp(255 * values[c * n + i] - im.data[j], -35, 35);
          }
        }
        reconstruction.dispose();
        tensor.dispose();
        out.putImageData(im, 0, 0);
        const dx = Math.round(x * width / w), dy = Math.round(y * height / h);
        // Le finestre di scrittura sono intere, la scala di campionamento
        // resta unica anche quando il rapporto di export è frazionario.
        const dw = Math.round(right * width / w) - dx, dh = Math.round(bottom * height / h) - dy;
        dst.drawImage(output, (dx * w / width - sx) * 2, (dy * h / height - sy) * 2,
          dw * w / width * 2, dh * h / height * 2, dx, dy, dw, dh);
        advance();
      }
    }
    return target;
  });
}
