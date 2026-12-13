import React, { useState } from 'react';
import CircleEditor from './CircleEditor';
import { DEFAULT_CIRCLE, isCircle, newCircleItem } from '../../../utils/circleImage';
import './CircleImage.css';

const SIZE = { min: 0.2, max: 2.5 };

/** Sezione «Immagini nel cerchio» della scheda Immagini & Sfondi. */
export default function CirclePanel({ logos, setLogos, selectedLogo, setSelectedLogo, setSelectedBackground }) {
  // { src, circle, id, isNew, scale, ownsSrc }: il cerchio aperto nell'editor.
  const [editing, setEditing] = useState(null);
  const selected = logos.find(logo => logo.id === selectedLogo && isCircle(logo));

  const openFile = (file, target = null) => {
    if (!file || !file.type.startsWith('image/')) return;
    const src = URL.createObjectURL(file);
    setEditing({
      src,
      circle: target ? { ...target.circle, x: DEFAULT_CIRCLE.x, y: DEFAULT_CIRCLE.y, zoom: 1 } : DEFAULT_CIRCLE,
      id: target?.id || null,
      isNew: !target,
      scale: target?.scale.scaleX || 1,
      ownsSrc: true,
    });
  };

  const close = (keepSrc = false) => {
    if (editing?.ownsSrc && !keepSrc) URL.revokeObjectURL(editing.src);
    setEditing(null);
  };

  const apply = (circle) => {
    if (editing.isNew) {
      const item = newCircleItem(editing.src, circle);
      setLogos(prev => [item, ...prev]);
      setSelectedLogo(item.id);
      setSelectedBackground(null);
    } else {
      setLogos(prev => prev.map(logo => logo.id === editing.id ? { ...logo, src: editing.src, circle } : logo));
    }
    close(true);
  };

  const resize = (value) => {
    setLogos(prev => prev.map(logo => logo.id === selected.id
      ? { ...logo, scale: { scaleX: value, scaleY: value } }
      : logo));
  };

  return (
    <div className="image-upload-section">
      <h3>Immagini nel cerchio:</h3>
      <div className="logo-actions-row">
        <input
          type="file"
          accept="image/*"
          id="circle-upload"
          className="file-input"
          style={{ display: 'none' }}
          onChange={(e) => { openFile(e.target.files?.[0]); e.target.value = ''; }}
        />
        <label htmlFor="circle-upload" className="logo-selector" title="Carica una foto e scegli la parte da mettere nel cerchio">
          Aggiungi foto nel cerchio
        </label>
      </div>

      {selected && (
        <div className="circle-panel">
          <div className="logo-actions-row">
            <button
              type="button"
              className="logo-selector"
              onClick={() => setEditing({ src: selected.src, circle: selected.circle, id: selected.id, isNew: false, scale: selected.scale.scaleX, ownsSrc: false })}
            >
              Modifica ritaglio
            </button>
            <input
              type="file"
              accept="image/*"
              id="circle-replace"
              className="file-input"
              style={{ display: 'none' }}
              onChange={(e) => { openFile(e.target.files?.[0], selected); e.target.value = ''; }}
            />
            <label htmlFor="circle-replace" className="logo-selector">Cambia foto</label>
          </div>
          <label>
            Dimensione del cerchio {Math.round(selected.scale.scaleX * 100)}%
            <input
              type="range" min={SIZE.min} max={SIZE.max} step="0.01"
              value={selected.scale.scaleX}
              onChange={(e) => resize(Number(e.target.value))}
            />
          </label>
        </div>
      )}
      {!selected && logos.some(isCircle) && (
        <small className="photo-hint">Seleziona un cerchio nel canvas o tra i loghi per modificarlo.</small>
      )}

      {editing && (
        <CircleEditor
          src={editing.src}
          initial={editing.circle}
          scale={editing.scale}
          isNew={editing.isNew}
          onApply={apply}
          onCancel={() => close()}
        />
      )}
    </div>
  );
}
