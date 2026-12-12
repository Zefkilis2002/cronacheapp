// Limiti dei video caricati e messaggi per l'utente.
import { formatTime } from './videoTime';

const MB = 1024 * 1024;

export const LIMITS = {
  desktop: { maxDuration: 90, maxBytes: 300 * MB, maxVideos: 3, maxSide: 3840 },
  mobile: { maxDuration: 90, maxBytes: 150 * MB, maxVideos: 2, maxSide: 3840 },
};

const EXTENSIONS = /\.(mp4|m4v|mov|webm)$/i;
const TYPES = /^video\/(mp4|quicktime|webm|x-m4v)$/i;
export const ACCEPT = 'video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm';

/** Telefono o dispositivo con poca memoria: limiti più stretti. */
export function isConstrainedDevice(nav = typeof navigator !== 'undefined' ? navigator : {}, match = typeof window !== 'undefined' ? window.matchMedia : null) {
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) return true;
  try {
    return Boolean(match && match('(pointer: coarse)').matches);
  } catch {
    return false;
  }
}

export const currentLimits = () => (isConstrainedDevice() ? LIMITS.mobile : LIMITS.desktop);

export function isVideoFile(file) {
  if (!file) return false;
  const type = file.type || '';
  if (TYPES.test(type)) return true;
  // Alcuni sistemi non danno il tipo ai .mov o li segnano come binari generici.
  return EXTENSIONS.test(file.name || '') && (!type || type.startsWith('video/') || type === 'application/octet-stream');
}

const megabytes = bytes => `${Math.round(bytes / MB)} MB`;

/** Controlli sul file prima di leggerlo: tipo, peso e numero di video. */
export function checkVideoFile(file, existingVideos = 0, limits = currentLimits()) {
  if (!isVideoFile(file)) return 'Formato non supportato: usa un video MP4, MOV o WebM.';
  if (existingVideos >= limits.maxVideos) return `Puoi usare al massimo ${limits.maxVideos} video per grafica su questo dispositivo. Rimuovine uno per aggiungerne un altro.`;
  if (file.size > limits.maxBytes) return `Il video pesa ${megabytes(file.size)}: il limite è ${megabytes(limits.maxBytes)}. Accorcialo o esportalo a una risoluzione più bassa (1080p).`;
  return null;
}

/** Controlli dopo aver letto le informazioni del video. */
export function checkVideoInfo(info, limits = currentLimits()) {
  if (!info || !(info.duration > 0)) return 'Il video non ha una durata leggibile: prova a esportarlo di nuovo in MP4.';
  if (!(info.width > 0 && info.height > 0)) return 'Il video non contiene immagini leggibili.';
  if (Math.max(info.width, info.height) > limits.maxSide) return `Risoluzione ${info.width}×${info.height} troppo alta: il massimo è 4K (3840 px). Esportalo in 1080p o 4K.`;
  if (info.duration > limits.maxDuration + 0.5) return `Il video dura ${formatTime(info.duration, 0)}: il limite è ${formatTime(limits.maxDuration, 0)}. Taglialo prima di caricarlo.`;
  return null;
}

const CODEC_NAMES = { avc: 'H.264', hevc: 'HEVC (H.265)', vp8: 'VP8', vp9: 'VP9', av1: 'AV1', prores: 'ProRes' };

/** Messaggio quando il browser non sa decodificare il video. */
export function decodeErrorMessage(codec) {
  const name = CODEC_NAMES[codec] || (codec ? codec.toUpperCase() : null);
  if (codec === 'hevc') {
    return 'Questo video è in HEVC (H.265), il formato «Alta efficienza» dell’iPhone, e questo browser non riesce a leggerlo. ' +
      'Soluzioni: su iPhone imposta Impostazioni › Fotocamera › Formati › «Più compatibile» e registra di nuovo; ' +
      'oppure condividi il video da Foto con «Opzioni › Più compatibile»; oppure usa Safari o Chrome/Edge aggiornati su un PC con decodifica HEVC.';
  }
  if (codec === 'prores') return 'Questo video è in ProRes, che i browser non leggono. Esportalo in MP4 (H.264) e riprova.';
  if (name) return `Questo browser non riesce a leggere video ${name}. Convertilo in MP4 (H.264) oppure prova con Chrome o Edge aggiornati.`;
  return 'Questo browser non riesce a leggere il video. Convertilo in MP4 (H.264) e riprova.';
}
