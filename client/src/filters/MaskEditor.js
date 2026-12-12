import React, { useEffect, useRef, useState } from 'react';
import { clamp } from './mask';

export function maskBytes(ctx) {
  const { width, height } = ctx.canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  const mask = new Uint8ClampedArray(width * height);
  for (let i = 0; i < mask.length; i++) mask[i] = data[4 * i + 3];
  return mask;
}

function paint(ctx, mask) {
  const data = ctx.createImageData(ctx.canvas.width, ctx.canvas.height);
  for (let i = 0; i < mask.length; i++) {
    data.data[4 * i + 1] = 220;
    data.data[4 * i + 2] = 216;
    data.data[4 * i + 3] = mask[i];
  }
  ctx.putImageData(data, 0, 0);
}

export default function MaskEditor({ src, initial, busy, ask, apply }) {
  const canvas = useRef(null);
  const cleanup = useRef([]);
  const [cleaning, setCleaning] = useState(false);
  const [rendered, setRendered] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const overlayScale = Math.min(1, 1200 / Math.max(initial.width, initial.height));
  const stack = useRef([]);
  const stroke = useRef(null);
  const [undoCount, setUndoCount] = useState(0);
  const [mode, setMode] = useState('brush');
  const [add, setAdd] = useState(true);
  const [size, setSize] = useState(28);
  const [zoom, setZoom] = useState(1);
  const [preview, setPreview] = useState('');
  const [points, setPoints] = useState([]);
  const [positive, setPositive] = useState(true);
  const ctx = () => canvas.current.getContext('2d', { willReadFrequently: true });

  useEffect(() => { paint(ctx(), initial.mask); }, [initial]);

  const blob = rendered?.[preview];
  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  async function renderLayers(next = cleanup.current) {
    if (rendered && next === cleanup.current) return rendered;
    const data = { action: 'layers', mask: maskBytes(ctx()) };
    if (next.length) data.cleanup = next;
    if (rendered) data.subject = rendered.subject;
    const result = await ask(data);
    if (!result || !canvas.current) return null;
    cleanup.current = next;
    setRendered(result);
    return result;
  }

  async function inspect(name) {
    if (await renderLayers()) {
      setCleaning(false);
      setPreview(name);
    }
  }

  async function confirm() {
    const result = await renderLayers();
    if (result) apply(result);
  }

  function remember() {
    setRendered(null);
    const history = stack.current;
    history.push(maskBytes(ctx()));
    const limit = clamp(Math.floor(32000000 / initial.mask.length), 2, 20);
    if (history.length > limit) history.shift();
    setUndoCount(history.length);
  }

  function undo() {
    if (points.length) return setPoints(points.slice(0, -1));
    setRendered(null);
    if (stack.current.length) paint(ctx(), stack.current.pop());
    setUndoCount(stack.current.length);
  }

  async function segment() {
    const result = await ask({ action: 'points', points });
    if (!result || !canvas.current) return;
    remember();
    const mask = stack.current[stack.current.length - 1].slice();
    for (let i = 0; i < mask.length; i++) {
      mask[i] = add ? Math.max(mask[i], result.mask[i]) : Math.min(mask[i], 255 - result.mask[i]);
    }
    paint(ctx(), mask);
    setPoints([]);
  }

  function draw(event, first) {
    if (busy || (preview && !cleaning) || !event.isPrimary || (!first && stroke.current?.id !== event.pointerId)) return;
    const rect = canvas.current.getBoundingClientRect();
    const x = clamp((event.clientX - rect.left) * initial.width / rect.width, 0, initial.width - 1);
    const y = clamp((event.clientY - rect.top) * initial.height / rect.height, 0, initial.height - 1);
    if (!cleaning && mode === 'sam') {
      if (first) setPoints([...points, { x, y, positive }]);
      return;
    }
    if (first) {
      if (!cleaning) remember();
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const c = cleaning ? event.currentTarget.getContext('2d') : ctx();
    if (cleaning) c.setTransform(overlayScale, 0, 0, overlayScale, 0, 0);
    c.globalCompositeOperation = cleaning || add ? 'source-over' : 'destination-out';
    c.strokeStyle = cleaning ? '#ff8b38' : '#00dcd8';
    c.lineWidth = size;
    c.lineCap = 'round';
    c.beginPath();
    if (first) {
      c.fillStyle = c.strokeStyle;
      c.arc(x, y, size / 2, 0, 2 * Math.PI);
      c.fill();
    } else {
      c.moveTo(stroke.current.x, stroke.current.y);
      c.lineTo(x, y);
      c.stroke();
    }
    const path = first ? [] : stroke.current.path;
    if (cleaning) path.push(x, y);
    stroke.current = { x, y, id: event.pointerId, path };
  }

  async function finishCleaning(event) {
    if (stroke.current?.id !== event.pointerId) return;
    const { path } = stroke.current;
    stroke.current = null;
    const overlay = event.currentTarget;
    if (event.type === 'pointerup') await renderLayers([...cleanup.current, { size, path }]);
    overlay.getContext('2d').clearRect(0, 0, initial.width, initial.height);
  }

  return <>
    {preview === 'background' && <fieldset disabled={busy} className="photo-options">
      <button aria-pressed={cleaning} onClick={() => setCleaning(!cleaning)}>{cleaning ? 'Fine pulizia' : 'Pulisci sfondo'}</button>
      {cleaning && <label>Diametro {size} px <input type="range" min="1" max="200" value={size} onChange={e => setSize(+e.target.value)} /></label>}
      <button disabled={!cleanup.current.length} onClick={() => renderLayers(cleanup.current.slice(0, -1))}>Annulla pulizia</button>
    </fieldset>}
    {!preview && <fieldset disabled={busy} className="photo-options">
      <button aria-pressed={mode === 'brush'} onClick={() => { setMode('brush'); setPoints([]); }}>Pennello</button>
      <button aria-pressed={mode === 'sam'} onClick={() => setMode('sam')}>Punti IA</button>
      <button aria-pressed={add} onClick={() => setAdd(true)}>Aggiungi</button>
      <button aria-pressed={!add} onClick={() => setAdd(false)}>Togli</button>
      <button disabled={!undoCount && !points.length} onClick={undo}>Annulla modifica</button>
      {mode === 'brush' ?
        <label>Diametro {size} px <input type="range" min="1" max="200" value={size} onChange={e => setSize(+e.target.value)} /></label>
        : <>
          <button aria-pressed={positive} onClick={() => setPositive(true)}>+ Includi</button>
          <button aria-pressed={!positive} onClick={() => setPositive(false)}>− Escludi</button>
          <button disabled={!points.some(p => p.positive)} onClick={segment}>{add ? 'Aggiungi' : 'Togli'} selezione</button>
        </>}
    </fieldset>}
    <small>{cleaning ? 'Dipingi sui residui da eliminare. Al rilascio si aggiorna solo lo sfondo.' : preview ? 'Scorri per ispezionare i dettagli. Torna alla foto per modificare.' :
      mode === 'sam' ? 'Indica con + il soggetto da selezionare e con - cosa escludere. Poi conferma la selezione.' :
      'Il turchese indica il soggetto. Disegna sulla foto con il mouse o il dito.'}</small>
    <div className="photo-scroll">
      <div className="photo-surface" style={{ width: zoom * 100 + '%', maxWidth: zoom * 48 * initial.width / initial.height + 'vh' }}>
        <img src={blob ? previewUrl || undefined : src} className={preview === 'subject' ? 'photo-cutout' : undefined} alt={preview === 'background' ? 'Sfondo ricostruito' : preview === 'subject' ? 'Soggetto ritagliato' : 'Foto da ritagliare'} draggable={false} style={{ visibility: preview === 'mask' ? 'hidden' : 'visible' }} />
        <canvas ref={canvas} width={initial.width} height={initial.height} aria-label="Maschera del soggetto"
          style={{ opacity: blob ? 0 : preview ? 1 : 0.45, touchAction: preview ? 'auto' : 'none' }}
          onPointerDown={e => draw(e, true)} onPointerMove={e => draw(e, false)}
          onLostPointerCapture={() => { stroke.current = null; }} />
        {cleaning && <canvas width={Math.ceil(initial.width * overlayScale)} height={Math.ceil(initial.height * overlayScale)}
          style={{ touchAction: 'none', opacity: 0.7 }} aria-label="Pennello pulizia sfondo"
          onPointerDown={e => draw(e, true)} onPointerMove={e => draw(e, false)}
          onPointerUp={finishCleaning} onPointerCancel={finishCleaning} onLostPointerCapture={finishCleaning} />}
        {points.map((p, i) => <span className="photo-point" key={i} style={{ left: 100 * p.x / initial.width + '%', top: 100 * p.y / initial.height + '%', background: p.positive ? '#087957' : '#bc2943' }}>{p.positive ? '+' : '−'}</span>)}
      </div>
    </div>
    <fieldset disabled={busy} className="photo-options">
      <label>Zoom {zoom}× <input type="range" min="1" max="5" value={zoom} onChange={e => setZoom(+e.target.value)} /></label>
      {preview && <button onClick={() => { setCleaning(false); setPreview(''); }}>Torna alla foto</button>}
      {!preview && <button onClick={() => setPreview('mask')}>Solo maschera</button>}
      {preview !== 'subject' && <button disabled={!!points.length} onClick={() => inspect('subject')}>Vedi ritaglio</button>}
      {preview !== 'background' && <button disabled={!!points.length} onClick={() => inspect('background')}>Vedi sfondo</button>}
      <button className="photo-confirm" disabled={!!points.length} onClick={confirm}>Applica livelli</button>
    </fieldset>
  </>;
}
