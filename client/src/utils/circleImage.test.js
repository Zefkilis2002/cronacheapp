import { circleCrop, clampCircle, isCircle, newCircleItem, panCircle, DEFAULT_CIRCLE } from './circleImage';

describe('circleCrop', () => {
  it('con zoom 1 usa il lato corto della foto', () => {
    expect(circleCrop(1000, 2000, { x: 0.5, y: 0.5, zoom: 1 })).toEqual({ x: 0, y: 500, size: 1000 });
  });

  it('con lo zoom il quadrato si riduce intorno al centro scelto', () => {
    expect(circleCrop(1000, 1000, { x: 0.5, y: 0.5, zoom: 4 })).toEqual({ x: 375, y: 375, size: 250 });
  });

  it('il quadrato non esce mai dalla foto', () => {
    const crop = circleCrop(1600, 900, { x: 0.99, y: 0.01, zoom: 2 });
    expect(crop.x + crop.size).toBeLessThanOrEqual(1600);
    expect(crop.y).toBe(0);
  });

  it('limita lo zoom tra 1 e 8', () => {
    expect(circleCrop(800, 800, { x: 0.5, y: 0.5, zoom: 0.2 }).size).toBe(800);
    expect(circleCrop(800, 800, { x: 0.5, y: 0.5, zoom: 50 }).size).toBe(100);
  });
});

describe('clampCircle e panCircle', () => {
  it('riporta il centro dentro i limiti', () => {
    const circle = clampCircle(1000, 2000, { ...DEFAULT_CIRCLE, x: 0.1, y: 0.99 });
    expect(circle.x).toBe(0.5);
    expect(circle.y).toBe(0.75);
  });

  it('trascinare a destra mostra la parte sinistra della foto', () => {
    const start = { ...DEFAULT_CIRCLE, x: 0.5, y: 0.5, zoom: 2 };
    const moved = panCircle(1000, 1000, start, 100, 0, 250);
    // 100 px su un cerchio di 250 px = 200 px della foto (quadrato da 500 px).
    expect(moved.x).toBeCloseTo(0.3);
    expect(moved.y).toBe(0.5);
  });
});

describe('newCircleItem', () => {
  it('crea un elemento per l’elenco dei loghi con bordo bianco', () => {
    const item = newCircleItem('blob:foto', { zoom: 2 }, 'circle-1');
    expect(isCircle(item)).toBe(true);
    expect(item).toMatchObject({ id: 'circle-1', src: 'blob:foto', scale: { scaleX: 1, scaleY: 1 } });
    expect(item.circle).toMatchObject({ zoom: 2, color: '#ffffff', border: DEFAULT_CIRCLE.border });
    expect(isCircle({ src: 'logo.png' })).toBe(false);
  });
});
