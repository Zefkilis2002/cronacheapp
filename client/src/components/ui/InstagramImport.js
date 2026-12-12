// Campo «Da Instagram», uguale in tutti gli editor: si incolla il link di un
// post, reel o storia (si carica da solo, oppure Invio / freccia). Con i
// caroselli si sceglie la slide. Incollando uno screenshot (Ctrl+V) si usa
// direttamente l'immagine: è la via per le storie che Instagram non mostra
// senza login.

import React, { useEffect, useId, useRef, useState } from 'react';
import axios from 'axios';
import config from '../../config';
import { blobToDataUrl, imageUrlToDataUrl, instagramProxyUrl, parseInstagramLink } from '../../utils/instagramLink';
import { downloadInstagramVideo } from '../../video/instagramVideo';
import './InstagramImport.css';

const MESSAGES = {
  invalid: 'Non sembra un link Instagram: incolla il link di un post, di un reel o di una storia.',
  offline: `Server non raggiungibile (${config.API_BASE_URL}). Se si è appena risvegliato riprova tra qualche secondo.`,
  tooMany: 'Troppe richieste a Instagram: riprova tra qualche minuto.',
  image: 'Immagine trovata ma non scaricabile: riprova o caricala come file.',
};

function errorText(error) {
  if (!error.response) return error.code === 'ECONNABORTED' ? 'Instagram non ha risposto in tempo: riprova.' : MESSAGES.offline;
  const { status, data } = error.response;
  if (status === 429) return MESSAGES.tooMany;
  if (status === 400) return MESSAGES.invalid;
  return data?.message || `Errore del server (${status}).`;
}

/**
 * @param {object} props
 * @param {(src: string, slide: object|null) => void} props.onImage immagine scelta
 * @param {'dataUrl'|'url'} [props.output] dataUrl (predefinito) o URL originale del CDN
 * @param {(dataUrl: string) => void} [props.onPasteImage] screenshot incollato (predefinito: onImage)
 * @param {string} [props.value] link controllato dall'esterno (es. salvato nel progetto)
 * @param {(link: string) => void} [props.onChange]
 * @param {string} [props.label]
 * @param {boolean} [props.collapsible] mostra solo un pulsante finché non serve
 * @param {(blob: Blob, name: string) => Promise<unknown>} [props.onVideo] se presente, per reel e post video si può usare il video
 */
export default function InstagramImport({
  onImage,
  output = 'dataUrl',
  onPasteImage = null,
  value,
  onChange,
  label = 'Da Instagram',
  collapsible = false,
  disabled = false,
  onVideo = null,
}) {
  const inputId = useId();
  const [localLink, setLocalLink] = useState('');
  const link = value ?? localLink;
  const setLink = onChange || setLocalLink;
  const [open, setOpen] = useState(!collapsible);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(null); // { type: 'error'|'ok'|'info', text }
  const [slides, setSlides] = useState([]);
  const [videoChoice, setVideoChoice] = useState(null);
  const requestRef = useRef(0);
  const inputRef = useRef(null);

  useEffect(() => { if (open && collapsible) inputRef.current?.focus(); }, [open, collapsible]);

  const deliver = async (slide, asVideo = null) => {
    // Reel o post video: si sceglie tra il video e la copertina.
    if (asVideo === null && onVideo && slide.isVideo && slide.videoUrl) {
      setVideoChoice(slide);
      setStatus({ type: 'info', text: 'È un video: usa il video oppure solo la copertina.' });
      setLoading(false);
      return;
    }
    setVideoChoice(null);
    if (asVideo) {
      setLoading(true);
      setStatus({ type: 'info', text: 'Scarico il video…' });
      try {
        const blob = await downloadInstagramVideo(slide.videoUrl, {
          onProgress: (received, total) => setStatus({ type: 'info', text: total ? `Scarico il video… ${Math.round((received / total) * 100)} %` : `Scarico il video… ${(received / 1048576).toFixed(1)} MB` }),
        });
        const added = await onVideo(blob, `instagram_${slide.slide || 1}.mp4`);
        setSlides([]);
        setStatus(added ? { type: 'ok', text: 'Video caricato.' } : { type: 'error', text: 'Video scaricato ma non utilizzabile: vedi il messaggio in alto.' });
      } catch (error) {
        console.error('[Instagram] video non scaricato:', error);
        setStatus({ type: 'error', text: error.message || 'Video non scaricabile: riprova o caricalo come file.' });
      } finally {
        setLoading(false);
      }
      return;
    }
    setLoading(true);
    try {
      const src = output === 'url' ? slide.url : await imageUrlToDataUrl(instagramProxyUrl(slide.url));
      onImage(src, slide);
      setSlides([]);
      setStatus({ type: 'ok', text: slide.totalSlides > 1 ? `Slide ${slide.slide} caricata.` : 'Immagine caricata.' });
    } catch (error) {
      console.error('[Instagram] immagine non scaricata:', error);
      setStatus({ type: 'error', text: MESSAGES.image });
    } finally {
      setLoading(false);
    }
  };

  const load = async (text = link) => {
    const parsed = parseInstagramLink(text);
    if (!parsed) { setStatus({ type: 'error', text: MESSAGES.invalid }); return; }
    const request = ++requestRef.current;
    setLoading(true);
    setSlides([]);
    setVideoChoice(null);
    setStatus({ type: 'info', text: parsed.kind === 'post' ? 'Carico il post…' : 'Carico da Instagram…' });
    try {
      const { data } = await axios.get(`${config.API_BASE_URL}/api/instagram-image`, {
        params: { url: parsed.url, getCarouselImages: true, quality: 'original' },
        timeout: 90000,
      });
      if (request !== requestRef.current) return;
      const items = Array.isArray(data?.items) && data.items.length
        ? data.items
        : (data?.carouselImages || []).map((url, index) => ({ index, slide: index + 1, url, thumbnailUrl: url, isVideo: false }));
      if (!data?.status || !items.length) throw Object.assign(new Error('vuoto'), { response: { status: 404, data } });
      const withTotal = items.map(item => ({ ...item, totalSlides: items.length }));
      if (withTotal.length > 1) {
        setSlides(withTotal);
        setStatus({ type: 'info', text: `Carosello di ${withTotal.length} slide: scegli quale usare.` });
        setLoading(false);
      } else {
        await deliver(withTotal[0]);
      }
    } catch (error) {
      if (request !== requestRef.current) return;
      setStatus({ type: 'error', text: errorText(error) });
      setLoading(false);
    }
  };

  const handlePaste = async (event) => {
    const file = [...(event.clipboardData?.files || [])].find(f => f.type.startsWith('image/'));
    if (file) {
      event.preventDefault();
      const dataUrl = await blobToDataUrl(file);
      (onPasteImage || onImage)(dataUrl, null);
      setSlides([]);
      setStatus({ type: 'ok', text: 'Immagine incollata.' });
      return;
    }
    const text = event.clipboardData?.getData('text') || '';
    if (parseInstagramLink(text)) {
      event.preventDefault();
      setLink(text.trim());
      load(text);
    }
  };

  if (!open) {
    return (
      <button type="button" className="ig-import__open ce-btn ce-btn--sm" onClick={() => setOpen(true)} disabled={disabled}>
        <InstagramGlyph /> {label}
      </button>
    );
  }

  return (
    <div className="ig-import">
      <label className="ig-import__label ce-label" htmlFor={inputId}>
        <InstagramGlyph /> {label}
      </label>
      <div className="ig-import__field">
        <input
          ref={inputRef}
          id={inputId}
          className="ig-import__input ce-raw"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="Incolla il link di un post, reel o storia"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onPaste={handlePaste}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); load(); } }}
          disabled={disabled}
          aria-describedby={`${inputId}-status`}
        />
        <button
          type="button"
          className="ig-import__go"
          onClick={() => load()}
          disabled={disabled || loading || !link.trim()}
          title="Carica da Instagram"
          aria-label="Carica da Instagram"
        >
          {loading ? <span className="ig-import__spinner" aria-hidden="true" /> : (
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
            </svg>
          )}
        </button>
      </div>
      <p id={`${inputId}-status`} className={`ig-import__status ${status ? `is-${status.type}` : ''}`} role={status?.type === 'error' ? 'alert' : 'status'}>
        {status ? status.text : 'Si carica appena incolli il link. Storie non pubbliche: incolla uno screenshot (Ctrl+V).'}
      </p>
      {videoChoice && (
        <div className="ig-import__video-choice" role="group" aria-label="Video o copertina">
          <img src={instagramProxyUrl(videoChoice.thumbnailUrl || videoChoice.url)} alt="Copertina del video" />
          <button type="button" className="ce-btn ce-btn--sm ce-btn--primary" onClick={() => deliver(videoChoice, true)} disabled={loading}>
            Usa il video{videoChoice.videoDuration ? ` (${Math.round(videoChoice.videoDuration)} s)` : ''}
          </button>
          <button type="button" className="ce-btn ce-btn--sm" onClick={() => deliver(videoChoice, false)} disabled={loading}>Usa la copertina</button>
        </div>
      )}
      {slides.length > 0 && (
        <div className="ig-import__slides" role="listbox" aria-label="Slide del carosello">
          {slides.map(slide => (
            <button
              type="button"
              key={slide.index}
              className="ig-import__slide"
              onClick={() => deliver(slide)}
              disabled={loading}
              title={slide.isVideo ? (onVideo && slide.videoUrl ? `Slide ${slide.slide} (video)` : `Slide ${slide.slide} (video: si usa la copertina)`) : `Slide ${slide.slide}`}
            >
              <img src={instagramProxyUrl(slide.thumbnailUrl || slide.url)} alt={`Slide ${slide.slide}`} loading="lazy" />
              <span>{slide.slide}{slide.isVideo ? ' ▶' : ''}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function InstagramGlyph() {
  return (
    <svg className="ig-import__glyph" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}
