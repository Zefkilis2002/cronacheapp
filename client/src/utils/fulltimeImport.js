import { findTeamLogo } from './LogoConstants';
import { resolveTeamLogo } from './logoSearch';
import { requestJson } from './apiClient';

const SCORER_ROWS = 7;
const rows = list => [...(list || []), ...Array(SCORER_ROWS).fill('')].slice(0, SCORER_ROWS);
const isRemote = value => /^(https?:|data:)/.test(value || '');

// La fonte restituisce anche partite in calendario, con il punteggio vuoto.
const isScore = value => /^\d+$/.test(String(value ?? '').trim());
export const hasResult = match => isScore(match.homeScore) && isScore(match.awayScore);

/**
 * Dati dell'editor FullTime per una partita reale. Nulla viene inventato: ciò
 * che la fonte non fornisce resta vuoto ed è elencato in `missing`.
 */
export async function buildFullTimeData(match, competition) {
  if (!hasResult(match)) throw new Error('la fonte non riporta ancora il risultato');
  const missing = [];
  const [home, away] = await Promise.all([
    findTeamLogo(match.homeTeam) || resolveTeamLogo(match.homeTeam, { sourceLogo: match.homeLogo }),
    findTeamLogo(match.awayTeam) || resolveTeamLogo(match.awayTeam, { sourceLogo: match.awayLogo }),
  ]);
  if (!home) missing.push(`logo ${match.homeTeam}`);
  if (!away) missing.push(`logo ${match.awayTeam}`);

  let details = {};
  try {
    const query = new URLSearchParams(match.matchId ? { matchId: match.matchId } : { matchUrl: match.matchUrl });
    details = await requestJson(`/api/get-match-details?${query}`, { ttl: 300000 });
  } catch {
    missing.push('marcatori');
  }

  const logo = (value, side) => ({
    [`selectedLogo${side}`]: value && !isRemote(value) ? value : '',
    [`uploadedLogo${side}`]: isRemote(value) ? value : null,
  });

  return {
    data: {
      selectedTabellino: competition.tabellino,
      score1: Number(match.homeScore),
      score2: Number(match.awayScore),
      isPenaltyMatch: Boolean(match.isPenaltyMatch),
      penaltiesScore1: Number(match.penaltiesScore1) || 0,
      penaltiesScore2: Number(match.penaltiesScore2) || 0,
      scorersTeam1: rows(details.homeGoals),
      scorersTeam2: rows(details.awayGoals),
      ...logo(home, 1),
      ...logo(away, 2),
    },
    missing,
  };
}
