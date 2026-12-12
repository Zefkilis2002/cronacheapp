// Tutto ciò che serve a un editor Konva per usare i video: orologio di
// riproduzione, caricamento (pulsante, trascinamento, Ctrl+V), memoria,
// copertina per «Scarica immagine» e finestra di export.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useVideoClock } from './videoClock';
import { importVideo, reloadVideo } from './videoImport';
import { collectGarbage, retainOnly } from './videoRegistry';
import { isVideoFile } from './videoLimits';
import { isVideo } from './videoItem';
import { normalizeTrim } from './videoTime';
import { showPosterFrames } from './videoPoster';
import { notify } from '../utils/notify';

const nextFrames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

/**
 * @param {object} options
 * @param {object[]} options.items lista dei livelli (immagini e video)
 * @param {(updater: Function) => void} options.setItems setter della lista
 * @param {(item: object) => void} options.addItem aggiunge un livello in cima e lo seleziona
 * @param {{width: number, height: number}} options.stage dimensioni di design
 * @param {{current: Konva.Stage}} options.stageRef
 * @param {(visible: boolean) => void} options.setShowSelection
 */
export function useEditorVideos({ items, setItems, addItem, stage, stageRef, setShowSelection }) {
  const redrawRef = useRef(null);
  redrawRef.current = () => stageRef.current?.batchDraw();
  const videos = useMemo(() => items.filter(isVideo), [items]);
  const playback = useVideoClock(videos, stage, redrawRef);
  const [status, setStatus] = useState('');
  const [dragging, setDragging] = useState(false);
  const [exporting, setExporting] = useState(false);
  const countRef = useRef(0);
  countRef.current = videos.length;

  // Solo i video presenti restano caricati; gli altri si fermano e liberano
  // memoria (il file resta disponibile per «Annulla»).
  useEffect(() => {
    retainOnly(new Set(videos.map(item => item.mediaId)));
  }, [videos]);

  useEffect(() => () => retainOnly(new Set()), []);

  // Pulizia dei video che nessuna bozza o progetto usa più.
  useEffect(() => {
    const timer = setTimeout(() => collectGarbage().catch(error => console.warn('Pulizia video non riuscita:', error)), 8000);
    return () => clearTimeout(timer);
  }, []);

  const addVideoFile = useCallback(async (file, name) => {
    setStatus('Leggo il video…');
    try {
      playback.clock.pause();
      const { item, warnings } = await importVideo(file, { name, existingVideos: countRef.current, stage, onStatus: setStatus });
      addItem(item);
      notify(`Video aggiunto (${Math.round(item.duration)} s).`);
      warnings.forEach(warning => notify(warning, 'error'));
      return item;
    } catch (error) {
      console.error('Video non caricato:', error);
      notify(error.message || 'Impossibile caricare il video.', 'error');
      return null;
    } finally {
      setStatus('');
    }
  }, [addItem, playback.clock, stage]);

  const updateVideo = useCallback((id, changes) => {
    setItems(prev => prev.map(item => (item.id === id ? { ...item, ...changes } : item)));
  }, [setItems]);

  const reload = useCallback(async (item, file) => {
    try {
      const info = await reloadVideo(file, item);
      const duration = Math.round(info.duration * 1000) / 1000;
      const trim = normalizeTrim({ start: item.start, end: item.end, duration });
      updateVideo(item.id, { duration, ...trim, displayWidth: info.width, displayHeight: info.height, hasAudio: info.hasAudio, name: file.name || item.name });
      notify('Video ricaricato.');
    } catch (error) {
      notify(error.message || 'Impossibile ricaricare il video.', 'error');
    }
  }, [updateVideo]);

  // Trascinamento di un file video in qualsiasi punto dell'editor.
  const dropProps = useMemo(() => {
    const hasFiles = event => [...(event.dataTransfer?.types || [])].includes('Files');
    return {
      onDragOver: event => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setDragging(true);
      },
      onDragLeave: event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
      },
      onDrop: event => {
        const file = [...(event.dataTransfer?.files || [])].find(isVideoFile);
        setDragging(false);
        if (!file) return;
        event.preventDefault();
        addVideoFile(file);
      },
    };
  }, [addVideoFile]);

  // Ctrl+V di un file video (es. copiato da Esplora file).
  useEffect(() => {
    const onPaste = event => {
      const file = [...(event.clipboardData?.files || [])].find(isVideoFile);
      if (!file) return;
      event.preventDefault();
      addVideoFile(file);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addVideoFile]);

  /** Per «Scarica immagine»: esegue `task` con i video sulla copertina. */
  const withPosterFrames = useCallback(async task => {
    if (!videos.length) return task();
    playback.clock.pause();
    const restore = await showPosterFrames(videos);
    stageRef.current?.batchDraw();
    await nextFrames();
    try {
      return await task();
    } finally {
      restore();
    }
  }, [videos, playback.clock, stageRef]);

  const prepareExport = useCallback(async () => {
    playback.clock.pause();
    setShowSelection(false);
    await nextFrames();
    return () => setShowSelection(true);
  }, [playback.clock, setShowSelection]);

  return {
    videos, playback, status, dragging, dropProps, addVideoFile, updateVideo, reload, withPosterFrames,
    exporting, openExport: () => { playback.clock.pause(); setExporting(true); }, closeExport: () => setExporting(false),
    exportProps: {
      getStage: () => stageRef.current, items, design: stage, prepare: prepareExport, onClose: () => setExporting(false),
    },
  };
}
