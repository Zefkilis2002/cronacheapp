import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Dashboard from './Dashboard';

const show = () => render(<MemoryRouter><Dashboard /></MemoryRouter>);

beforeEach(() => window.localStorage.clear());

test('a star marks a tool as favourite, is remembered and lists it under Preferiti', () => {
  show();
  const star = screen.getByRole('button', { name: 'Preferito: Squad' });
  expect(star).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(star);
  expect(star).toHaveAttribute('aria-pressed', 'true');
  expect(JSON.parse(window.localStorage.getItem('cronacheapp.favorites'))).toContain('squad');
  const favorites = screen.getByRole('navigation', { name: 'Preferiti' });
  expect(within(favorites).getByRole('link', { name: /Squad/ })).toBeInTheDocument();

  fireEvent.click(star);
  expect(star).toHaveAttribute('aria-pressed', 'false');
  expect(screen.queryByRole('navigation', { name: 'Preferiti' })).toBeNull();
});

test('the star is a drawn icon, not a text character', () => {
  show();
  const star = screen.getByRole('button', { name: 'Preferito: News' });
  expect(star.querySelector('svg')).not.toBeNull();
  expect(star).toHaveTextContent('');
});

test('the dashboard search filters the tools', () => {
  show();
  fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca nella dashboard' }), { target: { value: 'classifica' } });
  expect(screen.getByRole('button', { name: 'Preferito: Classifica' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Preferito: Squad' })).toBeNull();
});
