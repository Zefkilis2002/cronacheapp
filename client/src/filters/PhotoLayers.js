import React, { useState } from 'react';
import { Image as KonvaImage } from 'react-konva';
import useImage from 'use-image';
import PhotoTools from './PhotoTools';

// FullTime e Classifica mantengono i loro campi storici per la foto principale.
// Il livello sottostante salva la propria trasformazione nello stesso snapshot.
export function usePhotoLayers(src, onSource, position, scale) {
  const [images, setImages] = useState([]);
  const [selected, select] = useState(0);
  const index = images[selected] ? selected : 0;
  const top = images[0] || { id: 'photo', src };
  const lower = images[1];
  function updateLower(changes) {
    setImages(prev => prev.map((item, i) => i ? { ...item, ...changes } : item));
  }
  function replace(entries) {
    const next = entries.length === 2 ?
      [entries[0], { ...entries[1], position, scale }] :
      index === 1 ? [top, entries[0]] : [entries[0], ...images.slice(1)];
    setImages(next);
    onSource(next[0].src);
    select(entries.length === 2 ? 0 : index);
  }
  function upload(url) {
    select(0);
    setImages([]);
    onSource(url);
  }
  return {
    field: [images, setImages],
    controls: { item: index ? lower : top, replace, upload, lower, index, select, updateLower },
    canvas: { top, lower, index, updateLower },
  };
}

export function LayerTools({ photo, buttonClass }) {
  const { item, replace, lower, index, select, updateLower } = photo;
  function resize(delta) {
    const { scaleX, scaleY } = lower.scale;
    updateLower({ scale: { scaleX: Math.max(0.1, scaleX + delta), scaleY: Math.max(0.1, scaleY + delta) } });
  }
  return <>
    <PhotoTools item={item} replace={replace} buttonClass={buttonClass} canSplit={!lower} />
    {lower && <div className="photo-layers">
      <button aria-pressed={!index} onClick={() => select(0)}>Soggetto</button>
      <button aria-pressed={!!index} onClick={() => select(1)}>Sfondo</button>
      {index === 1 && <>
        <button onClick={() => resize(-0.1)}>Sfondo −</button>
        <button onClick={() => resize(0.1)}>Sfondo +</button>
      </>}
      <small>Trascina il livello selezionato sulla foto.</small>
    </div>}
  </>;
}

export function LowerPhoto({ photo, fit }) {
  const { lower, index, updateLower } = photo;
  const [image] = useImage(lower?.src, 'anonymous');
  if (!lower || !image) return null;
  const dimensions = fit ? fit(image) : { width: lower.displayWidth || image.width, height: lower.displayHeight || image.height };
  return <KonvaImage image={image} {...dimensions} {...lower.position} {...lower.scale}
    draggable listening={index === 1}
    onDragEnd={event => updateLower({ position: { x: event.target.x(), y: event.target.y() } })} />;
}
