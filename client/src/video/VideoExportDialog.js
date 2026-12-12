// Finestra «Scarica video»: formato, avanzamento, tempo stimato e Annulla.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { OUTPUTS, exportRealtime, exportSupport, exportVideo } from './videoExport';
import { formatTime, outputDuration } from './videoTime';
import { isVideo } from './videoItem';
import { saveVideo } from './saveVideo';
import { notify } from '../utils/notify';
import './video.css';

const STORAGE_KEY = 'cronacheapp.videoExport';

function savedChoice() {
  try { return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; }
}

/**
 * @param {object} props
 * @param {() => Konva.Stage} props.getStage
 * @param {object[]} props.items livelli dell'editor
 * @param {{width: number, height: number}} props.design
 * @param {() => Promise<() => void>} props.prepare nasconde la selezione; restituisce il ripristino
 * @param {string} props.fileName nome senza estensione
 * @param {() => void} props.onClose
 */
export default function VideoExportDialog({ getStage, items, design, prepare, fileName = 'video', onClose }) {
  const dialog = useRef(null);
  const controller = useRef(null);
  const [support, setSupport] = useState(null);
  const [choice, setChoice] = useState(() => ({ output: 'feed', bands: 'blur', ...savedChoice() }));
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const duration = outputDuration(items.filter(isVideo));

  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    let alive = true;
    exportSupport().then(value => { if (alive) setSupport(value); }).catch(() => { if (alive) setSupport({ webcodecs: false, outputs: {}, aac: false }); });
    return () => { alive = false; controller.current?.abort(); node.close(); };
  }, []);

  useEffect(() => {
    if (support?.webcodecs && support.outputs[choice.output] === false) {
      const first = Object.keys(OUTPUTS).find(id => support.outputs[id]);
      if (first) setChoice(current => ({ ...current, output: first }));
    }
  }, [support, choice.output]);

  const realtime = support && (!support.webcodecs || !Object.values(support.outputs).some(Boolean));
  const busy = Boolean(progress);

  async function start(forceRealtime = false) {
    setError('');
    setResult(null);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(choice)); } catch { /* solo per ora */ }
    const abort = new AbortController();
    controller.current = abort;
    setProgress({ phase: 'prepare', done: 0, total: 1, message: 'Preparo la grafica…' });
    let restore = await prepare();
    const options = {
      stage: getStage(), items, design, outputId: choice.output, bands: choice.bands,
      withAudio: Boolean(support?.aac), signal: abort.signal, onProgress: setProgress,
      onCloned: () => { restore?.(); restore = null; },
    };
    try {
      const useRealtime = forceRealtime || realtime;
      const done = useRealtime ? await exportRealtime(options) : await exportVideo(options);
      const extension = done.blob.type.includes('webm') ? 'webm' : 'mp4';
      console.info('[video] esportazione completata', {
        modo: done.mode, formato: `${done.width}×${done.height}`, durata: done.duration, fotogrammi: done.frames,
        audio: done.audio, secondi: Math.round(done.seconds * 10) / 10, MB: Math.round(done.blob.size / 1048576 * 10) / 10,
      });
      setResult({ ...done, extension });
      await saveVideo(done.blob, `${fileName}.${extension}`);
      notify(`Video pronto: ${done.width}×${done.height}, ${formatTime(done.duration)}${done.audio ? ', con audio' : ', senza audio'}.`);
    } catch (failure) {
      if (failure?.name === 'AbortError') {
        setError('Esportazione annullata.');
      } else if (failure?.code === 'NO_DECODE' && support?.recorder && !forceRealtime) {
        setProgress(null);
        restore?.();
        notify('Uso la registrazione in tempo reale per questo video.');
        return start(true);
      } else {
        console.error('Esportazione video non riuscita:', failure);
        setError(failure?.message || 'Esportazione non riuscita. Riprova con il formato 1080×1350.');
      }
    } finally {
      restore?.();
      controller.current = null;
      setProgress(null);
    }
    return undefined;
  }

  const percent = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return createPortal(
    <dialog ref={dialog} className="video-export" aria-labelledby="video-export-title"
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} onKeyDown={event => event.stopPropagation()}>
      <h2 id="video-export-title">Scarica video</h2>
      <p>Durata {formatTime(duration)} · 30 fps · MP4 H.264{support?.aac ? ' con audio AAC' : ''}</p>

      {!support && <p role="status">Controllo cosa supporta il browser…</p>}
      {support && realtime && (
        <p role="alert">
          Questo browser non ha WebCodecs: il video verrà registrato in tempo reale ({formatTime(duration, 0)} di attesa),
          {support.recorder ? ' in MP4 o WebM a seconda del browser, e su dispositivi lenti può perdere fotogrammi.' : ' ma qui non è disponibile neanche la registrazione. Usa Chrome, Edge o Safari aggiornati.'}
        </p>
      )}
      {support?.webcodecs && !support.aac && (
        <p role="alert">Questo browser non sa codificare l’audio AAC: il video sarà esportato senza audio. Per l’audio usa Chrome o Edge su Windows, macOS o Android.</p>
      )}

      <fieldset disabled={busy}>
        <legend>Formato</legend>
        {Object.values(OUTPUTS).map(output => {
          const unavailable = support?.webcodecs && support.outputs[output.id] === false;
          return (
            <label key={output.id} title={unavailable ? 'Il codificatore H.264 di questo dispositivo non supporta questa risoluzione' : undefined}>
              <input type="radio" name="video-output" value={output.id} checked={choice.output === output.id} disabled={unavailable}
                onChange={() => setChoice(current => ({ ...current, output: output.id }))} />
              <span>{output.label}<small>{unavailable ? 'Non supportato su questo dispositivo' : output.hint}</small></span>
            </label>
          );
        })}
        {choice.output === 'reel' && (
          <label>
            <input type="checkbox" checked={choice.bands === 'blur'} onChange={event => setChoice(current => ({ ...current, bands: event.target.checked ? 'blur' : 'black' }))} />
            <span>Sopra e sotto il video sfocato<small>Altrimenti bande nere</small></span>
          </label>
        )}
      </fieldset>

      {progress && (
        <div role="status">
          <progress max="100" value={percent} />
          <p>
            {progress.message || `Fotogramma ${progress.done} di ${progress.total} (${percent} %)`}
            {progress.remaining != null && progress.phase === 'video' ? ` · circa ${formatTime(progress.remaining, 0)} rimanenti` : ''}
          </p>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {result && (
        <p role="status">
          Fatto in {Math.round(result.seconds)} s: {result.width}×{result.height}, {formatTime(result.duration)}, {result.audio ? 'con audio' : 'senza audio'}, {(result.blob.size / 1048576).toFixed(1)} MB ({result.extension.toUpperCase()}).
        </p>
      )}

      <div className="video-export__actions">
        {busy
          ? <button type="button" onClick={() => controller.current?.abort()}>Annulla</button>
          : <button type="button" onClick={onClose}>Chiudi</button>}
        <button type="button" className="video-export__go" onClick={() => start()} disabled={busy || !support || !duration || (realtime && !support.recorder)}>
          {result ? 'Scarica di nuovo' : 'Esporta'}
        </button>
      </div>
    </dialog>,
    document.body
  );
}
