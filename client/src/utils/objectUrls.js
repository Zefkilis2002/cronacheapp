// Gli URL sostituiti restano validi per «annulla»; oltre il limite i più vecchi
// vengono revocati, così la memoria resta limitata.
const LIMIT = 12;
const retired = [];

export function retireObjectUrl(url) {
  if (!url || !url.startsWith('blob:')) return;
  retired.push(url);
  while (retired.length > LIMIT) URL.revokeObjectURL(retired.shift());
}
