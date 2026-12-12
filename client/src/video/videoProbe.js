// Legge durata, dimensioni e codec di un video prima di usarlo, e verifica che
// il browser riesca davvero a mostrarlo. Mediabunny si carica solo qui e
// nell'export, così non pesa sull'apertura dell'app.
import { decodeErrorMessage } from './videoLimits';

const LOAD_TIMEOUT = 20000;

async function readContainer(blob) {
  const { Input, BlobSource, MP4, QTFF, WEBM, MATROSKA } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(blob), formats: [MP4, QTFF, WEBM, MATROSKA] });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return { noVideo: true };
    const audio = await input.getPrimaryAudioTrack();
    const [codec, width, height, duration, canDecode] = await Promise.all([
      track.getCodec(), track.getDisplayWidth(), track.getDisplayHeight(), track.computeDuration(), track.canDecode(),
    ]);
    const audioCodec = audio ? await audio.getCodec() : null;
    const audioDecodable = audio ? await audio.canDecode() : false;
    return { codec, width, height, duration, canDecode, hasAudio: Boolean(audio), audioCodec, audioDecodable };
  } finally {
    input.dispose();
  }
}

/** Il <video> del browser riesce a mostrare un fotogramma? */
function playableInElement(blob) {
  return new Promise(resolve => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(blob);
    let done = false;
    const finish = result => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      resolve(result);
    };
    const timer = setTimeout(() => finish({ ok: false, timeout: true }), LOAD_TIMEOUT);
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.addEventListener('loadeddata', () => finish({
      ok: video.videoWidth > 0, width: video.videoWidth, height: video.videoHeight, duration: video.duration,
    }));
    video.addEventListener('error', () => finish({ ok: false }));
    video.src = url;
    video.load();
  });
}

/**
 * @returns {Promise<{ok: true, info: object} | {ok: false, message: string}>}
 */
export async function probeVideo(blob) {
  let container = null;
  try {
    container = await readContainer(blob);
  } catch (error) {
    console.warn('Contenitore video non letto con Mediabunny:', error);
  }
  if (container?.noVideo) return { ok: false, message: 'Il file non contiene una traccia video.' };
  const element = await playableInElement(blob);
  if (!element.ok) {
    if (element.timeout) return { ok: false, message: 'Il video sta impiegando troppo a caricarsi. Riprova o usa un file più leggero.' };
    return { ok: false, message: decodeErrorMessage(container?.codec) };
  }
  const duration = Number.isFinite(container?.duration) && container.duration > 0 ? container.duration : element.duration;
  return {
    ok: true,
    info: {
      // Le dimensioni del <video> tengono già conto della rotazione dei telefoni.
      width: element.width,
      height: element.height,
      duration: Number.isFinite(duration) ? duration : 0,
      codec: container?.codec || null,
      hasAudio: container ? container.hasAudio : true,
      audioCodec: container?.audioCodec || null,
      // Per l'export fotogramma per fotogramma serve la decodifica WebCodecs.
      exportable: Boolean(container?.canDecode),
      audioExportable: Boolean(container?.audioDecodable),
    },
  };
}
