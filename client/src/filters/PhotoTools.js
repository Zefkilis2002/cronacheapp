import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { filteredPhoto, recipe, resetPhoto, splitPhoto } from './acrSport';
import MaskEditor from './MaskEditor';
import { notify } from '../utils/notify';
import './photo.css';

const names = { mask: 'Soggetto / Sfondo', raw: 'Filtro RAW', hd: 'Migliora HD' };

export default function PhotoTools({ item, replace, buttonClass, news = false, canSplit = true }) {
  const [action, setAction] = useState('');
  // Sui video questi strumenti non sono ancora disponibili: restano visibili
  // ma spenti, con il motivo nel suggerimento.
  if (item?.type === 'video') return <VideoUnsupported buttonClass={buttonClass} news={news} />;
  const state = recipe(item);
  const reason = !item?.src ? 'Seleziona una foto' : !state.removable ? 'Nessun filtro da rimuovere' : '';
  const disabled = !item?.src || !!action;
  const buttons = <>
    <button className={buttonClass} disabled={disabled} onClick={() => setAction('raw')}>Filtro RAW</button>
    <button className={buttonClass} disabled={disabled || !!reason} title={reason || 'Ripristina la foto originale'}
      onClick={() => replace([resetPhoto(item)])}>Rimuovi filtro</button>
    <button className={buttonClass} disabled={disabled || !!state.hd} title={state.hd ? 'HD già applicato' : 'Super-risoluzione per l’esportazione'}
      onClick={() => setAction('hd')}>Migliora HD</button>
  </>;
  const split = <button className={buttonClass} disabled={disabled || !canSplit} title={!canSplit ? 'Foto già separata' : 'Crea due livelli indipendenti'}
    onClick={() => setAction('mask')}>Soggetto / Sfondo</button>;
  return <>
    {news ? <>
      <div className="logo-actions-row">{buttons}</div>
      <div className="logo-actions-row">{split}</div>
    </> : <>{buttons}{split}</>}
    {reason && <small className="photo-hint">{reason}</small>}
    {action && createPortal(<PhotoDialog item={item} action={action} close={() => setAction('')} replace={replace} />, document.body)}
  </>;
}

const VIDEO_REASONS = {
  raw: 'Il filtro RAW per ora funziona solo sulle foto: sui video andrebbe applicato a ogni fotogramma.',
  hd: 'Migliora HD per ora funziona solo sulle foto: sui video la super-risoluzione di ogni fotogramma è troppo lenta nel browser.',
  mask: 'Soggetto / Sfondo per ora funziona solo sulle foto: sui video servirebbe ritagliare ogni fotogramma.',
};

function VideoUnsupported({ buttonClass, news }) {
  const button = (key, label) => (
    // Lo span tiene il suggerimento visibile anche col pulsante disattivato.
    <span title={VIDEO_REASONS[key]}><button className={buttonClass} disabled aria-describedby="photo-video-note">{label}</button></span>
  );
  const buttons = <>{button('raw', 'Filtro RAW')}{button('hd', 'Migliora HD')}</>;
  return <>
    {news ? <>
      <div className="logo-actions-row">{buttons}</div>
      <div className="logo-actions-row">{button('mask', 'Soggetto / Sfondo')}</div>
    </> : <>{buttons}{button('mask', 'Soggetto / Sfondo')}</>}
    <small className="photo-hint" id="photo-video-note">RAW, HD e Soggetto / Sfondo non sono disponibili sui video.</small>
  </>;
}

function PhotoDialog({ action, item, replace, close }) {
  const dialog = useRef();
  const job = useRef();
  const [progress, setProgress] = useState({ message: 'Apro la foto…' });
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [before, setBefore] = useState(false);
  const [initial, setInitial] = useState(null);
  const { original, hd, raw } = recipe(item);
  const [intensity, setIntensity] = useState(raw || 80);
  // Come nelle bozze News precedenti, ogni livello nasce dalla foto pulita.
  // Non incorporare il RAW nei nuovi originalSrc dopo la separazione.
  const source = action === 'raw' ? hd || original : original;
  const localOriginal = useRef(null);

  function stop() {
    const current = job.current;
    job.current = null;
    current?.controller.abort();
    current?.worker?.terminate();
    current?.resolve?.(null);
  }

  async function ask(data) {
    const current = job.current;
    if (!current?.worker) return;
    setError('');
    setProgress({ message: 'Elaborazione…' });
    return new Promise(resolve => {
      current.resolve = resolve;
      current.worker.onerror = e => {
        e.preventDefault();
        if (job.current !== current) return;
        setProgress(null);
        setError('Elaborazione interrotta. Verifica la memoria disponibile e riprova.');
        resolve(null);
      };
      current.worker.onmessage = ({ data: reply }) => {
        if (job.current !== current) return;
        if (reply.progress) return setProgress(reply.progress);
        setProgress(null);
        if (reply.error) setError(reply.error);
        if (reply.result?.warning) setError(reply.result.warning);
        resolve(reply.result);
      };
      current.worker.postMessage(data);
    });
  }

  function commit(result, value) {
    if (!value && !hd && !result?.base) {
      replace([resetPhoto(item)]);
    } else {
      const originalSrc = localOriginal.current ? URL.createObjectURL(localOriginal.current) : original;
      const base = result?.base ? URL.createObjectURL(result.base) : hd;
      const src = value ? URL.createObjectURL(result.blob) : base;
      replace([filteredPhoto(item, originalSrc, base, value, src, result?.width, result?.height)]);
    }
    close();
  }

  async function start(fast = false, manual = false) {
    stop();
    setError('');
    setProgress({ message: 'Apro la foto…' });
    const current = { controller: new AbortController() };
    job.current = current;
    try {
      const [{ createWorker }, response] = await Promise.all([
        import('./createWorker'), fetch(source, { signal: current.controller.signal }),
      ]);
      if (!response.ok) throw new Error();
      const file = await response.blob();
      if (job.current !== current) return;
      if (source === original && !/^(data:|blob:)/.test(original)) localOriginal.current = file;
      current.file = file;
      current.worker = createWorker();
      const mobile = navigator.deviceMemory <= 4 || window.matchMedia('(pointer: coarse)').matches;
      const result = await ask({ action, file, mobile, raw: action === 'raw' ? 100 : raw, fast, manual });
      if (!result || job.current !== current) return;
      if (action === 'mask') setInitial(result);
      if (action === 'raw') setPreview(URL.createObjectURL(result.blob));
      if (action === 'hd') {
        if (result.unchanged) {
          notify('La foto ha già la risoluzione necessaria per l’esportazione.');
          close();
        } else {
          if (result.warning) notify(result.warning);
          commit(result, raw);
        }
      }
    } catch {
      if (job.current !== current) return;
      setProgress(null);
      setError('Impossibile aprire la foto. Controlla la rete o caricala da File.');
    }
  }

  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    start();
    return () => { stop(); node.close(); };
    // Una sola elaborazione per apertura. Lo slider modifica soltanto l’anteprima.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function applyRaw() {
    if (!intensity) return commit(null, 0);
    const result = await ask({ action: 'raw', raw: intensity, file: job.current.file });
    if (result) commit(result, intensity);
  }

  function applyLayers(result) {
    replace(splitPhoto(item, URL.createObjectURL(result.subject), URL.createObjectURL(result.background), Date.now()));
    close();
  }

  return <dialog className="photo-dialog" ref={dialog} aria-label={names[action]} onCancel={close}
    onKeyDown={event => event.stopPropagation()}>
    <header><strong>{names[action]}</strong><button onClick={close}>Annulla</button></header>
    {action === 'mask' && (hd || !!raw) && <small>
      Il ritaglio parte dall’originale. Dopo la separazione puoi applicare RAW e HD ai singoli livelli.
    </small>}
    {error && <p role="alert">{error}</p>}
    {progress && <div role="status">
      {progress.message} {progress.percent != null && progress.percent + ' %'}
      <progress max="100" value={progress.percent} />
      {action === 'hd' && <button onClick={() => start(true)}>Passa a WebGL veloce</button>}
      {action === 'mask' && !initial && <button onClick={() => start(false, true)}>Passa al ritaglio manuale</button>}
    </div>}
    {preview && <>
      <div className="photo-pair">
        <img src={source} alt="Prima del RAW" style={{ opacity: before ? 1 : 1 - intensity / 100 }} />
        <img src={preview} alt="Dopo il RAW" style={{ opacity: before ? 0 : intensity / 100 }} />
      </div>
      <fieldset disabled={!!progress} className="photo-options">
        <label>Intensità {intensity} % <input type="range" min="0" max="100" value={intensity} onChange={e => setIntensity(+e.target.value)} /></label>
        <button aria-pressed={before} onClick={() => setBefore(!before)}>{before ? 'Mostra dopo' : 'Mostra prima'}</button>
        <button className="photo-confirm" onClick={applyRaw}>Applica RAW</button>
      </fieldset>
    </>}
    {initial && <MaskEditor src={source} initial={initial} busy={!!progress} ask={ask} apply={applyLayers} />}
  </dialog>;
}
