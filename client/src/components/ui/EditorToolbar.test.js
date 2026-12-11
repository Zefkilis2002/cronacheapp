import { act, fireEvent, render, screen } from '@testing-library/react';
import EditorToolbar, { KEYS, isTypingTarget, matchesShortcut, moveGroup } from './EditorToolbar';

const setup = (overrides = {}) => {
  const move = jest.fn();
  const resize = jest.fn();
  const plus = jest.fn();
  const groups = [
    moveGroup({ id: 'el', label: 'Elemento', name: 'Elemento', move, resize, shortcuts: { up: KEYS.up, plus: KEYS.plus }, ...overrides }),
    { id: 'img', label: 'Img', items: [{ id: 'img-plus', title: 'Immagine: ingrandisci', text: 'Img+', onClick: plus, shortcut: KEYS.shiftPlus }] },
  ];
  const view = render(<><input aria-label="Titolo" /><EditorToolbar groups={groups} /></>);
  return { move, resize, plus, ...view };
};

afterEach(() => jest.useRealTimers());

test('every command stays visible, in the historic order, with name and shortcut', () => {
  setup();
  const toolbar = screen.getByRole('toolbar', { name: 'Comandi della grafica' });
  const names = Array.from(toolbar.querySelectorAll('button')).map(button => button.getAttribute('aria-label'));
  expect(names).toEqual([
    'Elemento: sposta su', 'Elemento: sposta giù', 'Elemento: sposta a sinistra',
    'Elemento: sposta a destra', 'Elemento: ingrandisci', 'Elemento: riduci', 'Immagine: ingrandisci',
  ]);
  const up = screen.getByRole('button', { name: 'Elemento: sposta su' });
  expect(up).toHaveAttribute('aria-keyshortcuts', 'ArrowUp');
  expect(up).toHaveAttribute('data-tip', 'Elemento: sposta su · ↑');
});

test('a tap runs the action exactly once', () => {
  const { move, resize } = setup();
  fireEvent.click(screen.getByRole('button', { name: 'Elemento: sposta a destra' }));
  fireEvent.click(screen.getByRole('button', { name: 'Elemento: riduci' }));
  expect(move).toHaveBeenCalledTimes(1);
  expect(move).toHaveBeenCalledWith('right');
  expect(resize).toHaveBeenCalledWith('decrease');
});

test('holding a button repeats the action and the final click adds no extra step', () => {
  jest.useFakeTimers();
  const { move } = setup();
  const up = screen.getByRole('button', { name: 'Elemento: sposta su' });
  fireEvent.pointerDown(up, { button: 0 });
  act(() => { jest.advanceTimersByTime(420 + 70 * 3); });
  fireEvent.pointerUp(up);
  fireEvent.click(up);
  expect(move).toHaveBeenCalledTimes(4);
  act(() => { jest.advanceTimersByTime(1000); });
  expect(move).toHaveBeenCalledTimes(4);
});

test('keyboard shortcuts work on the page but not while typing in a field', () => {
  const { move, resize, plus } = setup();
  fireEvent.keyDown(window, { key: 'ArrowUp' });
  fireEvent.keyDown(window, { key: '+', shiftKey: true });
  fireEvent.keyDown(window, { key: '+', shiftKey: true });
  expect(move).toHaveBeenCalledWith('up');
  // '+' con Shift: il primo comando che lo accetta è "Elemento: ingrandisci" (anyShift).
  expect(resize).toHaveBeenCalledTimes(2);
  expect(plus).not.toHaveBeenCalled();

  const field = screen.getByRole('textbox', { name: 'Titolo' });
  field.focus();
  fireEvent.keyDown(field, { key: 'ArrowUp' });
  expect(move).toHaveBeenCalledTimes(1);
});

test('shortcuts of a disabled command are skipped and Ctrl combinations are ignored', () => {
  const move = jest.fn();
  const groups = [{
    id: 'el', label: 'Elemento', layout: 'dpad',
    items: [{ id: 'up', title: 'Su', icon: 'up', onClick: move, shortcut: KEYS.up, enabled: () => false }],
  }];
  render(<EditorToolbar groups={groups} />);
  fireEvent.keyDown(window, { key: 'ArrowUp' });
  expect(move).not.toHaveBeenCalled();
  expect(matchesShortcut({ key: 'ArrowUp', ctrlKey: true, shiftKey: false }, KEYS.up)).toBe(false);
  expect(matchesShortcut({ key: 'ArrowUp', shiftKey: true }, KEYS.up)).toBe(false);
  expect(matchesShortcut({ key: 'ArrowUp', shiftKey: true }, KEYS.shiftUp)).toBe(true);
});

test('the toolbar height is published for the page padding and removed on unmount', () => {
  const { unmount } = setup();
  expect(document.documentElement.style.getPropertyValue('--ce-toolbar-h')).toMatch(/^\d+px$/);
  unmount();
  expect(document.documentElement.style.getPropertyValue('--ce-toolbar-h')).toBe('');
});

test('typing targets exclude sliders, colours and checkboxes', () => {
  const box = document.createElement('div');
  box.innerHTML = '<input type="text"><input type="range"><input type="color"><input type="checkbox"><textarea></textarea><select></select>';
  const [text, range, color, check, area, select] = box.children;
  expect([text, range, color, check, area, select].map(isTypingTarget)).toEqual([true, false, false, false, true, true]);
});
