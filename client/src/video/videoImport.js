// Dal file (scelto, trascinato, incollato o scaricato da Instagram) a una voce
// video pronta per il canvas. Gli errori sono già messaggi per l'utente.
import { checkVideoFile, checkVideoInfo } from './videoLimits';
import { probeVideo } from './videoProbe';
import { newMediaId, registerBlob } from './videoRegistry';
import { createVideoItem } from './videoItem';

let persistAsked = false;

async function storageWarning(size) {
  try {
    if (!persistAsked && navigator.storage?.persist) {
      persistAsked = true;
      navigator.storage.persist().catch(() => {});
    }
    const estimate = await navigator.storage?.estimate?.();
    if (estimate && estimate.quota - estimate.usage < size * 1.2) {
      return 'Spazio locale quasi esaurito: il video si può usare ora, ma potrebbe non restare nella bozza.';
    }
  } catch {
    /* stima non disponibile */
  }
  return null;
}

/**
 * @param {Blob} blob file del video
 * @param {{name?: string, existingVideos: number, stage: {width: number, height: number}, onStatus?: (text: string) => void}} options
 * @returns {Promise<{item: object, warnings: string[]}>}
 */
export async function importVideo(blob, { name = '', existingVideos, stage, onStatus = () => {} }) {
  const fileLike = { name: name || blob.name || '', type: blob.type, size: blob.size };
  const problem = checkVideoFile(fileLike, existingVideos);
  if (problem) throw new Error(problem);
  onStatus('Leggo il video…');
  const probe = await probeVideo(blob);
  if (!probe.ok) throw new Error(probe.message);
  const infoProblem = checkVideoInfo(probe.info);
  if (infoProblem) throw new Error(infoProblem);
  const warnings = [];
  const space = await storageWarning(blob.size);
  if (space) warnings.push(space);
  onStatus('Salvo il video in locale…');
  const mediaId = newMediaId();
  const { saved } = await registerBlob(mediaId, blob, { ...probe.info, name: fileLike.name, size: blob.size, type: blob.type });
  if (!saved && !space) warnings.push('Il video non è stato salvato in locale: riaprendo la bozza dovrai ricaricarlo.');
  if (!probe.info.exportable) warnings.push('Questo browser mostra il video ma non può esportarlo fotogramma per fotogramma: per lo scaricamento userò la registrazione in tempo reale.');
  const item = createVideoItem({ mediaId, info: probe.info, stage, name: fileLike.name });
  return { item, warnings };
}

/** Sostituisce il file di un video mancante mantenendo taglio e posizione. */
export async function reloadVideo(blob, item) {
  const problem = checkVideoFile({ name: blob.name || '', type: blob.type, size: blob.size }, 0);
  if (problem) throw new Error(problem);
  const probe = await probeVideo(blob);
  if (!probe.ok) throw new Error(probe.message);
  const infoProblem = checkVideoInfo(probe.info);
  if (infoProblem) throw new Error(infoProblem);
  await registerBlob(item.mediaId, blob, { ...probe.info, name: blob.name || '', size: blob.size, type: blob.type });
  return probe.info;
}
