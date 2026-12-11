import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

jest.mock('./FullTimeEditor/FullTimeEditor', () => () => <h1>Full Time test editor</h1>);
jest.mock('./utils/serverWarmup', () => ({ startServerKeepAlive: () => () => {} }));

const open = path => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
// Le pagine sono caricate su richiesta: la prima compilazione in Jest è lenta.
const lazy = { timeout: 10000 };

test('the home route opens the dashboard with every tool', async () => {
  open('/');
  expect(await screen.findByRole('heading', { name: 'Cosa pubblichiamo oggi?' }, lazy)).toBeInTheDocument();
  ['FullTime', 'News', 'Classifica', 'Starting XI', 'Squad', 'Campionati', 'Bio Creator'].forEach(name => {
    expect(screen.getByRole('button', { name: `Preferito: ${name}` })).toBeInTheDocument();
  });
});

test('the Full Time editor keeps its route', async () => {
  open('/fulltime');
  expect(await screen.findByRole('heading', { name: 'Full Time test editor' }, lazy)).toBeInTheDocument();
});

test('Ctrl+K searches tools and opens the chosen one', async () => {
  open('/');
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  fireEvent.change(screen.getByRole('textbox', { name: 'Cerca strumenti e progetti' }), { target: { value: 'tabellino' } });
  fireEvent.keyDown(screen.getByRole('dialog', { name: 'Ricerca' }), { key: 'Enter' });
  expect(await screen.findByRole('heading', { name: 'Full Time test editor' }, lazy)).toBeInTheDocument();
});
