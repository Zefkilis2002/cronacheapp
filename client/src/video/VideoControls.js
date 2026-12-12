// Comandi del video selezionato, uguali in tutti gli editor: riproduzione,
// timeline, taglio, audio, loop, copertina e ricarica del file.
import React, { useId, useRef, useState } from 'react';
import { clipLength, formatTime, normalizeTrim, posterTime, sourceTime } from './videoTime';
import { useVideoEntry } from './videoRegistry';
import { ACCEPT } from './videoLimits';
import './video.css';

export default function VideoControls({ item, update, playback, onReload, onExport, exportDisabled = false }) {
  const id = useId();
  const reloadRef = useRef(null);
  const [busy, setBusy] = useState('');
  const entry = useVideoEntry(item.mediaId);
  const { clock, playing, time, duration } = playback;
  const { start, end } = normalizeTrim(item);
  const total = item.duration || end;
  const missing = !entry || entry.status === 'missing' || entry.status === 'error';
  const cover = posterTime(item);

  const setTrim = (changes, previewAt) => {
    const trim = normalizeTrim({ ...item, ...changes });
    const poster = Math.min(Math.max(item.poster ?? trim.start, trim.start), trim.end);
    update({ ...trim, poster });
    clock.preview(item.id, previewAt === 'end' ? trim.end : trim.start);
  };

  const reload = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy('Carico il video…');
    try {
      await onReload(file);
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="video-controls" aria-label="Comandi del video">
      <header className="video-controls__head">
        <strong>Video{item.name ? ` · ${item.name}` : ''}</strong>
        <span>{formatTime(clipLength(item))} di {formatTime(total)}</span>
      </header>

      {missing && (
        <p className="video-controls__alert" role="alert">
          {entry?.status === 'error' ? entry.error : 'Il file di questo video non è su questo dispositivo. Ricaricalo: taglio, volume e posizione restano quelli salvati.'}
        </p>
      )}

      <div className="video-controls__row">
        <button type="button" className="video-controls__play" onClick={() => clock.toggle()} disabled={missing || !duration}
          aria-label={playing ? 'Pausa' : 'Riproduci'} title={playing ? 'Pausa' : 'Riproduci tutti i video'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <input type="range" className="video-controls__timeline" min="0" max={duration || 0} step="0.01" value={Math.min(time, duration || 0)}
          aria-label="Posizione nella timeline" onChange={event => clock.seek(Number(event.target.value))} disabled={!duration} />
        <span className="video-controls__time">{formatTime(time)} / {formatTime(duration)}</span>
      </div>

      <fieldset className="video-controls__group" disabled={missing}>
        <legend>Taglio</legend>
        <label htmlFor={`${id}-start`}>Inizio <output>{formatTime(start)}</output></label>
        <input id={`${id}-start`} type="range" min="0" max={total} step="0.05" value={start}
          onChange={event => setTrim({ start: Number(event.target.value) }, 'start')} />
        <label htmlFor={`${id}-end`}>Fine <output>{formatTime(end)}</output></label>
        <input id={`${id}-end`} type="range" min="0" max={total} step="0.05" value={end}
          onChange={event => setTrim({ end: Number(event.target.value) }, 'end')} />
        <button type="button" className="video-controls__small" onClick={() => setTrim({ start: 0, end: total }, 'start')}
          disabled={start === 0 && end === total}>Video intero</button>
      </fieldset>

      <fieldset className="video-controls__group" disabled={missing}>
        <legend>Audio e ripetizione</legend>
        <label className="video-controls__check" title={item.hasAudio === false ? 'Questo video non ha una traccia audio' : undefined}>
          <input type="checkbox" checked={!item.muted && item.hasAudio !== false} disabled={item.hasAudio === false}
            onChange={event => update({ muted: !event.target.checked })} />
          Audio {item.hasAudio === false ? '(assente nel file)' : ''}
        </label>
        <label htmlFor={`${id}-volume`}>Volume <output>{Math.round((item.volume ?? 1) * 100)} %</output></label>
        <input id={`${id}-volume`} type="range" min="0" max="100" step="1" value={Math.round((item.volume ?? 1) * 100)}
          disabled={item.muted || item.hasAudio === false} onChange={event => update({ volume: Number(event.target.value) / 100 })} />
        <label className="video-controls__check">
          <input type="checkbox" checked={Boolean(item.loop)} onChange={event => update({ loop: event.target.checked })} />
          Ripeti in loop fino alla fine del video più lungo
        </label>
      </fieldset>

      <fieldset className="video-controls__group" disabled={missing}>
        <legend>Copertina <output>{formatTime(cover)}</output></legend>
        <p className="video-controls__hint">È il fotogramma usato da «Scarica immagine».</p>
        <div className="video-controls__row">
          <button type="button" className="video-controls__small" onClick={() => update({ poster: sourceTime(item, time) })}>
            Usa il fotogramma attuale
          </button>
          <button type="button" className="video-controls__small" onClick={() => clock.preview(item.id, cover)}>Mostra copertina</button>
        </div>
      </fieldset>

      <div className="video-controls__row">
        <input ref={reloadRef} type="file" accept={ACCEPT} hidden onChange={reload} />
        <button type="button" className="video-controls__small" onClick={() => reloadRef.current?.click()} disabled={!!busy}>
          {busy || 'Ricarica video'}
        </button>
        {onExport && (
          <button type="button" className="video-controls__export" onClick={onExport} disabled={exportDisabled}>
            Scarica video
          </button>
        )}
      </div>
    </section>
  );
}
