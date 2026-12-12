import {
  normalizeTrim, clipLength, sourceTime, outputDuration, frameCount, frameTime,
  frameSchedule, posterTime, estimateRemaining, formatTime, MIN_CLIP,
} from './videoTime';

describe('normalizeTrim', () => {
  test('tiene inizio e fine dentro la durata', () => {
    expect(normalizeTrim({ start: -3, end: 50, duration: 20 })).toEqual({ start: 0, end: 20 });
  });
  test('fine mancante = fine del video', () => {
    expect(normalizeTrim({ start: 2, duration: 10 })).toEqual({ start: 2, end: 10 });
  });
  test('garantisce almeno MIN_CLIP secondi', () => {
    expect(normalizeTrim({ start: 9.9, end: 9.95, duration: 10 })).toEqual({ start: 10 - MIN_CLIP, end: 10 });
    expect(normalizeTrim({ start: 4, end: 4, duration: 10 })).toEqual({ start: 4, end: 4.5 });
  });
  test('inizio dopo la fine viene riportato indietro', () => {
    const trim = normalizeTrim({ start: 8, end: 3, duration: 10 });
    expect(trim.end - trim.start).toBeGreaterThanOrEqual(MIN_CLIP);
    expect(trim.start).toBe(8);
  });
  test('video più corto del minimo e durate non valide', () => {
    expect(normalizeTrim({ start: 0, end: 0.2, duration: 0.3 })).toEqual({ start: 0, end: 0.3 });
    expect(normalizeTrim({ start: 1, end: 2, duration: 0 })).toEqual({ start: 0, end: 0 });
    expect(normalizeTrim({ start: 'x', end: null, duration: '12' })).toEqual({ start: 0, end: 12 });
  });
});

describe('sourceTime', () => {
  const clip = { start: 2, end: 5, duration: 10 };
  test('somma l’inizio del taglio', () => {
    expect(sourceTime(clip, 0)).toBe(2);
    expect(sourceTime(clip, 1.5)).toBe(3.5);
  });
  test('senza loop resta sull’ultimo fotogramma', () => {
    expect(sourceTime(clip, 3)).toBeCloseTo(4.999, 3);
    expect(sourceTime(clip, 40)).toBeCloseTo(4.999, 3);
  });
  test('con loop riparte dall’inizio del taglio', () => {
    expect(sourceTime({ ...clip, loop: true }, 3)).toBe(2);
    expect(sourceTime({ ...clip, loop: true }, 7.5)).toBe(3.5);
  });
  test('tempi negativi = inizio', () => {
    expect(sourceTime(clip, -1)).toBe(2);
  });
});

describe('durata e fotogrammi', () => {
  test('la durata è quella del video più lungo, entro il limite', () => {
    expect(outputDuration([{ start: 0, end: 4, duration: 4 }, { start: 1, end: 11, duration: 20 }])).toBe(10);
    expect(outputDuration([{ start: 0, end: 200, duration: 200 }])).toBe(90);
    expect(outputDuration([])).toBe(0);
    expect(clipLength({ start: 1, end: 3, duration: 5 })).toBe(2);
  });
  test('15 s a 30 fps sono 450 fotogrammi; 60 s sono 1800', () => {
    expect(frameCount(15)).toBe(450);
    expect(frameCount(60)).toBe(1800);
    expect(frameCount(0.01)).toBe(1);
    expect(frameCount(0)).toBe(0);
    expect(frameTime(45)).toBe(1.5);
  });
  test('la scaletta di un video corto in loop ripete il taglio', () => {
    const schedule = frameSchedule({ start: 0, end: 1, duration: 1, loop: true }, 2, 2);
    expect(schedule).toEqual([0, 0.5, 0, 0.5]);
  });
});

describe('copertina e stime', () => {
  test('la copertina resta dentro il taglio', () => {
    expect(posterTime({ start: 2, end: 6, duration: 10, poster: 1 })).toBe(2);
    expect(posterTime({ start: 2, end: 6, duration: 10, poster: 4 })).toBe(4);
    expect(posterTime({ start: 2, end: 6, duration: 10 })).toBe(2);
    expect(posterTime({ start: 2, end: 6, duration: 10, poster: 9 })).toBeCloseTo(5.999, 3);
  });
  test('tempo rimanente', () => {
    expect(estimateRemaining(10000, 100, 400)).toBe(30);
    expect(estimateRemaining(0, 0, 400)).toBeNull();
    expect(estimateRemaining(5000, 400, 400)).toBe(0);
  });
  test('formato dei tempi', () => {
    expect(formatTime(75.46)).toBe('1:15.4');
    expect(formatTime(5, 0)).toBe('0:05');
    expect(formatTime(-2)).toBe('0:00.0');
  });
});
