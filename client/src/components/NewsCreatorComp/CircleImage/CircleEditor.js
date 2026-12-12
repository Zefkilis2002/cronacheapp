import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CIRCLE_BORDER, CIRCLE_DIAMETER, CIRCLE_ZOOM, DEFAULT_CIRCLE,
  circleCrop, clampCircle, panCircle,
} from '../../../utils/circleImage';
import './CircleImage.css';

const SWATCHES = [['#ffffff', 'Bianco'], ['#000000', 'Nero'], ['#e3001b', 'Rosso'], ['#b4ff00', 'Verde']];
// Il cerchio occupa l'80% dell'anteprima: intorno si vede il resto della foto.
const RING = 0.8;

/**
 * Sceglie la parte della foto da mettere nel cerchio: trascina per spostare,
 * rotellina, pizzico o cursore per lo zoom.
 */
export default function CircleEditor({ src, initial, scale = 1, isNew = false, onApply, onCancel }) {
  const dialog = useRef(null);
  const canvas = useRef(null);
  const pointers = useRef(new Map());
  const pinch = useRef(0);
  const [image, setImage] = useState(null);
  const [error, setError] = useState('');
  const [circle, setCircle] = useState({ ...DEFAULT_CIRCLE, ...initial });
  const [view, setView] = useState(() => Math.min(380, Math.max(220, window.innerWidth - 72)));

  useEffect(() => {
    const node = dialog.current;
    if (!node.open) node.showModal();
    const onResize = () => setView(Math.min(380, Math.max(220, window.innerWidth - 72)));
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('resize', onResize); if (node.open) node.close(); };
  }, []);

  useEffect(() => {
    let alive = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!alive) return;
      setImage(img);
      setCircle(c => clampCircle(img.naturalWidth, img.naturalHeight, c));
    };
    img.onerror = () => alive && setError('Impossibile aprire la foto. Riprova con un altro file.');
    img.src = src;
    return () => { alive = false; };
  }, [src]);

  // Disegno dell'anteprima.
  useEffect(() => {
    const node = canvas.current;
    if (!node || !image) return;
    const dpr = window.devicePixelRatio || 1;
    node.width = Math.round(view * dpr);
    node.height = Math.round(view * dpr);
    const ctx = node.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = image.naturalWidth, h = image.naturalHeight;
    const crop = circleCrop(w, h, circle);
    const diameter = view * RING;
    const factor = diameter / crop.size;
    const cx = crop.x + crop.size / 2, cy = crop.y + crop.size / 2;

    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, view, view);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, view / 2 - cx * factor, view / 2 - cy * factor, w * factor, h * factor);

    // Fuori dal cerchio la foto resta visibile ma scurita.
    ctx.beginPath();
    ctx.rect(0, 0, view, view);
    ctx.arc(view / 2, view / 2, diameter / 2, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(5, 10, 20, 0.62)';
    ctx.fill('evenodd');

    const border = (circle.border * diameter) / (CIRCLE_DIAMETER * scale);
    if (border > 0) {
      ctx.beginPath();
      ctx.arc(view / 2, view / 2, diameter / 2, 0, Math.PI * 2);
      ctx.lineWidth = border;
      ctx.strokeStyle = circle.color;
      ctx.stroke();
    }
  }, [image, circle, view, scale]);

  const zoomTo = zoom => {
    if (!image) return;
    setCircle(c => clampCircle(image.naturalWidth, image.naturalHeight, { ...c, zoom }));
  };

  const onPointerDown = e => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch.current = 0;
  };

  const onPointerMove = e => {
    const last = pointers.current.get(e.pointerId);
    if (!last || !image) return;
    const now = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, now);
    const w = image.naturalWidth, h = image.naturalHeight;
    if (pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current) {
        const ratio = distance / pinch.current;
        setCircle(c => clampCircle(w, h, { ...c, zoom: c.zoom * ratio }));
      }
      pinch.current = distance;
      return;
    }
    setCircle(c => panCircle(w, h, c, now.x - last.x, now.y - last.y, view * RING));
  };

  const onPointerUp = e => {
    pointers.current.delete(e.pointerId);
    pinch.current = 0;
  };

  // La rotellina deve zoomare senza far scorrere la pagina.
  useEffect(() => {
    const node = canvas.current;
    if (!node || !image) return undefined;
    const onWheel = e => {
      e.preventDefault();
      const ratio = Math.pow(1.0015, -e.deltaY);
      setCircle(c => clampCircle(image.naturalWidth, image.naturalHeight, { ...c, zoom: c.zoom * ratio }));
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => node.removeEventListener('wheel', onWheel);
  }, [image]);

  return createPortal(
    <dialog
      ref={dialog}
      className="circle-dialog"
      aria-label="Immagine nel cerchio"
      onCancel={e => { e.preventDefault(); onCancel(); }}
      onKeyDown={e => e.stopPropagation()}
    >
      <header>
        <strong>Immagine nel cerchio</strong>
        <button type="button" onClick={onCancel}>Annulla</button>
      </header>
      <p className="circle-dialog__hint">Trascina la foto per scegliere cosa mettere nel cerchio. Usa lo zoom, la rotellina o due dita per ingrandire.</p>

      {error ? <p role="alert">{error}</p> : (
        <canvas
          ref={canvas}
          className="circle-dialog__canvas"
          style={{ width: view, height: view }}
          aria-label="Anteprima del cerchio: trascina per spostare la foto"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
      )}

      <fieldset className="circle-dialog__controls" disabled={!image}>
        <label>
          Zoom {circle.zoom.toFixed(1)}×
          <input
            type="range" min={CIRCLE_ZOOM.min} max={CIRCLE_ZOOM.max} step="0.01"
            value={circle.zoom} onChange={e => zoomTo(Number(e.target.value))}
          />
        </label>
        <label>
          Bordo {circle.border} px
          <input
            type="range" min={CIRCLE_BORDER.min} max={CIRCLE_BORDER.max} step="1"
            value={circle.border} onChange={e => setCircle(c => ({ ...c, border: Number(e.target.value) }))}
          />
        </label>
        <div className="circle-dialog__colors" role="group" aria-label="Colore del bordo">
          {SWATCHES.map(([color, name]) => (
            <button
              key={color} type="button" title={name} aria-label={`Bordo ${name.toLowerCase()}`}
              aria-pressed={circle.color.toLowerCase() === color}
              style={{ background: color }}
              onClick={() => setCircle(c => ({ ...c, color }))}
            />
          ))}
          <input
            type="color" className="ce-raw" aria-label="Altro colore del bordo"
            value={circle.color} onChange={e => setCircle(c => ({ ...c, color: e.target.value }))}
          />
        </div>
      </fieldset>

      <footer>
        <button type="button" disabled={!image} onClick={() => image && setCircle(c => clampCircle(image.naturalWidth, image.naturalHeight, { ...c, x: 0.5, y: 0.5, zoom: 1 }))}>
          Ricentra
        </button>
        <button type="button" className="circle-dialog__confirm" disabled={!image} onClick={() => onApply(circle)}>
          {isNew ? 'Inserisci nel canvas' : 'Applica'}
        </button>
      </footer>
    </dialog>,
    document.body,
  );
}
