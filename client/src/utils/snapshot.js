// Conversione dello stato di un editor in un documento salvabile e viceversa.
// - blob: URL  ->  { __blob: Blob } (IndexedDB) oppure data URL (file JSON)
// - i dati importati vengono accettati solo se compatibili con il template

export const SCHEMA_VERSION = 1;
export const APP_ID = 'cronacheapp';

const isPlainObject = value => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
const isBlob = value => typeof Blob !== 'undefined' && value instanceof Blob;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** `cache` (Map url -> Blob) conserva i file anche dopo la revoca dell'URL. */
export async function packSnapshot(value, cache = new Map(), pending = new Map()) {
  if (typeof value === 'string') {
    if (!value.startsWith('blob:')) return value;
    if (!cache.has(value)) {
      try {
        // src, originalSrc e hdSrc possono condividere lo stesso URL. Anche
        // durante la prima lettura parallela devono produrre lo stesso Blob.
        if (!pending.has(value)) pending.set(value, fetch(value).then(response => response.blob()));
        cache.set(value, await pending.get(value));
      } catch {
        return null;
      }
    }
    return { __blob: cache.get(value) };
  }
  if (typeof value === 'function') return undefined;
  if (Array.isArray(value)) return Promise.all(value.map(item => packSnapshot(item, cache, pending)));
  if (isPlainObject(value)) {
    const entries = await Promise.all(Object.entries(value)
      .filter(([, item]) => typeof item !== 'function')
      .map(async ([key, item]) => [key, await packSnapshot(item, cache, pending)]));
    return Object.fromEntries(entries);
  }
  return value;
}

/** Ricrea gli object URL; lo stesso Blob produce sempre lo stesso URL. */
export function unpackSnapshot(value, cache = new Map(), urls = new Map()) {
  if (Array.isArray(value)) return value.map(item => unpackSnapshot(item, cache, urls));
  if (!isPlainObject(value)) return value;
  if (isBlob(value.__blob)) {
    if (!urls.has(value.__blob)) {
      const url = URL.createObjectURL(value.__blob);
      urls.set(value.__blob, url);
      cache.set(url, value.__blob);
    }
    return urls.get(value.__blob);
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, unpackSnapshot(item, cache, urls)]));
}

const blobToDataUrl = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

export async function toPortable(value) {
  if (Array.isArray(value)) return Promise.all(value.map(toPortable));
  if (!isPlainObject(value)) return value;
  if (isBlob(value.__blob)) return blobToDataUrl(value.__blob);
  const entries = await Promise.all(Object.entries(value).map(async ([key, item]) => [key, await toPortable(item)]));
  return Object.fromEntries(entries);
}

function clean(value, depth = 0) {
  if (depth > 12) return undefined;
  if (typeof value === 'string') return /^\s*(javascript|vbscript):/i.test(value) ? '' : value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (Array.isArray(value)) return value.slice(0, 200).map(item => clean(item, depth + 1)).filter(item => item !== undefined);
  if (isPlainObject(value)) {
    if (isBlob(value.__blob)) return { __blob: value.__blob };
    return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !FORBIDDEN_KEYS.has(key))
      .map(([key, item]) => [key, clean(item, depth + 1)])
      .filter(([, item]) => item !== undefined));
  }
  return value;
}

const kind = value => (Array.isArray(value) ? 'array' : isBlob(value?.__blob) ? 'string' : value === null ? 'null' : typeof value);

// I controlli HTML restituiscono spesso numeri come stringhe: sono equivalenti.
const compatible = (model, incoming) => {
  const expected = kind(model);
  const actual = kind(incoming);
  if (expected === actual) return true;
  if (expected === 'number') return actual === 'string' && incoming.trim() !== '' && Number.isFinite(Number(incoming));
  return expected === 'string' && actual === 'number';
};

const accepts = (model, incoming) => {
  if (model === null || model === undefined) return true;
  if (incoming === null) return typeof model === 'string';
  return compatible(model, incoming);
};

// Porta un valore scalare compatibile al tipo del modello: "1.5" diventa 1.5
// in un campo numerico e 3 diventa "3" in un campo di testo.
const toModelType = (model, value) => {
  if (typeof model === 'number' && typeof value === 'string') return Number(value);
  if (typeof model === 'string' && typeof value === 'number') return String(value);
  return value;
};

// Unisce i dati in ingresso al modello: chiavi mancanti restano ai valori del
// template, tipi incompatibili vengono scartati, quelli equivalenti convertiti.
function merge(model, incoming) {
  if (incoming === undefined) return model;
  if (model === null || model === undefined) return incoming;
  if (incoming === null) return typeof model === 'string' ? null : model;
  if (!compatible(model, incoming)) return model;
  if (Array.isArray(model)) {
    if (!model.length) return incoming;
    const objects = isPlainObject(model[0]);
    return incoming
      .filter(item => model[0] === null || compatible(model[0], item))
      .map((item, index) => {
        if (!objects) return toModelType(model[0], item);
        const merged = merge(model[index] || model[0], item);
        // Elementi aggiunti senza id: il modello non deve duplicare il proprio.
        if (!model[index] && 'id' in model[0] && !('id' in item)) merged.id = `${model[0].id}-i${index}`;
        return merged;
      });
  }
  if (isPlainObject(model) && !isBlob(incoming.__blob)) {
    const result = { ...model };
    Object.entries(incoming).forEach(([key, item]) => { result[key] = merge(model[key], item); });
    return result;
  }
  return toModelType(model, incoming);
}

/** Restituisce solo i campi noti e compatibili presenti in `data`. */
export function validateData(defaults, data) {
  if (!isPlainObject(data)) throw new Error('Il file non contiene dati di progetto.');
  const safe = clean(data);
  const result = {};
  Object.keys(defaults).forEach(key => {
    if (!(key in safe) || !accepts(defaults[key], safe[key])) return;
    result[key] = merge(defaults[key], safe[key]);
  });
  return result;
}

export function buildDocument(editor, data, name) {
  return { app: APP_ID, schema: SCHEMA_VERSION, editor, name, exportedAt: new Date().toISOString(), data };
}

export function parseDocument(text, editor) {
  let document;
  try {
    document = JSON.parse(text);
  } catch {
    throw new Error('Il file non è un JSON valido.');
  }
  if (!document || document.app !== APP_ID) throw new Error('Il file non è un progetto CronacheApp.');
  if (!Number.isInteger(document.schema) || document.schema > SCHEMA_VERSION) throw new Error('Il progetto richiede una versione più recente dell’app.');
  if (document.editor !== editor) throw new Error(`Questo progetto appartiene all’editor «${document.editor}».`);
  return document;
}

// Deep link: /squad#data=<JSON in base64url> oppure /squad#json=<JSON>.
// La seconda forma accetta il JSON così com'è (il browser lo codifica da solo):
// è la più semplice da scrivere per un assistente AI.
export function decodeLinkData(hash) {
  const raw = /[#&]json=(.+)$/.exec(hash || '');
  if (raw) {
    let text = raw[1];
    try { text = decodeURIComponent(text); } catch { /* già decodificato */ }
    return JSON.parse(text);
  }
  const match = /[#&]data=([A-Za-z0-9_-]+)/.exec(hash || '');
  if (!match) return null;
  const base64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}
