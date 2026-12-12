// Esportazione MP4 fotogramma per fotogramma: per ogni istante si prende il
// fotogramma giusto di ogni video (decodifica WebCodecs in sequenza), si
// disegna una copia fuori schermo dello stage e si codifica in H.264; l'audio
// dei video si mescola a parte e si codifica in AAC. Niente registrazione in
// tempo reale, quindi nessun fotogramma perso.
import Konva from 'konva';
import { FPS, clipLength, estimateRemaining, frameCount, frameSchedule, normalizeTrim, outputDuration } from './videoTime';
import { isVideo } from './videoItem';
import { getEntry } from './videoRegistry';
import { videoNodeId } from './VideoNode';

export const OUTPUTS = {
  feed: { id: 'feed', label: 'Feed 4:5 · 1080×1350', hint: 'Consigliato per Instagram', width: 1080, height: 1350, bitrate: 10e6 },
  full: { id: 'full', label: 'Feed 4:5 · 1440×1800', hint: 'Risoluzione piena del canvas', width: 1440, height: 1800, bitrate: 16e6 },
  reel: { id: 'reel', label: 'Reel 9:16 · 1080×1920', hint: 'La grafica 4:5 al centro, sopra e sotto il video sfocato', width: 1080, height: 1920, bitrate: 12e6, frame: { width: 1080, height: 1350 } },
};

const SAMPLE_RATE = 48000;
const AUDIO_BITRATE = 192000;

const abortError = () => Object.assign(new Error('Esportazione annullata.'), { name: 'AbortError' });
const yieldToUI = () => new Promise(resolve => setTimeout(resolve, 0));

/** Cosa sa fare questo browser. */
export async function exportSupport() {
  const webcodecs = typeof window !== 'undefined' && 'VideoEncoder' in window && 'VideoDecoder' in window;
  const recorder = typeof window !== 'undefined' && 'MediaRecorder' in window && typeof HTMLCanvasElement.prototype.captureStream === 'function';
  if (!webcodecs) return { webcodecs, recorder, outputs: {}, aac: false };
  const { canEncodeVideo, canEncodeAudio } = await import('mediabunny');
  const outputs = {};
  await Promise.all(Object.values(OUTPUTS).map(async output => {
    outputs[output.id] = await canEncodeVideo('avc', { width: output.width, height: output.height, bitrate: output.bitrate }).catch(() => false);
  }));
  const aac = await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: SAMPLE_RATE, bitrate: AUDIO_BITRATE }).catch(() => false);
  return { webcodecs, recorder, outputs, aac };
}

/** Copia dello stage, fuori schermo, alla dimensione della grafica esportata. */
function cloneStage(stage, design, size) {
  const container = document.createElement('div');
  const copy = new Konva.Stage({ container, width: size.width, height: size.height, listening: false });
  const scale = size.width / design.width;
  copy.scale({ x: scale, y: scale });
  stage.getLayers().forEach(layer => {
    const clone = layer.clone({ listening: false });
    copy.add(clone);
    clone.getCanvas().setPixelRatio(1);
    // La cache (es. la sfocatura) non si copia: si rifà alla nuova scala.
    clone.find(node => (node.filters?.() || []).length > 0).forEach(node => {
      try { node.cache({ pixelRatio: Math.max(1, scale) }); } catch { /* immagine non pronta */ }
    });
  });
  return copy;
}

function drawLayers(copy, context, top) {
  copy.getLayers().forEach(layer => {
    layer.draw();
    context.drawImage(layer.getNativeCanvasElement(), 0, top, copy.width(), copy.height());
  });
}

/** Sopra e sotto la grafica nei Reel: il video principale molto sfocato. */
function createBands(output) {
  const small = document.createElement('canvas');
  small.width = 27;
  small.height = 48;
  const smallContext = small.getContext('2d');
  return (context, source, mode) => {
    context.fillStyle = '#000';
    context.fillRect(0, 0, output.width, output.height);
    if (mode !== 'blur' || !source) return;
    const ratio = Math.max(small.width / source.width, small.height / source.height);
    const width = source.width * ratio;
    const height = source.height * ratio;
    smallContext.drawImage(source, (small.width - width) / 2, (small.height - height) / 2, width, height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(small, 0, 0, output.width, output.height);
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    context.fillRect(0, 0, output.width, output.height);
  };
}

function mainVideo(sources) {
  return sources.reduce((best, source) => {
    const { item } = source;
    const area = item.displayWidth * item.displayHeight * Math.abs(item.scale.scaleX * item.scale.scaleY);
    return !best || area > best.area ? { source, area } : best;
  }, null)?.source || null;
}

/** Mescola l'audio dei video (taglio, volume, loop) in un unico AudioBuffer. */
async function mixAudio(mb, sources, duration, signal) {
  const length = Math.ceil(duration * SAMPLE_RATE);
  const context = new OfflineAudioContext(2, length, SAMPLE_RATE);
  let used = 0;
  for (const { item, input, offset } of sources) {
    if (item.muted || item.hasAudio === false || !(item.volume > 0)) continue;
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) continue;
    const { start, end } = normalizeTrim(item);
    const sink = new mb.AudioBufferSink(track);
    const parts = [];
    for await (const part of sink.buffers(start + offset, end + offset)) {
      if (signal.aborted) throw abortError();
      parts.push(part);
    }
    if (!parts.length) continue;
    // Un solo buffer per video: un nodo per ripetizione invece di migliaia.
    const sampleRate = parts[0].buffer.sampleRate;
    const channels = Math.min(2, parts[0].buffer.numberOfChannels);
    const first = parts[0].timestamp;
    const frames = Math.ceil((parts[parts.length - 1].timestamp + parts[parts.length - 1].duration - first) * sampleRate) + 1;
    const joined = context.createBuffer(channels, frames, sampleRate);
    parts.forEach(({ buffer, timestamp }) => {
      const at = Math.round((timestamp - first) * sampleRate);
      for (let channel = 0; channel < channels; channel += 1) {
        const data = buffer.getChannelData(Math.min(channel, buffer.numberOfChannels - 1));
        joined.copyToChannel(data.subarray(0, Math.max(0, Math.min(data.length, frames - at))), channel, at);
      }
    });
    const clip = clipLength(item);
    const skip = Math.max(0, start + offset - first);
    for (let at = 0; at < duration; at += clip) {
      const node = context.createBufferSource();
      node.buffer = joined;
      const gain = context.createGain();
      gain.gain.value = item.volume ?? 1;
      node.connect(gain).connect(context.destination);
      node.start(at, skip, Math.min(clip, duration - at));
      used += 1;
      if (!item.loop) break;
    }
  }
  return used ? context.startRendering() : null;
}

function audioChunk(rendered, from, to) {
  const chunk = new AudioBuffer({ length: to - from, numberOfChannels: 2, sampleRate: SAMPLE_RATE });
  for (let channel = 0; channel < 2; channel += 1) chunk.copyToChannel(rendered.getChannelData(channel).subarray(from, to), channel);
  return chunk;
}

/**
 * @param {object} options
 * @param {Konva.Stage} options.stage stage dell'editor (selezione già nascosta)
 * @param {object[]} options.items livelli dell'editor (si usano quelli video)
 * @param {{width: number, height: number}} options.design dimensioni di design
 * @param {string} options.outputId chiave di OUTPUTS
 * @param {'blur'|'black'} [options.bands] riempimento sopra e sotto nei Reel
 * @param {boolean} options.withAudio audio AAC disponibile
 * @param {AbortSignal} options.signal
 * @param {(progress: object) => void} options.onProgress
 * @param {() => void} [options.onCloned] lo stage è copiato: la selezione si può rimostrare
 */
export async function exportVideo({ stage, items, design, outputId, bands = 'blur', withAudio, signal, onProgress, onCloned = () => {} }) {
  const mb = await import('mediabunny');
  const output = OUTPUTS[outputId];
  const frameSize = output.frame || output;
  const top = Math.round((output.height - frameSize.height) / 2);
  const videos = items.filter(isVideo);
  const duration = outputDuration(videos);
  const total = frameCount(duration);
  if (!total) throw new Error('Non c’è nessun video da esportare.');

  const copy = cloneStage(stage, design, frameSize);
  onCloned();
  const sources = [];
  const canvas = document.createElement('canvas');
  canvas.width = output.width;
  canvas.height = output.height;
  const context = canvas.getContext('2d');
  const paintBands = createBands(output);
  let target = null;
  const started = performance.now();

  try {
    const exportScale = frameSize.width / design.width;
    for (const item of videos) {
      const entry = getEntry(item.mediaId);
      if (!entry?.blob) throw new Error(`Manca il file del video${item.name ? ` «${item.name}»` : ''}: ricaricalo prima di esportare.`);
      const node = copy.findOne(`#${videoNodeId(item)}`);
      if (!node || !(node instanceof Konva.Image)) throw new Error('Un video non è ancora pronto nel canvas: attendi il caricamento e riprova.');
      const input = new mb.Input({ source: new mb.BlobSource(entry.blob), formats: [mb.MP4, mb.QTFF, mb.WEBM, mb.MATROSKA] });
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) {
        input.dispose();
        throw Object.assign(new Error('Questo browser non sa decodificare uno dei video per l’export.'), { code: 'NO_DECODE' });
      }
      const offset = await track.getFirstTimestamp();
      // Si decodifica alla dimensione che serve davvero, non oltre il file.
      const needed = Math.ceil(item.displayWidth * Math.abs(item.scale.scaleX) * exportScale * 1.15);
      const width = Math.max(16, Math.min(item.displayWidth, needed) & ~1);
      const sink = new mb.CanvasSink(track, { width, poolSize: 3 });
      const times = frameSchedule(item, duration).map(time => time + offset);
      sources.push({ item, input, offset, node, frames: sink.canvasesAtTimestamps(times), sink, last: null, first: offset });
    }

    let rendered = null;
    if (withAudio) {
      onProgress({ phase: 'audio', done: 0, total, message: 'Preparo l’audio…' });
      rendered = await mixAudio(mb, sources, duration, signal);
    }

    target = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() });
    const videoSource = new mb.CanvasSource(canvas, {
      codec: 'avc', bitrate: output.bitrate, keyFrameInterval: 2, latencyMode: 'quality', hardwareAcceleration: 'no-preference',
    });
    target.addVideoTrack(videoSource);
    let audioSource = null;
    if (rendered) {
      audioSource = new mb.AudioBufferSource({ codec: 'aac', bitrate: AUDIO_BITRATE });
      target.addAudioTrack(audioSource);
    }
    await target.start();

    const main = output.frame ? mainVideo(sources) : null;
    let audioDone = 0;
    for (let index = 0; index < total; index += 1) {
      if (signal.aborted) throw abortError();
      for (const source of sources) {
        const { value } = await source.frames.next();
        if (value) source.last = value.canvas;
        if (!source.last) source.last = (await source.sink.getCanvas(source.first))?.canvas || null;
        source.node.image(source.last);
      }
      if (output.frame) paintBands(context, main?.last, bands);
      else {
        context.fillStyle = '#000';
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      drawLayers(copy, context, top);
      await videoSource.add(index / FPS, 1 / FPS);

      if (audioSource && ((index + 1) % FPS === 0 || index === total - 1)) {
        const until = Math.min(rendered.length, Math.round(((index + 1) / FPS) * SAMPLE_RATE));
        if (until > audioDone) {
          await audioSource.add(audioChunk(rendered, audioDone, until));
          audioDone = until;
        }
      }
      const elapsed = performance.now() - started;
      onProgress({ phase: 'video', done: index + 1, total, remaining: estimateRemaining(elapsed, index + 1, total) });
      if (index % 3 === 0) await yieldToUI();
    }
    if (audioSource && audioDone < rendered.length) await audioSource.add(audioChunk(rendered, audioDone, rendered.length));
    onProgress({ phase: 'finalize', done: total, total, message: 'Completo il file…' });
    await target.finalize();
    const blob = new Blob([target.target.buffer], { type: 'video/mp4' });
    return {
      blob, duration, frames: total, width: output.width, height: output.height,
      audio: Boolean(audioSource), seconds: (performance.now() - started) / 1000, mode: 'webcodecs',
    };
  } catch (error) {
    if (target && target.state !== 'finalized' && target.state !== 'canceled') await target.cancel().catch(() => {});
    throw error;
  } finally {
    sources.forEach(source => {
      source.frames.return?.();
      source.input.dispose();
    });
    copy.destroy();
  }
}

/**
 * Ricaduta senza WebCodecs: registrazione in tempo reale del canvas con
 * MediaRecorder (MP4 dove il browser lo produce, altrimenti WebM). Può
 * perdere fotogrammi su dispositivi lenti.
 */
export async function exportRealtime({ stage, items, design, outputId, bands = 'blur', signal, onProgress, onCloned = () => {} }) {
  const output = OUTPUTS[outputId];
  const frameSize = output.frame || output;
  const top = Math.round((output.height - frameSize.height) / 2);
  const videos = items.filter(isVideo);
  const duration = outputDuration(videos);
  if (!duration) throw new Error('Non c’è nessun video da esportare.');
  const copy = cloneStage(stage, design, frameSize);
  onCloned();
  const canvas = document.createElement('canvas');
  canvas.width = output.width;
  canvas.height = output.height;
  const context = canvas.getContext('2d');
  const paintBands = createBands(output);
  const audioContext = new (window.AudioContext || window.webkitAudioContext)();
  const destination = audioContext.createMediaStreamDestination();
  const players = [];
  const urls = [];
  try {
    for (const item of videos) {
      const entry = getEntry(item.mediaId);
      if (!entry?.blob) throw new Error(`Manca il file del video${item.name ? ` «${item.name}»` : ''}: ricaricalo prima di esportare.`);
      const video = document.createElement('video');
      const url = URL.createObjectURL(entry.blob);
      urls.push(url);
      video.src = url;
      video.playsInline = true;
      video.preload = 'auto';
      const { start } = normalizeTrim(item);
      await new Promise((resolve, reject) => {
        video.addEventListener('loadeddata', resolve, { once: true });
        video.addEventListener('error', () => reject(new Error('Video non leggibile.')), { once: true });
      });
      video.currentTime = start;
      await new Promise(resolve => video.addEventListener('seeked', resolve, { once: true }));
      if (!item.muted && item.hasAudio !== false) {
        const gain = audioContext.createGain();
        gain.gain.value = item.volume ?? 1;
        audioContext.createMediaElementSource(video).connect(gain).connect(destination);
      } else {
        video.muted = true;
      }
      players.push({ item, video, node: copy.findOne(`#${videoNodeId(item)}`) });
    }
    const stream = canvas.captureStream(FPS);
    destination.stream.getAudioTracks().forEach(track => stream.addTrack(track));
    const mime = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']
      .find(type => MediaRecorder.isTypeSupported(type)) || '';
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: output.bitrate });
    const chunks = [];
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    const stopped = new Promise(resolve => { recorder.onstop = resolve; });
    const main = output.frame ? players.reduce((best, p) => (!best || p.item.displayWidth * p.item.scale.scaleX > best.item.displayWidth * best.item.scale.scaleX ? p : best), null) : null;
    await audioContext.resume();
    await Promise.all(players.map(({ video }) => video.play().catch(() => {})));
    recorder.start(1000);
    const started = performance.now();
    await new Promise((resolve, reject) => {
      const frame = () => {
        if (signal.aborted) { reject(abortError()); return; }
        const t = (performance.now() - started) / 1000;
        players.forEach(({ item, video, node }) => {
          const { start, end } = normalizeTrim(item);
          if (video.currentTime >= end - 0.03) {
            if (item.loop) video.currentTime = start;
            else video.pause();
          }
          node?.image(video);
        });
        if (output.frame) paintBands(context, main?.video, bands);
        else { context.fillStyle = '#000'; context.fillRect(0, 0, canvas.width, canvas.height); }
        drawLayers(copy, context, top);
        onProgress({ phase: 'video', done: Math.min(duration, t), total: duration, remaining: Math.max(0, Math.round(duration - t)) });
        if (t >= duration) resolve();
        else requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    recorder.stop();
    await stopped;
    const type = (mime || 'video/webm').split(';')[0];
    return { blob: new Blob(chunks, { type }), duration, width: output.width, height: output.height, audio: destination.stream.getAudioTracks().length > 0, mode: 'realtime', seconds: (performance.now() - started) / 1000 };
  } finally {
    players.forEach(({ video }) => { video.pause(); video.removeAttribute('src'); video.load(); });
    urls.forEach(url => URL.revokeObjectURL(url));
    audioContext.close().catch(() => {});
    copy.destroy();
  }
}
