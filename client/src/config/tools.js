// Registro unico degli strumenti: navigazione, dashboard e ricerca leggono qui.
export const CATEGORIES = ['Risultati e partite', 'News e mercato', 'Classifiche', 'Formazioni', 'Statistiche', 'Rose e convocazioni', 'Approfondimenti'];

export const TOOLS = [
  { id: 'fulltime', path: '/fulltime', title: 'FullTime', category: 'Risultati e partite', icon: 'fa-futbol', description: 'Tabellini con risultato, marcatori e rigori.', keywords: 'tabellino risultato flashscore partita' },
  { id: 'news', path: '/news', title: 'News', category: 'News e mercato', icon: 'fa-newspaper', description: 'Copertine, mercato, interviste e curiosità.', keywords: 'notizia trasferimento intervista breaking' },
  { id: 'classifica', path: '/classifica', title: 'Classifica', category: 'Classifiche', icon: 'fa-list-ol', description: 'Classifiche di campionato, playoff e coppe.', keywords: 'standings superleague' },
  { id: 'lineup', path: '/lineup', title: 'LineUp', category: 'Formazioni', icon: 'fa-users', description: 'Formazione sul campo con foto dei giocatori.', keywords: 'formazione modulo' },
  { id: 'lineup-v2', path: '/lineup-v2', title: 'Lineup v2', category: 'Formazioni', icon: 'fa-people-group', description: 'Nuovo template di formazione con ritaglio foto.', keywords: 'formazione modulo' },
  { id: 'starting-xi', path: '/starting-xi', title: 'Starting XI', category: 'Formazioni', icon: 'fa-shirt', description: 'Undici ufficiali importati dalla partita.', keywords: 'titolari maglie formazione' },
  { id: 'player-stats', path: '/player-stats', title: 'Player Stats', category: 'Statistiche', icon: 'fa-chart-column', description: 'Numeri chiave di un calciatore.', keywords: 'statistiche gol assist' },
  { id: 'keyplayers', path: '/keyplayers', title: 'Key Players', category: 'Statistiche', icon: 'fa-star', description: 'Protagonisti da tenere d’occhio.', keywords: 'giocatori chiave' },
  { id: 'squad', path: '/squad', title: 'Squad', category: 'Rose e convocazioni', icon: 'fa-clipboard-list', description: 'Rose e convocati per reparto, import JSON.', keywords: 'convocati rosa json' },
  { id: 'campionati', path: '/campionati', title: 'Campionati', category: 'Approfondimenti', icon: 'fa-trophy', description: 'Storico dei piazzamenti stagione per stagione.', keywords: 'albo stagioni storico' },
  { id: 'bio-creator', path: '/bio-creator', title: 'Bio Creator', category: 'Approfondimenti', icon: 'fa-pen-nib', description: 'OCR e generazione del testo per la bio.', keywords: 'testo ocr caption' },
];

export const findTool = id => TOOLS.find(tool => tool.id === id);

const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function matchesQuery(query, ...fields) {
  const haystack = normalize(fields.filter(Boolean).join(' '));
  return normalize(query).split(/\s+/).filter(Boolean).every(word => haystack.includes(word));
}
