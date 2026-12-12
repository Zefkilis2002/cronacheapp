export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const sigmoid = x => 1 / (1 + Math.exp(-x));

// Campiona i logits al centro del pixel. Per SAM si esclude il padding destro/inferiore.
export function expandMask(logits, side, w, h, usedW = side, usedH = side) {
  const mask = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    const v = clamp((y + 0.5) * usedH / h - 0.5, 0, side - 1);
    const top = Math.floor(v), bottom = Math.min(top + 1, side - 1), dy = v - top;
    for (let x = 0; x < w; x++) {
      const u = clamp((x + 0.5) * usedW / w - 0.5, 0, side - 1);
      const left = Math.floor(u), right = Math.min(left + 1, side - 1), dx = u - left;
      const a = logits[top * side + left] * (1 - dx) + logits[top * side + right] * dx;
      const b = logits[bottom * side + left] * (1 - dx) + logits[bottom * side + right] * dx;
      mask[y * w + x] = clamp((sigmoid(a + dy * (b - a)) - 0.018) / 0.964) * 255;
    }
  }
  return mask;
}

// Chiudi solo le piccole cavità isolate. Conserva gli spazi fra braccia e busto.
export function fillHoles(mask, w, h, limit = Math.max(12, Math.round(w * h / 20000))) {
  const visited = new Uint8Array(mask.length);
  const queue = new Uint32Array(mask.length);
  for (let i = 0; i < mask.length; i++) {
    if (visited[i] || mask[i] >= 180) continue;
    let size = 1, enclosed = true;
    queue[0] = i;
    visited[i] = 1;
    for (let j = 0; j < size; j++) {
      const p = queue[j], x = p % w;
      if (!x || x === w - 1 || p < w || p >= mask.length - w) enclosed = false;
      for (let d = 0; d < 4; d++) {
        if ((d === 0 && !x) || (d === 1 && x === w - 1)) continue;
        const q = p + (d === 0 ? -1 : d === 1 ? 1 : d === 2 ? -w : w);
        if (!visited[q] && mask[q] < 180) {
          queue[size++] = q;
          visited[q] = 1;
        }
      }
    }
    if (enclosed && size <= limit) for (let j = 0; j < size; j++) mask[queue[j]] = 255;
  }
  return mask;
}

// Stima F e B locali lungo otto raggi e proietta C sul segmento B–F.
// Poco contrasto: privilegia la rete. Sul bordo non binarizzare i capelli.
export function refine(mask, rgba, w, h) {
  const out = mask.slice();
  const radius = Math.max(4, Math.ceil(Math.max(w, h) / 200));
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || mask[i] === 255) continue;
    const x = i % w, y = Math.floor(i / w);
    let f = -1, b = -1;
    for (let r = 1; r <= radius && (f < 0 || b < 0); r++) {
      for (let dy = -r; dy <= r; dy += r) {
        for (let dx = -r; dx <= r; dx += r) {
          if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
          const j = i + dx + dy * w;
          if (f < 0 && mask[j] > 245) f = j;
          if (b < 0 && mask[j] < 10) b = j;
        }
      }
    }
    if (f < 0 || b < 0) continue;
    let dot = 0, norm = 0;
    for (let c = 0; c < 3; c++) {
      const delta = rgba[f * 4 + c] - rgba[b * 4 + c];
      norm += delta * delta;
      dot += (rgba[i * 4 + c] - rgba[b * 4 + c]) * delta;
    }
    const a = mask[i] / 255;
    out[i] = 255 * (a + (clamp(dot / (norm + 1)) - a) * norm / (norm + 1200) * 3 * a * (1 - a));
  }
  return out;
}

export function cutout(rgba, bg, mask) {
  const result = rgba.slice();
  for (let i = 0; i < mask.length; i++) {
    const a = mask[i] / 255, p = 4 * i;
    result[p + 3] *= a;
    if (a === 0 || a === 1) continue;
    // Inversione regolarizzata per non amplificare il rumore con alpha basso.
    for (let c = p; c < p + 3; c++) {
      const spill = (rgba[c] - bg[c]) * (1 - a) * a / (a * a + 0.035);
      result[c] += clamp(spill, -70, 70);
    }
  }
  return result;
}
