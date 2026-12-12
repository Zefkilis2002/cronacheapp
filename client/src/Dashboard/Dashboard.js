import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIES, TOOLS, findTool, matchesQuery } from '../config/tools';
import * as store from '../utils/projectStore';
import { notify } from '../utils/notify';
// Eliminando un progetto si liberano anche i video che nessun altro usa.
import { collectGarbage } from '../video/videoRegistry';
import MatchDay from './MatchDay';
import Icon from '../components/ui/Icon';
import './Dashboard.css';

const FAVORITES_KEY = 'cronacheapp.favorites';

const readFavorites = () => {
  try {
    const list = JSON.parse(window.localStorage.getItem(FAVORITES_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch { return []; }
};

const when = timestamp => new Date(timestamp).toLocaleString('it-IT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

function useLibrary() {
  const [library, setLibrary] = useState({ drafts: [], projects: [], loaded: !store.isStoreAvailable() });
  const refresh = useCallback(() => {
    if (!store.isStoreAvailable()) return;
    Promise.all([store.listDrafts(), store.listProjects()])
      .then(([drafts, projects]) => setLibrary({ drafts, projects, loaded: true }))
      .catch(error => {
        console.error('Lettura progetti non riuscita:', error);
        setLibrary({ drafts: [], projects: [], loaded: true });
      });
  }, []);
  useEffect(() => {
    refresh();
    window.addEventListener(store.PROJECTS_EVENT, refresh);
    return () => window.removeEventListener(store.PROJECTS_EVENT, refresh);
  }, [refresh]);
  return library;
}

const ToolCard = ({ tool, favorite, onFavorite }) => (
  <div className="dash-tool">
    <Link to={tool.path} className="ce-card">
      <span className="dash-card-icon" aria-hidden="true"><i className={`fa-solid ${tool.icon}`} /></span>
      <strong>{tool.title}</strong>
      <span>{tool.description}</span>
    </Link>
    <button type="button" className="dash-star" aria-pressed={favorite} aria-label={`Preferito: ${tool.title}`} onClick={() => onFavorite(tool.id)}>
      <Icon name="star" size={18} filled={favorite} />
    </button>
  </div>
);

const ProjectRow = ({ project }) => {
  const [confirming, setConfirming] = useState(false);
  const tool = findTool(project.editor);
  const run = action => action.catch(error => notify(error.message || 'Operazione non riuscita.', 'error'));
  return (
    <li className="dash-project">
      <button type="button" className="dash-star dash-star--inline" aria-pressed={Boolean(project.favorite)} aria-label={`Preferito: ${project.name}`}
        onClick={() => run(store.putProject({ ...project, favorite: !project.favorite }))}><Icon name="star" size={18} filled={Boolean(project.favorite)} /></button>
      <Link to={`${tool?.path || '/'}?project=${project.id}`} className="dash-project-name">
        <strong>{project.name}</strong>
        <span>{tool?.title || project.editor} · {when(project.updatedAt)}</span>
      </Link>
      <button type="button" className="ce-btn ce-btn--ghost" onClick={() => run(store.duplicateProject(project.id))}>Duplica</button>
      <button type="button" className="ce-btn ce-btn--ghost ce-btn--danger" onBlur={() => setConfirming(false)}
        onClick={() => (confirming ? run(store.deleteProject(project.id).then(() => collectGarbage())) : setConfirming(true))}>
        {confirming ? 'Conferma eliminazione' : 'Elimina'}
      </button>
    </li>
  );
};

const Dashboard = () => {
  const [query, setQuery] = useState('');
  const [favorites, setFavorites] = useState(readFavorites);
  const { drafts, projects, loaded } = useLibrary();

  const toggleFavorite = id => setFavorites(list => {
    const next = list.includes(id) ? list.filter(item => item !== id) : [...list, id];
    try { window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next)); } catch { /* solo per questa sessione */ }
    return next;
  });

  const tools = TOOLS.filter(tool => matchesQuery(query, tool.title, tool.category, tool.description, tool.keywords));
  const shownProjects = useMemo(() => projects
    .filter(project => matchesQuery(query, project.name, findTool(project.editor)?.title))
    .sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite))), [projects, query]);
  const favoriteTools = tools.filter(tool => favorites.includes(tool.id));
  const resumable = drafts.filter(draft => findTool(draft.editor)).slice(0, 4);

  return (
    <main className="dash">
      <header className="dash-hero">
        <div>
          <p className="dash-kicker">Cronache Elleniche</p>
          <h1>Cosa pubblichiamo oggi?</h1>
          {/* Pagine statiche fuori dall'app React: link normali, non <Link>. */}
          <p className="dash-links">
            <a href="/esempi/index.html">Esempi di post per tipo</a>
            <a href="/llms-full.txt">Guida per assistenti AI</a>
          </p>
        </div>
        <input type="search" className="ce-input dash-search" placeholder="Cerca strumenti e progetti…" aria-label="Cerca nella dashboard"
          value={query} onChange={event => setQuery(event.target.value)} />
      </header>

      {resumable.length > 0 && !query && (
        <section aria-labelledby="dash-resume">
          <h2 id="dash-resume">Riprendi il lavoro</h2>
          <div className="dash-grid">
            {resumable.map(draft => {
              const tool = findTool(draft.editor);
              return (
                <Link key={draft.editor} to={tool.path} className="ce-card">
                  <span className="dash-card-icon" aria-hidden="true"><i className={`fa-solid ${tool.icon}`} /></span>
                  <strong>{tool.title}</strong>
                  <span>Bozza del {when(draft.updatedAt)}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {favoriteTools.length > 0 && !query && (
        <section aria-labelledby="dash-favorites">
          <h2 id="dash-favorites">Preferiti</h2>
          <nav className="dash-grid" aria-label="Preferiti">
            {favoriteTools.map(tool => (
              <Link key={tool.id} to={tool.path} className="ce-card">
                <span className="dash-card-icon" aria-hidden="true"><i className={`fa-solid ${tool.icon}`} /></span>
                <strong>{tool.title}</strong>
                <span>{tool.category}</span>
              </Link>
            ))}
          </nav>
        </section>
      )}

      <section aria-labelledby="dash-tools">
        <h2 id="dash-tools">Strumenti</h2>
        {!tools.length && <p className="ce-empty">Nessuno strumento corrisponde alla ricerca.</p>}
        <div className="dash-categories">
          {CATEGORIES.filter(category => tools.some(tool => tool.category === category)).map(category => (
            <div key={category} className="dash-category">
              <h3>{category}</h3>
              {tools.filter(tool => tool.category === category).map(tool => (
                <ToolCard key={tool.id} tool={tool} favorite={favorites.includes(tool.id)} onFavorite={toggleFavorite} />
              ))}
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="dash-projects">
        <h2 id="dash-projects">Progetti salvati</h2>
        {loaded && !shownProjects.length && (
          <p className="ce-empty">{query ? 'Nessun progetto corrisponde alla ricerca.' : 'Nessun progetto salvato. In un editor premi «Progetto», poi «Salva progetto».'}</p>
        )}
        <ul className="dash-projects">{shownProjects.map(project => <ProjectRow key={project.id} project={project} />)}</ul>
        <p className="dash-note">Bozze e progetti restano in questo browser. Per spostarli o conservarne una copia usa «Esporta JSON».</p>
      </section>

      {!query && <MatchDay />}
    </main>
  );
};

export default Dashboard;
