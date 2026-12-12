// Ricetta serializzabile: originale → eventuale base HD → RAW, una sola volta.
export function recipe(item) {
  const src = item?.src;
  const original = item?.originalSrc || src;
  const hd = item?.hdSrc || (item?._acr === 'hd' ? src : null);
  const raw = item?.rawIntensity ?? (item?._acr === 'sport' ? 100 : 0);
  return { original, hd, raw, removable: Boolean(src && original && src !== original) };
}

export function resetPhoto(item) {
  const { _acr, _revoke, rawIntensity, hdSrc, ...rest } = item;
  return { ...rest, src: recipe(item).original };
}

export function filteredPhoto(item, originalSrc, hdSrc, rawIntensity, src, width, height) {
  const next = { ...resetPhoto(item), originalSrc, src, hdSrc, rawIntensity };
  if (hdSrc && !item.hdSrc && width && height) {
    // Con HD cambia solo la densità di pixel, mai l'inquadratura sul canvas.
    next.displayWidth = item.displayWidth || width;
    next.displayHeight = item.displayHeight || height;
  }
  return next;
}

export function splitPhoto(item, subject, background, id) {
  const clean = resetPhoto(item);
  return [subject, background].map((src, index) => ({
    ...clean, id: 'bg-' + id + '-' + index, src, originalSrc: src,
    _layer: index ? 'background' : 'subject',
    blurRadius: index ? item.blurRadius || 0 : 0,
  }));
}
