import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

/*
 * Barra comandi fissa in basso, comune agli editor con canvas.
 *
 * groups: [{ id, label, layout: 'dpad' | 'pair' | 'row', items: [Item] }]
 * Item:   { id, title, onClick, icon?, text?, area?, shortcut?: { keys, label, shift? }, enabled?: () => bool }
 *
 * - Tutti i comandi restano visibili: nessun menu aggiuntivo.
 * - Telefono: pulsanti da 44 px; con layout 'dpad' le frecce sono a croce.
 * - Tenendo premuto un pulsante l'azione si ripete (stesso effetto di più tocchi).
 * - Mentre si scrive in un campo, su touch la barra si abbassa per non coprire
 *   campo e tastiera; torna appena il campo perde il focus.
 * - PC: tooltip con descrizione e scorciatoia; le scorciatoie non agiscono
 *   mentre si scrive in un campo.
 */

const TYPING = 'input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="color"]):not([type="file"]):not([type="button"]), textarea, select, [contenteditable=""], [contenteditable="true"]';
export const isTypingTarget = element => Boolean(element?.closest?.(TYPING));

export function matchesShortcut(event, shortcut) {
  if (!shortcut || event.ctrlKey || event.metaKey || event.altKey) return false;
  if (Boolean(shortcut.shift) !== event.shiftKey && !shortcut.anyShift) return false;
  return shortcut.keys.includes(event.key);
}

const REPEAT_DELAY = 420;
const REPEAT_EVERY = 70;

function ToolButton({ item }) {
  const timers = useRef({});
  const repeated = useRef(false);
  const action = useRef(item.onClick);
  action.current = item.onClick;

  const stop = () => {
    clearTimeout(timers.current.delay);
    clearInterval(timers.current.every);
  };
  useEffect(() => stop, []);

  const start = event => {
    if (event.button !== undefined && event.button !== 0) return;
    repeated.current = false;
    stop();
    timers.current.delay = setTimeout(() => {
      repeated.current = true;
      action.current();
      timers.current.every = setInterval(() => action.current(), REPEAT_EVERY);
    }, REPEAT_DELAY);
  };

  const tip = item.shortcut ? `${item.title} · ${item.shortcut.label}` : item.title;
  return (
    <button
      type="button"
      className="ce-tb-btn"
      data-area={item.area}
      data-wide={item.wide ? '' : undefined}
      data-tip={tip}
      aria-label={item.title}
      aria-keyshortcuts={item.shortcut?.aria}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={event => event.preventDefault()}
      onClick={() => {
        // Dopo una pressione lunga il clic finale non aggiunge un passo in più.
        if (repeated.current) { repeated.current = false; return; }
        item.onClick();
      }}
    >
      {item.icon && <Icon name={item.icon} />}
      {item.text && <span>{item.text}</span>}
    </button>
  );
}

const EditorToolbar = ({ groups, label = 'Comandi della grafica', children }) => {
  const ref = useRef(null);
  const [typing, setTyping] = useState(false);
  const latest = useRef(groups);
  latest.current = groups;

  // Altezza reale della barra → spazio in fondo alla pagina, nessun contenuto coperto.
  useEffect(() => {
    const element = ref.current;
    const root = document.documentElement;
    if (!element) return undefined;
    const update = () => root.style.setProperty('--ce-toolbar-h', `${Math.ceil(element.getBoundingClientRect().height)}px`);
    update();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      root.style.removeProperty('--ce-toolbar-h');
    };
  }, []);

  // Su touch, con la tastiera aperta la barra lascia spazio al campo in uso.
  useEffect(() => {
    const coarse = window.matchMedia?.('(pointer: coarse)');
    const check = () => {
      const active = document.activeElement;
      setTyping(Boolean(coarse?.matches) && isTypingTarget(active) && !ref.current?.contains(active));
    };
    const later = () => setTimeout(check, 0);
    document.addEventListener('focusin', check);
    document.addEventListener('focusout', later);
    return () => {
      document.removeEventListener('focusin', check);
      document.removeEventListener('focusout', later);
    };
  }, []);

  // Scorciatoie da tastiera (PC).
  useEffect(() => {
    const onKey = event => {
      if (event.defaultPrevented || isTypingTarget(event.target)) return;
      for (const group of latest.current) {
        for (const item of group.items) {
          if (!matchesShortcut(event, item.shortcut)) continue;
          if (item.enabled && !item.enabled()) continue;
          event.preventDefault();
          item.onClick();
          return;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div ref={ref} className="ce-toolbar" role="toolbar" aria-label={label} data-hidden={typing ? 'true' : undefined} inert={typing ? true : undefined}>
      {groups.map(group => (
        <div key={group.id} className={`ce-tb-group ce-tb-group--${group.layout || 'row'}`} role="group" aria-label={group.label}>
          <span className="ce-tb-label" aria-hidden="true">{group.label}</span>
          <div className="ce-tb-btns">
            {group.items.map(item => <ToolButton key={item.id} item={item} />)}
          </div>
        </div>
      ))}
      {children}
    </div>
  );
};

// Gruppo standard "sposta e ridimensiona": ordine storico ↑ ↓ ← → + −.
export function moveGroup({ id, label, name, move, resize, shortcuts = {} }) {
  const item = (key, icon, title, onClick) => ({ id: `${id}-${key}`, area: key, icon, title: `${name}: ${title}`, onClick, shortcut: shortcuts[key] });
  return {
    id, label, layout: 'dpad', items: [
      item('up', 'up', 'sposta su', () => move('up')),
      item('down', 'down', 'sposta giù', () => move('down')),
      item('left', 'left', 'sposta a sinistra', () => move('left')),
      item('right', 'right', 'sposta a destra', () => move('right')),
      item('plus', 'plus', 'ingrandisci', () => resize('increase')),
      item('minus', 'minus', 'riduci', () => resize('decrease')),
    ],
  };
}

export const KEYS = {
  up: { keys: ['ArrowUp'], label: '↑', aria: 'ArrowUp' },
  down: { keys: ['ArrowDown'], label: '↓', aria: 'ArrowDown' },
  left: { keys: ['ArrowLeft'], label: '←', aria: 'ArrowLeft' },
  right: { keys: ['ArrowRight'], label: '→', aria: 'ArrowRight' },
  plus: { keys: ['+', '='], label: '+', aria: '+', anyShift: true },
  minus: { keys: ['-', '_'], label: '−', aria: '-', anyShift: true },
  shiftUp: { keys: ['ArrowUp'], shift: true, label: 'Shift+↑', aria: 'Shift+ArrowUp' },
  shiftDown: { keys: ['ArrowDown'], shift: true, label: 'Shift+↓', aria: 'Shift+ArrowDown' },
  shiftPlus: { keys: ['+', '=', '*'], shift: true, label: 'Shift++', aria: 'Shift++' },
};

export default EditorToolbar;
