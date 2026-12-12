import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { getActiveProject, subscribeActiveProject } from '../../utils/activeProject';
import { FORMATS, WIDTHS, getExportSettings, setExportSettings } from '../../utils/exportSettings';
import { findTool } from '../../config/tools';
import { notify } from '../../utils/notify';
import { collectMediaIds } from '../../video/videoItem';
import Icon from './Icon';

const STATUS = {
  idle: 'Bozza automatica',
  saved: 'Bozza salvata',
  error: 'Bozza non salvata',
  unavailable: 'Salvataggio non disponibile',
};

const isTyping = element => Boolean(element) && (
  ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName) || element.isContentEditable
);

function downloadText(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const Panel = ({ project, close }) => {
  const toolTitle = findTool(project.editor)?.title || project.editor;
  const [name, setName] = useState(() => `${toolTitle} ${new Date().toLocaleDateString('it-IT')}`);
  const [settings, setSettings] = useState(getExportSettings);
  const fileRef = useRef(null);
  const update = patch => setSettings(setExportSettings(patch));
  const fail = error => notify(error.message || 'Operazione non riuscita.', 'error');

  const save = async event => {
    event.preventDefault();
    try {
      const saved = await project.saveProject(name.trim() || toolTitle);
      notify(`Progetto «${saved.name}» salvato.`, 'success');
      close();
    } catch (error) { fail(error); }
  };

  const exportJson = async () => {
    try {
      const result = await project.exportDocument(name.trim() || toolTitle);
      const safe = result.name.replace(/[^a-z0-9]+/gi, '_').toLowerCase() || project.editor;
      downloadText(JSON.stringify(result, null, 2), `${safe}.cronacheapp.json`);
      // I video restano sul dispositivo: nel file c'è solo il riferimento.
      if (collectMediaIds(result.data).size) notify('Il file contiene impaginazione e taglio dei video, ma non i video: aprendolo su un altro dispositivo andranno ricaricati con «Ricarica video».');
    } catch (error) { fail(error); }
  };

  const importJson = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size > 40 * 1024 * 1024) throw new Error('File troppo grande (massimo 40 MB).');
      project.importDocument(await file.text());
      notify('Progetto importato. «Annulla» ripristina lo stato precedente.', 'success');
      close();
    } catch (error) { fail(error); }
  };

  return (
    <div className="ce-popover" role="dialog" aria-label="Progetto">
      <p className="ce-popover-title">Progetto</p>
      <form onSubmit={save}>
        <label>Nome progetto
          <input className="ce-input" value={name} onChange={event => setName(event.target.value)} maxLength={80} />
        </label>
        <div className="ce-popover-row" style={{ marginTop: 8 }}>
          <button type="submit" className="ce-btn ce-btn--primary">Salva progetto</button>
          <Link to="/" className="ce-btn" onClick={close}>I miei progetti</Link>
        </div>
      </form>
      <div className="ce-popover-row">
        <button type="button" className="ce-btn" onClick={exportJson}>Esporta JSON</button>
        <button type="button" className="ce-btn" onClick={() => fileRef.current?.click()}>Importa JSON</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importJson} data-testid="project-file" />
      </div>
      <hr />
      <label>Formato immagine
        <select className="ce-input" value={settings.format} onChange={event => update({ format: event.target.value })}>
          {Object.entries(FORMATS).map(([key, format]) => <option key={key} value={key}>{format.label}</option>)}
        </select>
      </label>
      <label>Larghezza (proporzioni invariate)
        <select className="ce-input" value={settings.width} onChange={event => update({ width: Number(event.target.value) })}>
          {WIDTHS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label className="ce-check">
        <input type="checkbox" checked={settings.checks} onChange={event => update({ checks: event.target.checked })} />
        Controllo qualità all’esportazione
      </label>
      <hr />
      <button type="button" className="ce-btn ce-btn--danger" onClick={() => { project.reset(); close(); notify('Template riportato ai valori iniziali. «Annulla» recupera il lavoro.'); }}>
        Ricomincia dal template iniziale
      </button>
    </div>
  );
};

const ProjectBar = () => {
  const project = useSyncExternalStore(subscribeActiveProject, getActiveProject);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const barRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const outside = event => { if (!barRef.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  useEffect(() => {
    if (!project) return undefined;
    const onKey = event => {
      if (event.key === 'Escape') setOpen(false);
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 's') {
        event.preventDefault();
        setOpen(true);
        return;
      }
      // Nei campi di testo resta l'annullamento nativo del browser.
      if (isTyping(document.activeElement)) return;
      if (key === 'z' && !event.shiftKey) { event.preventDefault(); project.undo(); }
      if (key === 'y' || (key === 'z' && event.shiftKey)) { event.preventDefault(); project.redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [project]);

  useEffect(() => {
    if (!project?.restored) return;
    notify('Bozza precedente ripristinata. Per ripartire: Progetto → Ricomincia dal template iniziale.');
    project.dismissRestored();
  }, [project]);

  if (!project) return null;
  return (
    <div className="ce-dock" ref={barRef}>
      {open && <Panel key={project.editor} project={project} close={close} />}
      <button type="button" className="ce-btn ce-btn--ghost ce-btn--icon" onClick={project.undo} disabled={!project.canUndo} aria-label="Annulla" title="Annulla (Ctrl+Z)"><Icon name="undo" /></button>
      <button type="button" className="ce-btn ce-btn--ghost ce-btn--icon" onClick={project.redo} disabled={!project.canRedo} aria-label="Ripeti" title="Ripeti (Ctrl+Y)"><Icon name="redo" /></button>
      <span className="ce-dock-status" role="status" data-status={project.status}>{STATUS[project.status]}</span>
      <button type="button" className="ce-btn" aria-label="Progetto" aria-expanded={open} onClick={() => setOpen(value => !value)} title="Salva, importa, esporta (Ctrl+S)">
        <Icon name="folder" /><span className="ce-dock-label">Progetto</span>
      </button>
    </div>
  );
};

export default ProjectBar;
