import { clamp } from './mask.js';

// Luminanza e contrasto su due scale, senza amplificare rumore JPEG e contorni forti.
export function sport(rgba, w, h, intensity) {
  const amount = clamp(intensity / 100);
  if (!amount) return;
  const y = new Uint8ClampedArray(w * h);
  const gains = [0, 0, 0];
  let neutrals = 0;
  for (let i = 0; i < y.length; i++) {
    const p = i * 4, r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
    y[i] = 0.213 * r + 0.715 * g + 0.072 * b;
    if (y[i] < 105 || y[i] > 232 || rgba[p + 3] < 240 || Math.max(r,g,b) - Math.min(r,g,b) > 24) continue;
    neutrals++;
    for (let k = 0; k < 3; k++) gains[k] += y[i] - rgba[p + k];
  }
  for (let k = 0; k < 3; k++) gains[k] = clamp(gains[k] / Math.max(neutrals, y.length * 0.015) / 280, -0.035, 0.035);
  const radius = clamp(Math.round(Math.min(w,h) / 145), 2, 12);
  for (let i = 0; i < y.length; i++) {
    const p = 4 * i;
    if (!rgba[p + 3]) continue;
    const x = i % w, row = Math.floor(i / w), l = y[i];
    let detail = 0, clarity = 0;
    for (let k = 0; k < 2; k++) {
      const d = k ? radius : 1;
      if (x < d || x + d >= w || row < d || row + d >= h) continue;
      let sum = 0;
      for (let dy = -d; dy <= d; dy += d) {
        for (let dx = -d; dx <= d; dx += d) {
          const j = i + dx + dy * w, diff = l - y[j];
          if (rgba[j * 4 + 3] < 200) continue;
          sum += diff / (1 + diff * diff / (k ? 2400 : 1250));
        }
      }
      if (k) clarity = sum / 8;
      else detail = sum / 8;
    }
    const t = l / 255;
    const low = clamp(1 - t * 1.65), high = clamp((t - 0.52) * 2.08);
    const tone = 50 * low * (1 - low) - 36 * high * (1 - high) + 10 * (t - 0.5) * 4 * t * (1 - t);
    const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
    const skin = r > g && g > b && r - b > 12 && r - g < 95;
    const texture = clamp(Math.abs(detail) / 4) * detail * 0.86 + clarity * 0.42;
    const delta = tone + clamp(texture, -13, 13) * clamp(l / 55) * (skin ? 0.62 : 1);
    const vibrance = (skin ? 0.032 : 0.19) * clamp(1 - (Math.max(r,g,b) - Math.min(r,g,b)) / 192);
    for (let c = 0; c < 3; c++) {
      const v = rgba[p + c];
      rgba[p + c] = v + amount * (delta + (v - l) * vibrance + gains[c] * v);
    }
  }
}
