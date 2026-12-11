import { restyleNewsText, isAllCaps } from './newsTextCase';

const text = value => ({ text: value, richText: [] });

test('Sky Sport: un testo tutto maiuscolo torna a maiuscole normali, con i nomi evidenziati', () => {
  const result = restyleNewsText(text("DOPPIO COLPO PER IL *LEVADIAKOS*:\nARRIVANO L'EX *ARSENAL ELNENY* E\nL'EX *ROMA GYOMBER*. FATTO."), { textCase: 'sentence' });
  expect(result.text).toBe("Doppio colpo per il *Levadiakos*:\narrivano l'ex *Arsenal Elneny* e\nl'ex *Roma Gyomber*. Fatto.");
});

test('Sky Sport: apostrofi e parole piccole dentro le evidenziazioni', () => {
  const result = restyleNewsText(text("ALL-IN *DELL'OLYMPIAKOS* PER *16 MILIONI*"), { textCase: 'sentence' });
  expect(result.text).toBe("All-in *dell'Olympiakos* per *16 milioni*");
});

test('un testo già scritto con maiuscole normali non viene toccato', () => {
  expect(restyleNewsText(text('Ufficiale: *Alguacil* al PAOK'), { textCase: 'sentence' })).toBeNull();
});

test('intervista: tutto maiuscolo e niente evidenziazioni, colori mantenuti', () => {
  const result = restyleNewsText({ text: 'non è *da* hollywood', richText: [[{ text: 'non è *da* ', color: null }, { text: 'hollywood', color: '#a7ff03' }]] }, { textCase: 'upper', highlights: false });
  expect(result.text).toBe('NON È DA HOLLYWOOD');
  expect(result.html).toBe('NON È DA <span style="color: #a7ff03">HOLLYWOOD</span>');
});

test('riconosce un testo tutto maiuscolo', () => {
  expect(isAllCaps('LA GRECIA 2-0')).toBe(true);
  expect(isAllCaps('La Grecia')).toBe(false);
  expect(isAllCaps('2-0')).toBe(false);
});

test('Sky Sport: i nomi ricorrenti tornano con la maiuscola anche fuori dalle evidenziazioni', () => {
  const result = restyleNewsText(text('LA GRECIA BATTE LA SERBIA IN NATIONS LEAGUE: GOL DEL PAOK'), { textCase: 'sentence' });
  expect(result.text).toBe('La Grecia batte la serbia in Nations League: gol del PAOK');
});
