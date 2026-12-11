import { fitNewsText, NEWS_TEXT_MARGIN } from './fitNewsText';

// Ogni carattere largo 0,5 × dimensione: misura prevedibile.
const measure = (text, size) => text.length * size * 0.5;

test('il testo riempie la larghezza lasciando il margine ai lati', () => {
  const fit = fitNewsText({ text: 'LA GRECIA SI *QUALIFICA*\nA EURO 21', font: 'Kuunari-Black-Condensed', measure });
  const widest = measure('LA GRECIA SI QUALIFICA', fit.fontSize) + fit.fontSize * 0.2;
  expect(widest).toBeLessThanOrEqual(1440 - 2 * NEWS_TEXT_MARGIN);
  expect(widest).toBeGreaterThan(1440 - 2 * NEWS_TEXT_MARGIN - 40);
  expect(fit.fillsWidth).toBe(true);
});

test('il testo resta in basso con l’ultima riga dentro il canvas', () => {
  const fit = fitNewsText({ text: 'UNO\nDUE', font: 'Kuunari-Black-Condensed', measure });
  const bottom = fit.position.y + 2 * Math.round(fit.fontSize * 0.84);
  expect(bottom).toBeLessThanOrEqual(1800 - NEWS_TEXT_MARGIN);
});

test('troppe righe: il testo si riduce per stare in altezza e lo segnala', () => {
  const fit = fitNewsText({ text: Array(12).fill('AB').join('\n'), font: 'Allotrope-Bold', measure });
  expect(fit.fillsWidth).toBe(false);
  expect(fit.position.y).toBeGreaterThanOrEqual(NEWS_TEXT_MARGIN);
});

test('senza testo non propone nulla', () => {
  expect(fitNewsText({ text: '  ', font: 'Allotrope-Bold', measure })).toBeNull();
});
