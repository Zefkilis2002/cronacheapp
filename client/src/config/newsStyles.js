// Sfondi, font e tipi di post del News editor.
// I valori (percorsi e nomi dei font) restano quelli di sempre perché sono
// salvati nelle bozze, nei progetti e nei link: cambiano solo nomi e ordine.

const BG = '/sfondoNotizie/';

export const NEWS_BACKGROUND_GROUPS = [
  {
    label: 'Copertine e curiosità · colore della squadra',
    options: [
      { value: `${BG}curiosità-blu.png`, label: 'Blu · Grecia' },
      { value: `${BG}curiosità-azzurra.png`, label: 'Azzurro · greci all’estero' },
      { value: `${BG}curiosità-rossa.png`, label: 'Rosso · Olympiakos' },
      { value: `${BG}curiosità-verde.png`, label: 'Verde · Panathinaikos' },
      { value: `${BG}curiosità-gialla.png`, label: 'Giallo · AEK, Aris' },
      { value: `${BG}curiosità-nera.png`, label: 'Nero · PAOK' },
      { value: `${BG}curiosità-visini.png`, label: 'Bordeaux' },
    ],
  },
  {
    label: 'Interviste e dichiarazioni',
    options: [
      { value: `${BG}interviste.png`, label: 'Intervista · virgolette verdi' },
      { value: `${BG}dichiarazioni.png`, label: 'Dichiarazione · virgolette bianche' },
      { value: `${BG}citation.png`, label: 'Citazione in riquadro' },
    ],
  },
  {
    label: 'Mercato e ultime notizie',
    options: [
      { value: `${BG}notizia.png`, label: 'Sky Sport · notizia e mercato' },
      { value: `${BG}Trasferimento.png`, label: 'Trasferimento · due stemmi ◄ ►' },
      { value: `${BG}breaking.png`, label: 'Breaking news · fascia gialla' },
      { value: `${BG}roumor.png`, label: 'Rumor di mercato · fascia blu' },
    ],
  },
  {
    label: 'Notizia in riquadro',
    options: [
      { value: `${BG}news.png`, label: 'Riquadro NEWS scuro' },
      { value: `${BG}news3.png`, label: 'Riquadro NEWS chiaro' },
      { value: `${BG}news2.png`, label: 'Riquadro con megafono' },
    ],
  },
  {
    label: 'Base',
    options: [
      { value: `${BG}sfumatura.png`, label: 'Sfumatura nera bassa' },
      { value: `${BG}sfumaturaGrande.png`, label: 'Sfumatura nera alta' },
      { value: `${BG}vuoto.png`, label: 'Nessuno · solo logo' },
    ],
  },
];

export const NEWS_BACKGROUNDS = NEWS_BACKGROUND_GROUPS.flatMap(group => group.options);

const FONT_LABELS = {
  'Kuunari-Black-Condensed': 'Kuunari · copertine e curiosità',
  'SkateSans-Regular': 'SkateSans · interviste',
  'Allotrope-Bold': 'Allotrope · Sky Sport e mercato',
  'Kenyan Coffee Regular': 'Kenyan Coffee',
  'Kenyan Coffee Bold': 'Kenyan Coffee Bold',
  'Kenyan Coffee Regular Italic': 'Kenyan Coffee corsivo',
  'Kenyan Coffee Bold Italic': 'Kenyan Coffee Bold corsivo',
  'Benzin-Regular': 'Benzin',
  'Benzin-Medium': 'Benzin Medium',
  'Benzin-Semibold': 'Benzin Semibold',
  'Benzin-Bold': 'Benzin Bold',
  'Benzin-ExtraBold': 'Benzin ExtraBold',
};

const PROFILE_FONTS = ['Kuunari-Black-Condensed', 'SkateSans-Regular', 'Allotrope-Bold'];
const group = (label, values) => ({ label, options: values.map(value => ({ value, label: FONT_LABELS[value] })) });

// Per ogni campo: prima i font dei formati del profilo, poi gli altri.
export const NEWS_FONT_GROUPS = {
  title: [
    group('Font dei post del profilo', PROFILE_FONTS),
    group('Altri font', ['Kenyan Coffee Bold', 'Kenyan Coffee Regular', 'Kenyan Coffee Bold Italic', 'Kenyan Coffee Regular Italic', 'Benzin-ExtraBold', 'Benzin-Bold', 'Benzin-Semibold', 'Benzin-Medium', 'Benzin-Regular']),
  ],
  text: [
    group('Font dei post del profilo', PROFILE_FONTS),
    group('Altri font', ['Kenyan Coffee Regular', 'Kenyan Coffee Bold', 'Kenyan Coffee Regular Italic', 'Kenyan Coffee Bold Italic', 'Benzin-Regular', 'Benzin-Medium', 'Benzin-Semibold']),
  ],
  source: [
    group('Font dei post del profilo', ['SkateSans-Regular', 'Kuunari-Black-Condensed']),
    group('Altri font', ['Kenyan Coffee Regular', 'Kenyan Coffee Bold', 'Benzin-Bold']),
  ],
};

// Altezza (canvas 1440 × 1800) da cui parte il testo negli sfondi con le
// virgolette: subito sotto, come nei post del profilo. Gli altri sfondi
// appoggiano il testo in basso.
export const NEWS_TEXT_TOP = {
  [`${BG}interviste.png`]: 1250,
  [`${BG}dichiarazioni.png`]: 1262,
};

// Regole del testo per sfondo: maiuscole e riquadri tra *asterischi*.
// Nelle interviste le righe alternano già bianco e verde: niente riquadri.
export const textRulesFor = backgroundImage => {
  if (String(backgroundImage).includes('interviste')) return { textCase: 'upper', highlights: false };
  if (String(backgroundImage).includes('notizia.png')) return { textCase: 'sentence', highlights: true };
  if (String(backgroundImage).includes('curiosità-')) return { textCase: 'upper', highlights: true };
  return { highlights: true };
};

// Tipi di post del profilo: un clic imposta sfondo, font e colori.
// Il testo scritto resta, con le maiuscole del formato, e viene riadattato.
const cover = (id, name, background, highlightColor, hint) => ({
  id,
  name,
  hint,
  thumb: `/tipi-post/${id}.jpg`,
  settings: { backgroundImage: `${BG}${background}`, textFont: 'Kuunari-Black-Condensed', textColor: '#FFFFFF', highlightColor },
});

export const NEWS_POST_TYPES = [
  cover('copertina-blu', 'Copertina Grecia', 'curiosità-blu.png', '#001088', 'Blu, evidenziazioni blu scuro'),
  cover('copertina-azzurra', 'Copertina azzurra', 'curiosità-azzurra.png', '#00A0DC', 'Greci all’estero'),
  cover('copertina-rossa', 'Copertina rossa', 'curiosità-rossa.png', '#A8000F', 'Olympiakos'),
  cover('copertina-verde', 'Copertina verde', 'curiosità-verde.png', '#008A00', 'Panathinaikos'),
  cover('copertina-gialla', 'Copertina gialla', 'curiosità-gialla.png', '#F5A623', 'AEK, Aris'),
  cover('copertina-nera', 'Copertina nera', 'curiosità-nera.png', '#3A3A3A', 'PAOK'),
  cover('copertina-bordeaux', 'Copertina bordeaux', 'curiosità-visini.png', '#6B0F1A', 'Squadre in bordeaux'),
  {
    id: 'intervista',
    name: 'Intervista',
    hint: 'Righe bianche e verdi, fonte sotto',
    thumb: '/tipi-post/intervista.jpg',
    settings: { backgroundImage: `${BG}interviste.png`, textFont: 'SkateSans-Regular', textColor: '#FFFFFF', sourceFont: 'SkateSans-Regular', sourceColor: '#FFFFFF' },
  },
  {
    id: 'sky-sport',
    name: 'Sky Sport',
    hint: 'Mercato e ultime notizie',
    thumb: '/tipi-post/sky-sport.jpg',
    settings: { backgroundImage: `${BG}notizia.png`, textFont: 'Allotrope-Bold', textColor: '#FFFFFF', highlightColor: '#E3001B' },
  },
];

/** Il tipo di post che corrisponde a sfondo e font attuali, se c'è. */
export function matchPostType(state) {
  return NEWS_POST_TYPES.find(type => Object.entries(type.settings)
    .filter(([key]) => key === 'backgroundImage' || key === 'textFont')
    .every(([key, value]) => state[key] === value)) || null;
}
