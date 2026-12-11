import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NavBar from './NavBar';

const open = (path = '/', onSearch = jest.fn()) => {
  render(<MemoryRouter initialEntries={[path]}><NavBar onSearch={onSearch} /></MemoryRouter>);
  return onSearch;
};

test('the mobile menu opens from the menu button and lists every page', () => {
  open();
  const toggle = screen.getByRole('button', { name: 'Apri menu' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(toggle);
  expect(screen.getByRole('button', { name: 'Chiudi menu' })).toHaveAttribute('aria-expanded', 'true');
  const menu = document.getElementById('ce-mobile-menu');
  ['Home', 'FullTime', 'News', 'Classifica', 'Bio Creator', 'LineUp', 'Lineup v2', 'Starting XI', 'Squad', 'Key Players', 'Player Stats', 'Campionati']
    .forEach(name => expect(within(menu).getByRole('link', { name })).toBeInTheDocument());
});

test('Escape closes the mobile menu', () => {
  open();
  fireEvent.click(screen.getByRole('button', { name: 'Apri menu' }));
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(document.getElementById('ce-mobile-menu')).toBeNull();
  expect(screen.getByRole('button', { name: 'Apri menu' })).toHaveAttribute('aria-expanded', 'false');
});

test('choosing a page closes the mobile menu', () => {
  open();
  fireEvent.click(screen.getByRole('button', { name: 'Apri menu' }));
  fireEvent.click(within(document.getElementById('ce-mobile-menu')).getByRole('link', { name: 'News' }));
  expect(document.getElementById('ce-mobile-menu')).toBeNull();
});

test('the Grafiche menu opens on click, closes with Escape and shows the active section', () => {
  open('/squad');
  const trigger = screen.getByRole('button', { name: 'Grafiche' });
  expect(trigger).toHaveClass('active');
  fireEvent.click(trigger);
  expect(trigger).toHaveAttribute('aria-expanded', 'true');
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
});

test('the search button opens the command palette', () => {
  const onSearch = open();
  fireEvent.click(screen.getByRole('button', { name: 'Cerca strumenti e progetti' }));
  expect(onSearch).toHaveBeenCalledTimes(1);
});
