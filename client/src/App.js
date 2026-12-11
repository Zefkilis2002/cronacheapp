import React, { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import NavBar from "./components/NavBar/NavBar";
import Toaster from "./components/ui/Toaster";
import CommandPalette from "./components/ui/CommandPalette";
import { startServerKeepAlive } from "./utils/serverWarmup";
import "./App.css";
import "./components/ui/ui.css";

const pages = {
  '/': () => import('./Dashboard/Dashboard'),
  '/fulltime': () => import('./FullTimeEditor/FullTimeEditor'),
  '/news': () => import('./NewsEditor/NewsEditor'),
  '/bio-creator': () => import('./BioCreator/BioCreator'),
  '/classifica': () => import('./Classifica/Classifica'),
  '/lineup': () => import('./LineUp/LineUp'),
  '/lineup-v2': () => import('./LineUpV2/LineUpV2'),
  '/starting-xi': () => import('./StartingXI/StartingXI'),
  '/squad': () => import('./SquadList/SquadList'),
  '/keyplayers': () => import('./KeyPlayers/KeyPlayers'),
  '/player-stats': () => import('./PlayerStats/PlayerStats'),
  '/campionati': () => import('./LeagueHistory/LeagueHistory'),
};

const routes = Object.entries(pages).map(([path, load]) => [path, lazy(load)]);
const Dashboard = routes[0][1];

// Scarica il codice della pagina quando il puntatore o il focus raggiungono il
// suo link, così il clic successivo non attende la rete.
const preload = path => pages[path]?.().catch(() => {});

const Loading = () => (
  <div className="ce-skeleton" role="status"><i className="ce-sr">Caricamento…</i><span /><span /><span /></div>
);

function App() {
  const [searching, setSearching] = useState(false);
  const closeSearch = useCallback(() => setSearching(false), []);
  const { search } = useLocation();

  // Sveglia il backend (Render) all'avvio e tienilo caldo: evita il cold
  // start di 30-60s alla prima ricerca loghi / import Flashscore
  useEffect(() => {
    return startServerKeepAlive();
  }, []);

  useEffect(() => {
    const onKey = event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearching(value => !value);
      }
    };
    const onIntent = event => {
      const href = event.target.closest?.('a[href^="/"]')?.getAttribute('href');
      if (href) preload(href.split(/[?#]/)[0]);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerover', onIntent, { passive: true });
    document.addEventListener('focusin', onIntent);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerover', onIntent);
      document.removeEventListener('focusin', onIntent);
    };
  }, []);

  return (
    <div className="App">
      <NavBar onSearch={() => setSearching(true)} />
      <div className="content-container">
        <Suspense fallback={<Loading />}>
          {/* La query (?project=) rimonta l'editor anche se è già aperto. */}
          <Routes key={search}>
            {routes.map(([path, Page]) => <Route key={path} path={path} element={<Page />} />)}
            <Route path="*" element={<Dashboard />} />
          </Routes>
        </Suspense>
      </div>
      <Toaster />
      {searching && <CommandPalette onClose={closeSearch} />}
    </div>
  );
}

export default App;
