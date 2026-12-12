// Miniatura di un video nella lista dei livelli.
import React from 'react';
import { useVideoEntry } from './videoRegistry';
import { formatTime, clipLength } from './videoTime';
import './video.css';

export default function VideoThumb({ item }) {
  const entry = useVideoEntry(item.mediaId);
  const missing = !entry || entry.status === 'missing' || entry.status === 'error';
  return (
    <>
      <div className="video-thumb" role="img" aria-label={missing ? 'Video mancante' : `Video ${item.name || ''}`}
        style={entry?.thumb ? { backgroundImage: `url(${entry.thumb})` } : undefined}>
        {!entry?.thumb && (missing ? '!' : '▶')}
      </div>
      <span className="video-badge">{missing ? 'Manca' : `▶ ${formatTime(clipLength(item), 0)}`}</span>
    </>
  );
}
