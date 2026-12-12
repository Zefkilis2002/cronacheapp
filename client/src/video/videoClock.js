// Orologio unico dei video di un editor: play/pausa li fa partire tutti
// insieme, con taglio e loop, così l'anteprima corrisponde all'export.
// In pausa non gira nessun ciclo; in riproduzione si ridisegna solo quando un
// video ha un fotogramma nuovo (requestVideoFrameCallback, dove c'è).
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { clipLength, normalizeTrim, outputDuration, sourceTime } from './videoTime';
import { isOffStage, isVideo } from './videoItem';
import { getEntry, onVideoFrame, subscribe as subscribeRegistry } from './videoRegistry';

const DRIFT = 0.3;
const SEEK_EPSILON = 0.02;
const NOTIFY_EVERY = 100;
const hasFrameCallback = typeof HTMLVideoElement !== 'undefined' && 'requestVideoFrameCallback' in HTMLVideoElement.prototype;

export function createVideoClock({ redraw, stage }) {
  let items = [];
  let playing = false;
  let time = 0;
  let startedAt = 0;
  let raf = 0;
  let lastNotify = 0;
  let state = { playing: false, time: 0, duration: 0 };
  const listeners = new Set();
  const watched = new Set();

  const duration = () => outputDuration(items);
  const element = item => {
    const entry = getEntry(item.mediaId);
    return entry?.status === 'ready' ? entry.video : null;
  };

  function notify(force = false) {
    const now = performance.now();
    if (!force && now - lastNotify < NOTIFY_EVERY) return;
    lastNotify = now;
    state = { playing, time, duration: duration() };
    listeners.forEach(listener => listener());
  }

  function seekElement(video, target) {
    if (Math.abs(video.currentTime - target) > SEEK_EPSILON) video.currentTime = target;
  }

  /** In pausa ogni video mostra il fotogramma del tempo corrente. */
  function syncPaused() {
    items.forEach(item => {
      const video = element(item);
      if (!video) return;
      if (!video.paused) video.pause();
      seekElement(video, sourceTime(item, time));
    });
  }

  function watchFrames(video) {
    if (!hasFrameCallback || watched.has(video)) return;
    watched.add(video);
    const onFrame = () => {
      if (!playing || video.paused) { watched.delete(video); return; }
      redraw();
      video.requestVideoFrameCallback(onFrame);
    };
    video.requestVideoFrameCallback(onFrame);
  }

  function drive(item, t, fromGesture = false) {
    const video = element(item);
    if (!video) return;
    const target = sourceTime(item, t);
    const { end } = normalizeTrim(item);
    const offStage = isOffStage(item, stage.width, stage.height);
    const frozen = !item.loop && t >= clipLength(item);
    video.muted = Boolean(item.muted) || offStage;
    video.volume = Math.min(1, Math.max(0, Number(item.volume ?? 1)));
    if (offStage || frozen) {
      if (!video.paused) video.pause();
      if (Math.abs(video.currentTime - target) > 0.05) video.currentTime = target;
      return;
    }
    if (fromGesture || Math.abs(video.currentTime - target) > DRIFT || video.currentTime > end + 0.05) video.currentTime = target;
    if (video.paused) video.play().catch(() => { /* bloccato dal browser: resta in pausa */ });
    watchFrames(video);
  }

  function tick(now) {
    const total = duration();
    if (!playing || !total) { pause(); return; }
    let t = (now - startedAt) / 1000;
    if (t >= total) { startedAt = now; t = 0; }
    time = t;
    items.forEach(item => drive(item, t));
    if (!hasFrameCallback) redraw();
    notify();
    raf = requestAnimationFrame(tick);
  }

  function play() {
    const total = duration();
    if (playing || !total) return;
    if (time >= total - 0.05) time = 0;
    playing = true;
    startedAt = performance.now() - time * 1000;
    // play() dentro il clic: Safari su iPhone altrimenti blocca l'audio.
    items.forEach(item => drive(item, time, true));
    raf = requestAnimationFrame(tick);
    notify(true);
  }

  function pause() {
    const was = playing;
    playing = false;
    cancelAnimationFrame(raf);
    syncPaused();
    if (was) redraw();
    notify(true);
  }

  function seek(t) {
    time = Math.min(Math.max(0, Number(t) || 0), duration());
    if (playing) {
      startedAt = performance.now() - time * 1000;
      items.forEach(item => drive(item, time, true));
    } else {
      syncPaused();
    }
    notify(true);
  }

  /** Mostra un istante del file (taglio, copertina) senza muovere l'orologio. */
  function preview(itemId, seconds) {
    if (playing) pause();
    const item = items.find(entry => entry.id === itemId);
    const video = item && element(item);
    if (video) seekElement(video, seconds);
  }

  function setItems(next) {
    items = next.filter(isVideo);
    const total = duration();
    if (time > total) time = total;
    if (!playing) syncPaused();
    notify(true);
  }

  const onHidden = () => { if (document.visibilityState === 'hidden') pause(); };

  return {
    play, pause, seek, preview, setItems,
    toggle: () => (playing ? pause() : play()),
    getState: () => state,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    /** Collega l'orologio al registro; la funzione restituita lo scollega. */
    attach() {
      const stopFrames = onVideoFrame(redraw);
      const stopRegistry = subscribeRegistry(() => { if (!playing) syncPaused(); });
      document.addEventListener('visibilitychange', onHidden);
      return () => {
        pause();
        stopFrames();
        stopRegistry();
        document.removeEventListener('visibilitychange', onHidden);
      };
    },
  };
}

/** Orologio legato alla vita dell'editor; `redrawRef.current()` ridisegna lo stage. */
export function useVideoClock(items, stage, redrawRef) {
  const clock = useMemo(
    () => createVideoClock({ redraw: () => redrawRef.current?.(), stage }),
    // Un orologio per editor: dimensioni dello stage e ref non cambiano.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  useEffect(() => clock.attach(), [clock]);
  useEffect(() => { clock.setItems(items); }, [clock, items]);
  const state = useSyncExternalStore(clock.subscribe, clock.getState);
  return { clock, ...state };
}
