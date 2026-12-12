import { clamp } from './mask.js';

// Piramide push-pull. A ogni scala conserva campioni validi, interpola le
// lacune dalla scala più grossa e trasferisce dettaglio da zone adiacenti.
function reconstruct(data, known, w, h) {
  const out = data.slice();
  if (w === 1 && h === 1) return out;
  const cw = Math.ceil(w / 2), ch = Math.ceil(h / 2);
  const small = new Uint8ClampedArray(cw * ch * 4);
  const valid = new Uint8Array(cw * ch);
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const j = (y / 2) * cw + x / 2;
      let r = 0, g = 0, b = 0, n = 0;
      for (let v = y; v < y + 2 && v < h; v++) {
        for (let u = x; u < x + 2 && u < w; u++) {
          const i = v * w + u;
          if (!known[i]) continue;
          r += data[i * 4]; g += data[i * 4 + 1]; b += data[i * 4 + 2]; n++;
        }
      }
      if (!n) continue;
      valid[j] = 1;
      small[j * 4] = r / n; small[j * 4 + 1] = g / n; small[j * 4 + 2] = b / n;
    }
  }
  const base = reconstruct(small, valid, cw, ch);
  const sample = (x, y, c) => {
    const bx = (x - 0.5) / 2, by = (y - 0.5) / 2;
    const u = Math.floor(bx), v = Math.floor(by);
    const l = Math.max(0, u), r = Math.min(cw - 1, u + 1);
    const t = Math.max(0, v) * cw, b = Math.min(ch - 1, v + 1) * cw;
    const dx = bx - u, dy = by - v;
    return (base[4 * (t + l) + c] * (1 - dx) + base[4 * (t + r) + c] * dx) * (1 - dy)
      + (base[4 * (b + l) + c] * (1 - dx) + base[4 * (b + r) + c] * dx) * dy;
  };
  // Interpolazione della sola componente a bassa frequenza. Rilassa i
  // raccordi ad ogni scala senza toccare i pixel realmente osservati.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (known[i]) continue;
      for (let c = 0; c < 3; c++) out[4 * i + c] = sample(x, y, c);
      out[4 * i + 3] = 255;
    }
  }
  for (let pass = 0; pass < 4; pass++) {
    for (let y = 0; y < h; y++) {
      for (let x = (pass + y) % 2; x < w; x += 2) {
        const i = y * w + x;
        if (known[i]) continue;
        const l = x ? -4 : 0, r = x + 1 < w ? 4 : 0;
        const t = y ? -4 * w : 0, b = y + 1 < h ? 4 * w : 0;
        for (let j = 4 * i; j < 4 * i + 3; j++) {
          out[j] = (out[j + l] + out[j + r] + out[j + t] + out[j + b]) / 4;
        }
      }
    }
  }
  return out;
}

// Ripristina la trama con piccoli campioni sovrapposti. La ricerca usa
// solo finestre interamente esterne alla maschera, mai pixel sintetizzati.
function texture(data, known, bg, w, h) {
  const step = clamp(Math.round(Math.min(w, h) / 70), 8, 24);
  const cols = Math.ceil(w / step) + 1, rows = Math.ceil(h / step) + 1;
  const donors = [];
  for (let y = step; y + step < h; y += step) {
    for (let x = step; x + step < w; x += step) {
      let valid = true;
      for (let dy = -step; dy <= step && valid; dy++) {
        const pos = (y + dy) * w + x;
        for (let i = pos - step; i <= pos + step; i++) {
          if (!known[i] || data[4 * i + 3] < 250) { valid = false; break; }
        }
      }
      if (valid) donors.push(y * w + x);
    }
  }
  if (!donors.length) return;
  const offsets = new Int32Array(cols * rows);
  const strengths = new Float32Array(cols * rows);
  const sample = Math.floor(step / 2);
  const probes = [0, -sample, sample, -sample * w, sample * w];
  // Stessa foto e stessa maschera devono produrre gli stessi due livelli.
  let seed = 7241;
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const x = gx * step, y = gy * step, i = gy * cols + gx;
      const center = clamp(y, sample, h - sample - 1) * w + clamp(x, sample, w - sample - 1);
      let best = Infinity;
      for (let k = 0; k < Math.min(48, donors.length); k++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const donor = donors[donors.length <= 48 ? k : seed % donors.length];
        // Una zona alla stessa altezza tende a contenere lo stesso materiale.
        let cost = 1200 * ((Math.floor(donor / w) - y) / h) ** 2 + 120 * ((donor % w - x) / w) ** 2;
        for (const delta of probes) {
          for (let c = 0; c < 3; c++) {
            const diff = data[4 * (donor + delta) + c] - bg[4 * (center + delta) + c];
            cost += diff * diff / 15;
          }
          if (cost >= best) break;
        }
        if (cost < best) {
          best = cost;
          offsets[i] = donor - (y * w + x);
        }
      }
      strengths[i] = 0.65 / (1 + best / 550);
    }
  }
  // Sovrapposizione bilineare. Solo il dettaglio locale passa al risultato,
  // così una maglia o un volto non si ripetono per intero nel foro.
  for (let y = 0; y < h; y++) {
    const gy = Math.floor(y / step), fy = y / step - gy;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (known[i]) continue;
      const gx = Math.floor(x / step), fx = x / step - gx;
      let detail = 0;
      for (let k = 0; k < 4; k++) {
        const g = gy * cols + gx + (k & 1) + (k > 1 ? cols : 0);
        const weight = (k & 1 ? fx : 1 - fx) * (k > 1 ? fy : 1 - fy) * strengths[g];
        if (!weight) continue;
        const p = i + offsets[g];
        const radius = Math.min(3, step - Math.abs(x - (gx + (k & 1)) * step),
          step - Math.abs(y - (gy + (k > 1 ? 1 : 0)) * step));
        const hi = data[4 * p + 1] - (data[4 * (p - radius) + 1] + data[4 * (p + radius) + 1]
          + data[4 * (p - radius * w) + 1] + data[4 * (p + radius * w) + 1]) / 4;
        detail += weight * clamp(hi, -24, 24);
      }
      detail *= Math.min(1, bg[4 * i + 1] / 65);
      for (let c = 0; c < 3; c++) bg[4 * i + c] += detail;
    }
  }
}

export function inpaint(rgba, mask, w, h) {
  const known = new Uint8Array(mask.length).fill(1);
  // Margine per non ricampionare il bordo colorato del soggetto.
  const pad = Math.max(1, Math.round(Math.max(w, h) / 240));
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      if (mask[y * w + x] < 5) { x++; continue; }
      const start = x;
      while (x < w && mask[y * w + x] >= 5) x++;
      for (let v = Math.max(0, y - pad); v <= Math.min(h - 1, y + pad); v++) {
        known.fill(0, v * w + Math.max(0, start - pad), v * w + Math.min(w, x + pad));
      }
    }
  }
  if (!known.includes(1)) throw new Error('Lascia visibile una parte di sfondo con Togli.');
  // Mantieni il margine ricostruito anche dove la rete ha azzerato alpha:
  // reinserire quei pixel reintrodurrebbe la sagoma dopo lo spostamento.
  const bg = reconstruct(rgba, known, w, h);
  texture(rgba, known, bg, w, h);
  return bg;
}
