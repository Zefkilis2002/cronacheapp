// Preferenze di esportazione condivise da tutti gli editor (Konva e DOM).
// I valori predefiniti riproducono il comportamento storico: JPG alla
// risoluzione di design di ogni template.
const KEY = 'cronacheapp.export';

export const FORMATS = {
  jpeg: { label: 'JPG', mime: 'image/jpeg', extension: 'jpg' },
  png: { label: 'PNG', mime: 'image/png', extension: 'png' },
  webp: { label: 'WebP', mime: 'image/webp', extension: 'webp' },
};

// width 0 = risoluzione originale del template.
export const WIDTHS = [
  { value: 0, label: 'Originale del template' },
  { value: 1080, label: '1080 px (Instagram)' },
  { value: 2160, label: '2160 px (2×)' },
];

export const DEFAULT_SETTINGS = { format: 'jpeg', width: 0, checks: true };

export function getExportSettings() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) || '{}');
    return {
      format: FORMATS[saved.format] ? saved.format : DEFAULT_SETTINGS.format,
      width: WIDTHS.some(option => option.value === saved.width) ? saved.width : DEFAULT_SETTINGS.width,
      checks: saved.checks !== false,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function setExportSettings(patch) {
  const next = { ...getExportSettings(), ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Navigazione privata o spazio esaurito: la preferenza vale solo ora.
  }
  return next;
}
