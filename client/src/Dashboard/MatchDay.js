import React, { useEffect, useRef, useState } from 'react';
import { COMPETITIONS } from '../config/competitions';
import { requestJson } from '../utils/apiClient';
import { buildFullTimeData, hasResult } from '../utils/fulltimeImport';
import * as store from '../utils/projectStore';
import { notify } from '../utils/notify';

const MAX_BATCH = 10;
const score = match => `${match.homeScore} - ${match.awayScore}`;

const MatchDay = () => {
  const [selected, setSelected] = useState(0);
  const [mode, setMode] = useState('results');
  const [state, setState] = useState({ status: 'idle', matches: [], message: '' });
  const [checked, setChecked] = useState([]);
  const [progress, setProgress] = useState(null);
  const requestRef = useRef(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; requestRef.current?.abort(); };
  }, []);

  // Caricamento su richiesta: aprire la dashboard non avvia lo scraping.
  const load = async (competitionIndex, nextMode) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const competition = COMPETITIONS[competitionIndex];
    const params = new URLSearchParams({ country: competition.country, league: competition.league });
    setChecked([]);
    setState({ status: 'loading', matches: [], message: '' });
    try {
      let matches;
      if (nextMode === 'results') {
        params.set('daysBack', '21');
        const data = await requestJson(`/api/get-matches?${params}`, { signal: controller.signal, ttl: 60000, timeout: 95000 });
        matches = (data.matches || []).filter(hasResult).slice(0, 20);
      } else {
        const data = await requestJson(`/api/get-lineup-matches?${params}`, { signal: controller.signal, ttl: 60000, timeout: 95000 });
        matches = (data.matches || []).filter(match => match.isUpcoming).sort((a, b) => a.timestamp - b.timestamp).slice(0, 20);
      }
      if (!controller.signal.aborted) setState({ status: 'ready', matches, message: '' });
    } catch (error) {
      if (!controller.signal.aborted) setState({ status: 'error', matches: [], message: error.message || 'Fonte non raggiungibile.' });
    }
  };

  const changeMode = next => { setMode(next); load(selected, next); };

  const toggle = id => setChecked(list => {
    if (list.includes(id)) return list.filter(item => item !== id);
    return list.length >= MAX_BATCH ? list : [...list, id];
  });

  const createProjects = async () => {
    const competition = COMPETITIONS[selected];
    const chosen = state.matches.filter(match => checked.includes(match.matchId));
    const incomplete = [];
    let created = 0;
    // In sequenza: rispetta i limiti delle fonti.
    for (const [position, match] of chosen.entries()) {
      if (!aliveRef.current) return;
      setProgress(`${position + 1} di ${chosen.length}`);
      const title = `${match.homeTeam}-${match.awayTeam}`;
      try {
        // L'id stabile evita duplicati; un progetto esistente non si sovrascrive.
        if (await store.getProject(`fs-${match.matchId}`)) {
          incomplete.push(`${title}: già nei progetti, non sovrascritto`);
          continue;
        }
        const { data, missing } = await buildFullTimeData(match, competition);
        await store.putProject({
          id: `fs-${match.matchId}`, editor: 'fulltime', data, updatedAt: Date.now(), favorite: false,
          name: `${match.homeTeam} ${score(match)} ${match.awayTeam}`,
        });
        created += 1;
        if (missing.length) incomplete.push(`${title}: manca ${missing.join(', ')}`);
      } catch (error) {
        incomplete.push(`${title}: ${error.message}`);
      }
    }
    if (!aliveRef.current) return;
    setProgress(null);
    setChecked([]);
    notify(`Tabellini creati nei progetti: ${created}.${incomplete.length ? ` Da controllare: ${incomplete.join(' · ')}` : ''}`, incomplete.length ? 'warning' : 'success');
  };

  const active = value => (mode === value && state.status !== 'idle' ? 'ce-btn ce-btn--primary' : 'ce-btn');

  return (
    <section aria-labelledby="dash-matches">
      <h2 id="dash-matches">Partite</h2>
      <div className="dash-match-controls">
        <select className="ce-input" aria-label="Competizione" value={selected} disabled={Boolean(progress)}
          onChange={event => { const value = Number(event.target.value); setSelected(value); if (state.status !== 'idle') load(value, mode); }}>
          {COMPETITIONS.map((competition, index) => <option key={competition.label} value={index}>{competition.label}</option>)}
        </select>
        <button type="button" className={active('results')} disabled={Boolean(progress)} onClick={() => changeMode('results')}>Ultimi risultati</button>
        <button type="button" className={active('upcoming')} disabled={Boolean(progress)} onClick={() => changeMode('upcoming')}>Prossime partite</button>
      </div>
      {state.status === 'idle' && <p className="ce-empty">Scegli la competizione e carica risultati o calendario da Flashscore.</p>}
      {state.status === 'loading' && <p className="ce-empty" role="status">Caricamento partite…</p>}
      {state.status === 'error' && (
        <p className="ce-empty" role="alert">{state.message} <button type="button" className="ce-btn" onClick={() => load(selected, mode)}>Riprova</button></p>
      )}
      {state.status === 'ready' && !state.matches.length && <p className="ce-empty">Nessuna partita nel periodo.</p>}
      {state.matches.length > 0 && (
        <ul className="dash-matches">
          {state.matches.map(match => (
            <li key={match.matchId}>
              <label className={mode === 'results' ? 'dash-match' : 'dash-match dash-match--plain'}>
                {mode === 'results' && <input type="checkbox" checked={checked.includes(match.matchId)} disabled={Boolean(progress)} onChange={() => toggle(match.matchId)} />}
                <time>{match.date}</time>
                <span>{match.homeTeam}</span>
                <b>{mode === 'results' ? score(match) : 'vs'}</b>
                <span>{match.awayTeam}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {mode === 'results' && state.matches.length > 0 && (
        <button type="button" className="ce-btn ce-btn--primary" disabled={!checked.length || Boolean(progress)} onClick={createProjects}>
          {progress ? `Preparazione ${progress}…` : `Crea tabellini (${checked.length}/${MAX_BATCH})`}
        </button>
      )}
    </section>
  );
};

export default MatchDay;
