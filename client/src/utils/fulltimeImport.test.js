import { buildFullTimeData, hasResult } from './fulltimeImport';
import { requestJson } from './apiClient';

jest.mock('./apiClient', () => ({ requestJson: jest.fn() }));
jest.mock('./logoSearch', () => ({ resolveTeamLogo: jest.fn(async () => null) }));

const competition = { tabellino: 'superleague' };
const match = { matchId: 'abc', homeTeam: 'Squadra Uno', awayTeam: 'Squadra Due', homeScore: '0', awayScore: '2' };

test('riconosce solo le partite con un risultato reale', () => {
  expect(hasResult(match)).toBe(true);
  expect(hasResult({ homeScore: '', awayScore: '' })).toBe(false);
  expect(hasResult({ homeScore: '-', awayScore: '-' })).toBe(false);
  expect(hasResult({})).toBe(false);
});

test('una partita senza risultato non diventa un tabellino 0-0', async () => {
  await expect(buildFullTimeData({ ...match, homeScore: '', awayScore: '' }, competition))
    .rejects.toThrow('non riporta ancora il risultato');
});

test('i dati mancanti restano vuoti e vengono elencati', async () => {
  requestJson.mockRejectedValue(new Error('offline'));

  const { data, missing } = await buildFullTimeData(match, competition);

  expect([data.score1, data.score2]).toEqual([0, 2]);
  expect(data.scorersTeam1).toEqual(Array(7).fill(''));
  expect(missing).toContain('marcatori');
});
