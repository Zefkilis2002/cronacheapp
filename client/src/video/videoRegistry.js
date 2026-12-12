// Registro dei video in memoria: mediaId → Blob, object URL e <video>.
// I progetti conoscono solo `mediaId`; qui si recupera il file (da memoria o
// da IndexedDB) e si crea l'elemento che Konva disegna. Gli elementi dei video
// non più usati vengono fermati e il loro URL revocato.
import { useSyncExternalStore } from 'react';
import * as store from '../utils/projectStore';
import { collectMediaIds } from './videoItem';
import { decodeErrorMessage } from './videoLimits';

const entries = new Map();
const listeners = new Set();
const frameListeners = new Set();
let version = 0;

const emit = () => { version += 1; listeners.forEach(listener => listener()); };
const emitFrame = () => frameListeners.forEach(listener => listener());

export const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
/** Un fotogramma nuovo è pronto (caricato o dopo uno spostamento). */
export const onVideoFrame = listener => { frameListeners.add(listener); return () => frameListeners.delete(listener); };

export const newMediaId = () => `media-${window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`}`;

function createElement(entry) {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  entry.url = URL.createObjectURL(entry.blob);
  video.addEventListener('loadeddata', () => {
    entry.status = 'ready';
    makeThumb(entry);
    emit();
    emitFrame();
  });
  video.addEventListener('seeked', emitFrame);
  video.addEventListener('error', () => {
    entry.status = 'error';
    entry.error = decodeErrorMessage(entry.meta?.codec);
    emit();
  });
  video.src = entry.url;
  entry.video = video;
  entry.status = 'loading';
  // iOS carica i fotogrammi solo dopo un «play»: muto e subito in pausa.
  video.load();
}

function makeThumb(entry) {
  const { video } = entry;
  try {
    const width = 160;
    const height = Math.max(1, Math.round(width * (video.videoHeight / video.videoWidth || 1)));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(video, 0, 0, width, height);
    entry.thumb = canvas.toDataURL('image/jpeg', 0.7);
  } catch {
    entry.thumb = null;
  }
}

/** Aggiunge un file appena caricato (e lo salva in IndexedDB). */
export async function registerBlob(mediaId, blob, meta = {}) {
  release(mediaId);
  const entry = { mediaId, blob, meta, status: 'loading', video: null, url: null, thumb: null, error: null, saved: false };
  entries.set(mediaId, entry);
  createElement(entry);
  emit();
  if (!store.isStoreAvailable()) return { saved: false };
  try {
    await store.putMedia({ id: mediaId, blob, meta, createdAt: Date.now() });
    entry.saved = true;
    return { saved: true };
  } catch (error) {
    console.error('Video non salvato in locale:', error);
    return { saved: false, error };
  }
}

/** Voce del registro; se manca, la cerca in IndexedDB. */
export function getEntry(mediaId) {
  if (!mediaId) return null;
  let entry = entries.get(mediaId);
  if (!entry) {
    entry = { mediaId, blob: null, status: 'loading', video: null, url: null, thumb: null, error: null };
    entries.set(mediaId, entry);
    load(entry);
  } else if (entry.blob && !entry.video && entry.status !== 'error') {
    createElement(entry);
  }
  return entry;
}

async function load(entry) {
  try {
    const record = store.isStoreAvailable() ? await store.getMedia(entry.mediaId) : null;
    if (entries.get(entry.mediaId) !== entry) return;
    if (!record?.blob) {
      entry.status = 'missing';
    } else {
      entry.blob = record.blob;
      entry.meta = record.meta || {};
      entry.saved = true;
      createElement(entry);
    }
  } catch (error) {
    console.error('Video non letto dall’archivio locale:', error);
    entry.status = 'missing';
  }
  emit();
}

/** Ferma il video e libera elemento e URL; il Blob resta per «Annulla». */
export function unload(mediaId) {
  const entry = entries.get(mediaId);
  if (!entry?.video) return;
  const { video, url } = entry;
  video.pause();
  video.removeAttribute('src');
  video.load();
  URL.revokeObjectURL(url);
  entry.video = null;
  entry.url = null;
  if (entry.status === 'ready' || entry.status === 'loading') entry.status = entry.blob ? 'idle' : 'missing';
  emit();
}

export function release(mediaId) {
  unload(mediaId);
  entries.delete(mediaId);
}

/** Tiene caricati solo i video usati ora; gli altri si fermano. */
export function retainOnly(ids) {
  entries.forEach((entry, mediaId) => { if (!ids.has(mediaId)) unload(mediaId); });
}

export function pauseAll() {
  entries.forEach(entry => entry.video?.pause());
}

function snapshot(mediaId) {
  const entry = mediaId ? entries.get(mediaId) : null;
  return entry ? `${version}:${entry.status}` : `${version}:none`;
}

/** Stato del video per un componente React (si aggiorna da solo). */
export function useVideoEntry(mediaId) {
  useSyncExternalStore(subscribe, () => snapshot(mediaId));
  return mediaId ? getEntry(mediaId) : null;
}

/**
 * Cancella i video che nessuna bozza o progetto usa più. `keep` sono gli id
 * ancora in memoria (es. raggiungibili con «Annulla» nella sessione).
 */
export async function collectGarbage(keep = new Set()) {
  if (!store.isStoreAvailable()) return 0;
  const [drafts, projects, ids] = await Promise.all([store.listDrafts(), store.listProjects(), store.listMediaIds()]);
  const used = new Set(keep);
  entries.forEach((entry, mediaId) => used.add(mediaId));
  [...drafts, ...projects].forEach(record => collectMediaIds(record.data, used));
  const unused = ids.filter(id => !used.has(id));
  await Promise.all(unused.map(id => store.deleteMedia(id)));
  return unused.length;
}
