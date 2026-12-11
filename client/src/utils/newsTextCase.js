// Adatta il testo di una news al formato scelto: tutto maiuscolo (copertine,
// interviste) o maiuscole normali (Sky Sport), con o senza le evidenziazioni
// tra *asterischi*. Lavora su `richText` per non perdere i colori applicati a
// mano, poi ricava `text` e `html` dalle stesse righe.

const escapeHtml = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const LETTER = /\p{L}/u;
const LOWER = /\p{Ll}/u;
// Parole che restano minuscole anche dentro un'evidenziazione (nomi propri).
const SMALL_WORDS = new Set(['a', 'al', 'alla', 'con', 'da', 'dal', 'dalla', 'de', 'dei', 'del', 'della', 'di', 'e', 'ed', 'i', 'il', 'in', 'la', 'le', 'lo', 'per', 'su', 'mila', 'milioni', 'anni', 'gol']);

// Nomi ricorrenti nei post: tornano sempre scritti così, anche fuori dalle
// evidenziazioni (le sigle restano in maiuscolo).
const NAMES = Object.fromEntries([
  'Grecia', 'Italia', 'Europa', 'Olympiakos', 'Panathinaikos', 'PAOK', 'AEK', 'Aris', 'OFI', 'AEL', 'Larissa',
  'Atromitos', 'Asteras', 'Tripolis', 'Levadiakos', 'Volos', 'Panetolikos', 'Lamia', 'Kifisia', 'Panserraikos',
  'Atene', 'Salonicco', 'Pireo', 'Creta', 'Champions', 'Conference', 'League', 'Nations',
  'Premier', 'Liga', 'Bundesliga', 'Ligue', 'UEFA', 'FIFA',
].map(name => [name.toLocaleLowerCase('it'), name]));

const linesFromText = text => String(text || '').replace(/\r\n?/g, '\n').split('\n').map(line => [{ text: line, color: null }]);

/** Il testo non contiene lettere minuscole: è scritto in maiuscolo. */
export const isAllCaps = text => LETTER.test(text || '') && !LOWER.test(text || '');

// Maiuscole normali per un testo scritto tutto in maiuscolo: maiuscola a
// inizio frase e, dentro le evidenziazioni, a inizio di ogni nome
// (dopo l'apostrofo se c'è: «dell'Olympiakos»).
function sentenceCase(lines) {
  let sentenceStart = true;
  let highlighted = false;
  let prev = ' ';
  let prev2 = ' ';
  return lines.map(segments => {
    // A capo vale come uno spazio; la frase continua sulla riga dopo.
    prev = ' ';
    prev2 = ' ';
    return segments.map(segment => {
      const source = (segment.text || '').toLocaleLowerCase('it');
      let out = '';
      for (let i = 0; i < source.length; i += 1) {
        const char = source[i];
        let next = char;
        if (char === '*') {
          highlighted = !highlighted;
        } else if (LETTER.test(char)) {
          if (!LETTER.test(prev)) {
            const word = source.slice(i).match(/^\p{L}+/u)[0];
            if (NAMES[word]) {
              out += NAMES[word];
              i += word.length - 1;
              prev2 = word.length > 1 ? word[word.length - 2] : prev;
              prev = word[word.length - 1];
              sentenceStart = false;
              continue;
            }
            const afterApostrophe = /['’]/.test(prev) && LETTER.test(prev2);
            const elided = /^\p{L}+['’]\p{L}/u.test(source.slice(i)); // «dell'», «l'»
            const name = highlighted && !SMALL_WORDS.has(word) && (afterApostrophe || !elided);
            if (sentenceStart || name) next = char.toLocaleUpperCase('it');
          }
          sentenceStart = false;
        } else if (/[.!?]/.test(char)) {
          sentenceStart = true;
        }
        out += next;
        prev2 = prev;
        prev = char;
      }
      return { ...segment, text: out };
    });
  });
}

/**
 * @param {{text: string, html: string, richText: Array}} content
 * @param {{textCase?: 'upper'|'sentence', highlights?: boolean}} rules
 * @returns il nuovo contenuto, oppure null se non cambia nulla.
 */
export function restyleNewsText({ text, richText }, { textCase, highlights = true } = {}) {
  if (!String(text || '').trim()) return null;
  let lines = Array.isArray(richText) && richText.length ? richText : linesFromText(text);
  const plain = lines.map(segments => segments.map(s => s.text || '').join('')).join('\n');

  if (textCase === 'upper') {
    lines = lines.map(segments => segments.map(s => ({ ...s, text: (s.text || '').toLocaleUpperCase('it') })));
  } else if (textCase === 'sentence' && isAllCaps(plain)) {
    lines = sentenceCase(lines);
  }
  if (!highlights) {
    lines = lines.map(segments => segments.map(s => ({ ...s, text: (s.text || '').replace(/\*/g, '') })));
  }

  const content = linesToContent(lines);
  return content.text === plain ? null : content;
}

/** Ricava `text` e `html` dell'editor dalle righe del canvas. */
export function linesToContent(lines) {
  return {
    text: lines.map(segments => segments.map(s => s.text || '').join('')).join('\n'),
    richText: lines,
    html: lines.map(segments => segments.map(s => (s.color
      ? `<span style="color: ${s.color}">${escapeHtml(s.text || '')}</span>`
      : escapeHtml(s.text || ''))).join('')).join('<br>'),
  };
}
