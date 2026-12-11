import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TOOLS, findTool, matchesQuery } from '../../config/tools';
import { isStoreAvailable, listProjects } from '../../utils/projectStore';
import Icon from './Icon';

const CommandPalette = ({ onClose }) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [projects, setProjects] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => {
    const previous = document.activeElement;
    inputRef.current?.focus();
    if (isStoreAvailable()) listProjects().then(setProjects).catch(() => {});
    return () => previous?.focus?.();
  }, []);

  const results = useMemo(() => [
    ...TOOLS.filter(tool => matchesQuery(query, tool.title, tool.category, tool.keywords))
      .map(tool => ({ key: tool.id, label: tool.title, hint: tool.category, icon: tool.icon, to: tool.path })),
    ...projects.filter(project => matchesQuery(query, project.name, findTool(project.editor)?.title))
      .slice(0, 8)
      .map(project => ({ key: project.id, label: project.name, hint: 'Progetto', icon: 'fa-folder', to: `${findTool(project.editor)?.path || '/'}?project=${project.id}` })),
  ], [query, projects]);

  const go = item => { if (!item) return; onClose(); navigate(item.to); };

  const onKeyDown = event => {
    if (event.key === 'Escape') onClose();
    else if (event.key === 'ArrowDown') { event.preventDefault(); setIndex(value => Math.min(results.length - 1, value + 1)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setIndex(value => Math.max(0, value - 1)); }
    else if (event.key === 'Enter') { event.preventDefault(); go(results[index]); }
    else if (event.key === 'Tab') { event.preventDefault(); inputRef.current?.focus(); }
  };

  return (
    <div className="ce-overlay" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <div className="ce-palette" role="dialog" aria-modal="true" aria-label="Ricerca" onKeyDown={onKeyDown}>
        <div className="ce-palette-search">
          <Icon name="search" size={18} />
          <input ref={inputRef} className="ce-input" placeholder="Cerca strumenti e progetti…" aria-label="Cerca strumenti e progetti"
            value={query} onChange={event => { setQuery(event.target.value); setIndex(0); }} />
        </div>
        <ul role="listbox" aria-label="Risultati">
          {results.map((item, position) => (
            <li key={item.key} role="presentation">
              <button type="button" role="option" aria-selected={position === index} className="ce-palette-item"
                onMouseEnter={() => setIndex(position)} onClick={() => go(item)}>
                <i className={`fa-solid ${item.icon}`} aria-hidden="true" />{item.label}<small>{item.hint}</small>
              </button>
            </li>
          ))}
        </ul>
        {!results.length && <p className="ce-empty">Nessun risultato.</p>}
        <p className="ce-palette-foot" aria-hidden="true"><span><kbd>↑</kbd> <kbd>↓</kbd> scegli</span><span><kbd>Invio</kbd> apri</span><span><kbd>Esc</kbd> chiudi</span></p>
      </div>
    </div>
  );
};

export default CommandPalette;
