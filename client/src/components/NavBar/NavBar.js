import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import ProjectBar from '../ui/ProjectBar';
import Icon from '../ui/Icon';
import './NavBar.css';

const MAIN = [
  { to: '/', label: 'Home' },
  { to: '/fulltime', label: 'FullTime' },
  { to: '/news', label: 'News' },
  { to: '/classifica', label: 'Classifica' },
  { to: '/bio-creator', label: 'Bio Creator' },
];

const GRAPHICS = [
  { to: '/lineup', label: 'LineUp' },
  { to: '/lineup-v2', label: 'Lineup v2' },
  { to: '/starting-xi', label: 'Starting XI' },
  { to: '/squad', label: 'Squad' },
  { to: '/keyplayers', label: 'Key Players' },
  { to: '/player-stats', label: 'Player Stats' },
  { to: '/campionati', label: 'Campionati' },
];

const NavBar = ({ onSearch }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [sticky, setSticky] = useState(false);
  // Sottomenu "Grafiche" su desktop: hover (CSS) oppure clic/tastiera (stato).
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const { pathname } = useLocation();
  const inGraphics = GRAPHICS.some(item => item.to === pathname);

  const closeAll = () => {
    setIsOpen(false);
    setGraphicsOpen(false);
  };

  // Cambio pagina (anche da Ctrl+K o dai link della dashboard): menu chiusi.
  useEffect(() => { closeAll(); }, [pathname]);

  useEffect(() => {
    const handleScroll = () => setSticky(window.scrollY > 8);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!isOpen && !graphicsOpen) return undefined;
    const onKey = event => { if (event.key === 'Escape') closeAll(); };
    const outside = event => {
      if (graphicsOpen && !dropdownRef.current?.contains(event.target)) setGraphicsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', outside);
    };
  }, [isOpen, graphicsOpen]);

  const link = item => (
    <li key={item.to}><NavLink to={item.to} end onClick={closeAll}>{item.label}</NavLink></li>
  );

  return (
    <nav className={`navbar ${sticky ? 'sticky' : ''}`} aria-label="Principale">
      <Link to="/" className="navbar-logo" aria-label="CronacheApp, vai alla dashboard">
        <span className="navbar-mark" aria-hidden="true">CE</span>
        <span className="navbar-word">Cronache<b>App</b></span>
      </Link>

      <ul className="nav-links">
        {MAIN.map(link)}
        <li className={`dropdown ${graphicsOpen ? 'open' : ''}`} ref={dropdownRef}>
          <button
            type="button"
            className={`dropdown-trigger ${inGraphics ? 'active' : ''}`}
            aria-haspopup="true"
            aria-expanded={graphicsOpen}
            onClick={() => setGraphicsOpen(o => !o)}
          >
            Grafiche <Icon name="chevron" />
          </button>
          <ul className="dropdown-menu">{GRAPHICS.map(link)}</ul>
        </li>
      </ul>

      <div className="navbar-actions">
        <ProjectBar />
        <button type="button" className="navbar-search" onClick={onSearch} aria-label="Cerca strumenti e progetti" title="Cerca (Ctrl+K)">
          <Icon name="search" /><span className="navbar-search-text">Cerca</span><kbd>Ctrl K</kbd>
        </button>
        <button
          type="button"
          className={`hamburger ${isOpen ? 'open' : ''}`}
          aria-label={isOpen ? 'Chiudi menu' : 'Apri menu'}
          aria-expanded={isOpen}
          aria-controls="ce-mobile-menu"
          onClick={() => setIsOpen(o => !o)}
        >
          <Icon name={isOpen ? 'close' : 'menu'} />
        </button>
      </div>

      {isOpen && (
        <div className="mobile-menu" id="ce-mobile-menu">
          <p className="mobile-menu-title">Strumenti</p>
          <ul>{MAIN.map(link)}</ul>
          <p className="mobile-menu-title">Grafiche</p>
          <ul>{GRAPHICS.map(link)}</ul>
        </div>
      )}
    </nav>
  );
};

export default NavBar;
