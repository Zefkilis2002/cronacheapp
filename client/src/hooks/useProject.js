import { useCallback, useEffect, useRef, useState } from 'react';
import * as store from '../utils/projectStore';
import { buildDocument, decodeLinkData, packSnapshot, parseDocument, toPortable, unpackSnapshot, validateData } from '../utils/snapshot';
import { notify } from '../utils/notify';
import { setActiveProject } from '../utils/activeProject';

const SAVE_DELAY = 700;
const HISTORY_DELAY = 400;
const HISTORY_LIMIT = 60;

// Gli URL delle foto restano validi finché sono raggiungibili, anche con Ripeti.
export function photoUrls(states) {
  const urls = new Set();
  const add = url => { if (typeof url === 'string' && url.startsWith('blob:')) urls.add(url); };
  for (const state of states) {
    add(state?.userImage);
    for (const item of state?.backgroundImages || []) {
      add(item?.src);
      add(item?.originalSrc);
      add(item?.hdSrc);
    }
    // Le foto nei cerchi (News) arrivano da file caricati come le foto di sfondo.
    for (const item of state?.logos || []) {
      if (item?.circle) add(item.src);
    }
  }
  return urls;
}

const same = (a, b) => Object.keys(a).every(key => a[key] === b[key]);

/**
 * Bozza automatica, annulla/ripeti e progetti per un editor.
 * `fields` è { nome: [valore, setter] }: lo stato deve essere aggiornato in modo
 * immutabile, così la cronologia conserva solo riferimenti.
 * `sanitize` può ripulire singoli campi provenienti dall'esterno.
 * `adapt` completa i dati in ingresso (per esempio campi derivati da un link).
 */
export function useProject(editor, fields, { sanitize = {}, adapt } = {}) {
  const values = {};
  Object.keys(fields).forEach(key => { values[key] = fields[key][0]; });

  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const sanitizeRef = useRef(sanitize);
  const adaptRef = useRef(adapt);
  const defaultsRef = useRef(null);
  if (!defaultsRef.current) defaultsRef.current = values;

  const cacheRef = useRef(new Map());
  const urlsRef = useRef(new Set());
  const previousPhotos = useRef(new Set());
  const readyRef = useRef(false);
  const mountedRef = useRef(false);
  const dirtyRef = useRef(false);
  const saveTimer = useRef(null);
  const saveQueue = useRef(Promise.resolve());
  const historyTimer = useRef(null);
  const history = useRef({ past: [], future: [], present: values });

  const [status, setStatus] = useState(store.isStoreAvailable() ? 'idle' : 'unavailable');
  const [steps, setSteps] = useState({ undo: 0, redo: 0 });
  const [restored, setRestored] = useState(false);

  const syncSteps = useCallback(() => {
    setSteps({ undo: history.current.past.length, redo: history.current.future.length });
  }, []);

  const apply = useCallback(next => {
    Object.entries(next).forEach(([key, value]) => {
      if (valuesRef.current[key] !== value) fieldsRef.current[key]?.[1](value);
    });
  }, []);

  const hydrate = useCallback(packed => {
    const safe = validateData(defaultsRef.current, packed);
    if (('userImage' in safe || 'instagramImage' in safe) && 'backgroundImages' in defaultsRef.current) {
      if (!('backgroundImages' in safe)) safe.backgroundImages = [];
      if (editor === 'fulltime') {
        if (!('instagramImage' in safe)) safe.instagramImage = null;
        if (!('userImage' in safe)) safe.userImage = null;
      }
    }
    const urls = new Map();
    const data = unpackSnapshot(safe, cacheRef.current, urls);
    urls.forEach(url => urlsRef.current.add(url));
    Object.entries(sanitizeRef.current).forEach(([key, fn]) => { if (key in data) data[key] = fn(data[key]); });
    return adaptRef.current ? adaptRef.current(data) : data;
  }, [editor]);

  // I salvataggi vanno in fila: se due partissero insieme (timer, chiusura
  // scheda, smontaggio) mentre si leggono le foto, il più vecchio potrebbe
  // finire per ultimo e sovrascrivere la bozza più recente.
  const saveDraft = useCallback(() => {
    clearTimeout(saveTimer.current);
    const run = async () => {
      if (!dirtyRef.current || !store.isStoreAvailable()) return;
      dirtyRef.current = false;
      try {
        const data = await packSnapshot(valuesRef.current, cacheRef.current);
        await store.putDraft({ editor, data, updatedAt: Date.now() });
        setStatus('saved');
      } catch (error) {
        dirtyRef.current = true;
        console.error('Salvataggio bozza non riuscito:', error);
        setStatus('error');
      }
    };
    saveQueue.current = saveQueue.current.then(run);
    return saveQueue.current;
  }, [editor]);

  const commitHistory = useCallback(() => {
    clearTimeout(historyTimer.current);
    const timeline = history.current;
    if (same(valuesRef.current, timeline.present)) return;
    timeline.past = [...timeline.past, timeline.present].slice(-HISTORY_LIMIT);
    timeline.present = valuesRef.current;
    timeline.future = [];
    syncSteps();
  }, [syncSteps]);

  // Ripristino iniziale: link con dati, progetto richiesto oppure ultima bozza.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      let data = null;
      let previous = null;
      let fromDraft = false;
      try {
        const projectId = new URLSearchParams(window.location.search).get('project');
        const linked = decodeLinkData(window.location.hash);
        // Aprendo un progetto o un link, la bozza in corso resta recuperabile
        // con «annulla».
        if ((linked || projectId) && store.isStoreAvailable()) {
          const draft = await store.getDraft(editor);
          if (draft?.data) previous = { ...valuesRef.current, ...hydrate(draft.data) };
        }
        if (linked) {
          data = hydrate(linked.data || linked);
        } else if (store.isStoreAvailable()) {
          const record = projectId ? await store.getProject(projectId) : await store.getDraft(editor);
          if (record?.data && (!projectId || record.editor === editor)) {
            data = hydrate(record.data);
            fromDraft = !projectId;
          }
        }
        // Il link è già applicato: ricaricando si riparte dalla bozza.
        if (!cancelled && (linked || projectId)) window.history.replaceState(window.history.state, '', window.location.pathname);
        if (!cancelled && (linked || (projectId && data))) dirtyRef.current = true;
      } catch (error) {
        console.error('Ripristino progetto non riuscito:', error);
        notify(`Impossibile aprire il progetto: ${error.message}`, 'error');
      }
      if (cancelled) return;
      if (data && Object.keys(data).length) {
        const next = { ...valuesRef.current, ...data };
        history.current = { past: previous ? [previous] : [], future: [], present: next };
        apply(next);
        syncSteps();
        setRestored(fromDraft);
      }
      readyRef.current = true;
    };
    load();
    return () => { cancelled = true; };
  }, [editor, apply, hydrate, syncSteps]);

  // Un link con dati aperto mentre l'editor è già a schermo cambia solo l'hash:
  // la pagina non si ricarica, quindi va applicato qui.
  useEffect(() => {
    const openLink = () => {
      if (!readyRef.current) return;
      try {
        const linked = decodeLinkData(window.location.hash);
        if (!linked) return;
        window.history.replaceState(window.history.state, '', window.location.pathname);
        const data = hydrate(linked.data || linked);
        if (!Object.keys(data).length) throw new Error('nessun campo compatibile con questo editor.');
        commitHistory();
        apply({ ...valuesRef.current, ...data });
      } catch (error) {
        console.error('Link con dati non valido:', error);
        notify(`Impossibile aprire il link: ${error.message}`, 'error');
      }
    };
    window.addEventListener('hashchange', openLink);
    return () => window.removeEventListener('hashchange', openLink);
  }, [apply, commitHistory, hydrate]);

  const dependencies = Object.values(values);
  const previousRef = useRef(dependencies);
  useEffect(() => {
    const changed = dependencies.some((value, index) => value !== previousRef.current[index]);
    previousRef.current = dependencies;
    if (!changed) return;
    if (!readyRef.current) return;
    // Dopo annulla/ripeti il presente coincide già con lo stato applicato.
    if (!same(valuesRef.current, history.current.present)) {
      clearTimeout(historyTimer.current);
      historyTimer.current = setTimeout(commitHistory, HISTORY_DELAY);
    }
    dirtyRef.current = true;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(saveDraft, SAVE_DELAY);
  });

  useEffect(() => {
    const { past, present, future } = history.current;
    const retained = photoUrls([valuesRef.current, present, ...past, ...future]);
    for (const url of previousPhotos.current) {
      if (!retained.has(url)) {
        URL.revokeObjectURL(url);
        cacheRef.current.delete(url);
        urlsRef.current.delete(url);
      }
    }
    retained.forEach(url => urlsRef.current.add(url));
    previousPhotos.current = retained;
  }, [values.backgroundImages, values.userImage, values.logos, steps]);

  // Chiusura scheda o cambio sezione: salva subito le modifiche in sospeso.
  useEffect(() => {
    const flush = () => { if (document.visibilityState !== 'visible') saveDraft(); };
    window.addEventListener('pagehide', saveDraft);
    document.addEventListener('visibilitychange', flush);
    const urls = urlsRef.current;
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      window.removeEventListener('pagehide', saveDraft);
      document.removeEventListener('visibilitychange', flush);
      clearTimeout(historyTimer.current);
      saveDraft().finally(() => {
        // In StrictMode il componente viene rimontato subito: si revoca solo
        // dopo un vero smontaggio.
        setTimeout(() => {
          if (!mountedRef.current) urls.forEach(url => URL.revokeObjectURL(url));
        }, 0);
      });
    };
  }, [saveDraft]);

  const travel = useCallback((from, to) => {
    commitHistory();
    const timeline = history.current;
    if (!timeline[from].length) return;
    const next = timeline[from][timeline[from].length - 1];
    timeline[from] = timeline[from].slice(0, -1);
    timeline[to] = [...timeline[to], timeline.present];
    timeline.present = next;
    apply(next);
    syncSteps();
  }, [apply, commitHistory, syncSteps]);

  const undo = useCallback(() => travel('past', 'future'), [travel]);
  const redo = useCallback(() => travel('future', 'past'), [travel]);

  const reset = useCallback(async () => {
    commitHistory();
    apply(defaultsRef.current);
    setRestored(false);
  }, [apply, commitHistory]);

  const saveProject = useCallback(async name => {
    const data = await packSnapshot(valuesRef.current, cacheRef.current);
    const project = { id: store.newId(), editor, name, data, updatedAt: Date.now(), favorite: false };
    await store.putProject(project);
    return project;
  }, [editor]);

  const exportDocument = useCallback(async name => {
    const packed = await packSnapshot(valuesRef.current, cacheRef.current);
    return buildDocument(editor, await toPortable(packed), name);
  }, [editor]);

  const importDocument = useCallback(text => {
    const document = parseDocument(text, editor);
    const data = hydrate(document.data);
    if (!Object.keys(data).length) throw new Error('Il progetto non contiene campi compatibili con questo editor.');
    commitHistory();
    apply({ ...valuesRef.current, ...data });
  }, [editor, hydrate, apply, commitHistory]);

  const dismissRestored = useCallback(() => setRestored(false), []);
  const canUndo = steps.undo > 0;
  const canRedo = steps.redo > 0;

  useEffect(() => {
    setActiveProject({
      editor, status, restored, dismissRestored, canUndo, canRedo,
      undo, redo, reset, saveProject, exportDocument, importDocument,
    });
  }, [editor, status, restored, dismissRestored, canUndo, canRedo, undo, redo, reset, saveProject, exportDocument, importDocument]);

  useEffect(() => () => setActiveProject(null), []);
}
