import { clamp, cutout, expandMask, fillHoles, refine, sigmoid } from './mask';
import { backgroundMask } from './subjectSeparation';
import { pixels } from './models';
import { hdSize, tilePlan } from './hd';
import { inpaint } from './inpaint';
import { sport } from './sport';
import { filteredPhoto, recipe, resetPhoto, splitPhoto } from './acrSport';
import { packSnapshot, unpackSnapshot, toPortable, validateData } from '../utils/snapshot';
import { photoUrls } from '../hooks/useProject';

test('sigmoid, soglie e campionamento conservano le semitrasparenze', () => {
  expect(sigmoid(0)).toEqual(0.5);
  expect(clamp(-1)).toBe(0);
  expect(clamp(10)).toBe(1);
  const mask = expandMask([-10, 10, -10, 10], 2, 5, 3);
  expect(Array.from(mask.slice(0, 5))).toEqual([0, 0, 128, 255, 255]);
  expect(mask).toHaveLength(15);
  expect(expandMask([10, 10, -10, -10], 2, 1, 1, 2, 1)[0]).toBe(255);
});

test('chiude i fori piccoli ma preserva lo sfondo e le aperture grandi', () => {
  const mask = new Uint8ClampedArray(49).fill(255);
  for (const p of [0, 8, 24, 25, 26]) mask[p] = 0;
  fillHoles(mask, 7, 7, 2);
  expect(mask[0]).toBe(0);
  expect(mask[8]).toBe(255);
  expect(mask[25]).toBe(0);
});

test('i pixel trasparenti restano trasparenti e il bordo perde la dominante blu', () => {
  const rgb = new Uint8ClampedArray([255,0,0,255, 128,0,127,255, 0,0,255,0]);
  const background = new Uint8ClampedArray([0,0,255,255, 0,0,255,255, 0,0,255,255]);
  const mask = refine(new Uint8ClampedArray([255,128,0]),rgb,3,1);
  const result = cutout(rgb,background,mask);
  expect(result[4]).toBeGreaterThan(128);
  expect(result[6]).toBeLessThan(127);
  expect(result[7]).toBeCloseTo(128,0);
  expect(result[11]).toBe(0);
  expect(rgb[4]).toBe(128);
});

test('ricostruisce anche con lati dispari senza cambiare i pixel esterni', () => {
  const mask = new Uint8ClampedArray(9 * 7);
  const rgba = new Uint8ClampedArray(4 * mask.length).fill(255);
  mask[31] = 255;
  rgba[124] = 0;
  rgba[128] = 0; // residuo del contorno, appena fuori dalla maschera
  expect(inpaint(rgba, mask, 9, 7)).toEqual(new Uint8ClampedArray(rgba.length).fill(255));
  expect(() => inpaint(rgba, mask.fill(255), 9, 7)).toThrow(/sfondo/);
});

test('RAW zero è neutro e la grana non modifica alpha', () => {
  const pixels = new Uint8ClampedArray([120,60,10,180, 51,32,14,0]);
  const original = pixels.slice();
  sport(pixels,2,1,0);
  expect(pixels).toEqual(original);
  sport(pixels,2,1,100);
  expect(pixels).not.toEqual(original);
  expect(pixels.slice(3)).toEqual(original.slice(3));
});

test.each([
  [720,900,1440,1800], [1000,1250,1440,1800], [1920,1080,1920,1080],
  [100,150,200,300], [720,1440,900,1800],
])('HD rispetta rapporto e limiti %i × %i', (w,h,dw,dh) => {
  expect(hdSize(w,h)).toEqual([dw,dh]);
});

test('RAW e HD si azzerano anche dopo bozza e progetto portabile', async () => {
  const item = { id: '1', src: 'data:image/png;base64,AAAA', position: { x: 5, y: 7 } };
  const raw = filteredPhoto(item, item.src, null, 65, 'data:image/png;base64,BBBB');
  const hd = filteredPhoto(raw, recipe(raw).original, 'data:image/png;base64,CCCC', 65, 'data:image/png;base64,DDDD', 400,500);
  const saved = await toPortable(await packSnapshot({backgroundImages:[hd]}));
  const [restored] = unpackSnapshot(validateData({backgroundImages:[]}, saved)).backgroundImages;
  expect(recipe(restored)).toEqual({original:item.src, hd:hd.hdSrc, raw:65, removable:true});
  expect(resetPhoto(restored).src).toBe(item.src);
  expect(recipe(resetPhoto(restored)).removable).toBe(false);
  expect(resetPhoto({...raw, _acr:'sport'}).position).toEqual(item.position);
  expect(recipe({src:'x',_acr:'hd',originalSrc:'y'}).hd).toBe('x');
});

test('salva il blob originale anche quando la versione filtrata è diversa', async () => {
  const original = new Blob(['originale']);
  const cache = new Map([['blob:a', original], ['blob:b', new Blob(['output'])]]);
  const packed = await packSnapshot({src:'blob:b',originalSrc:'blob:a'}, cache);
  expect(packed.originalSrc.__blob).toBe(original);
});

test('una foto senza filtri rimane tale dopo il primo salvataggio parallelo', async () => {
  const fetchBefore = global.fetch, createBefore = URL.createObjectURL;
  global.fetch = jest.fn(async () => ({ blob: async () => new Blob(['foto']) }));
  URL.createObjectURL = jest.fn(() => 'blob:' + Math.random());
  try {
    const packed = await packSnapshot([{ src: 'blob:file', originalSrc: 'blob:file' }]);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [opened] = unpackSnapshot(packed);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(recipe(opened).removable).toBe(false);
  } finally {
    global.fetch = fetchBefore;
    URL.createObjectURL = createBefore;
  }
});

test('ordine dei livelli e riferimenti conservati per Ripeti', () => {
  const [top,bottom] = splitPhoto({src:'raw',originalSrc:'src',rawIntensity:75,blurRadius:3},'blob:top','blob:bottom',4);
  expect(top).toMatchObject({_layer:'subject',blurRadius:0,originalSrc:'blob:top'});
  expect(bottom).toMatchObject({_layer:'background',blurRadius:3});
  expect(recipe(top).removable).toBe(false);
  expect(photoUrls([{backgroundImages:[top,bottom]}, {userImage:'blob:other'}])).toEqual(new Set(['blob:top','blob:bottom','blob:other']));
});
test('le foto nei cerchi restano finché servono ad Annulla, i loghi normali no', () => {
  const circle = {id:'circle-1', src:'blob:circle', circle:{x:.5,y:.5,zoom:1}};
  const logo = {id:'logo-1', src:'blob:logo'};
  expect(photoUrls([{logos:[circle, logo]}, {logos:[]}])).toEqual(new Set(['blob:circle']));
  expect(photoUrls([{logos:[logo]}])).toEqual(new Set());
});
test('i ritocchi dello sfondo non alterano la trasparenza del soggetto', () => {
  const mask = Uint8ClampedArray.of(0, 60, 255);
  const ctx = {
    canvas: { width: 3, height: 1 }, beginPath: jest.fn(), arc: jest.fn(), fill: jest.fn(),
    getImageData: () => ({ data: [0,0,0,125, 0,0,0,0, 0,0,0,0] }),
  };
  expect(backgroundMask(mask, [], ctx)).toBe(mask);
  const result = backgroundMask(mask, [{ size: 10, path: [0,0] }], ctx);
  expect([...result]).toEqual([255,60,255]);
  expect([...mask]).toEqual([0,60,255]);
});

test('la ricostruzione ignora tutti i colori nascosti e conserva quelli lontani', () => {
  const w = 120, h = 75;
  const mask = new Uint8ClampedArray(w * h);
  const data = Uint8ClampedArray.from({ length: 4 * w * h }, (_, i) => i % 4 === 3 ? 255 : (i * 13) % 234);
  const different = data.slice();
  for (let y = 16; y < 62; y++) {
    mask.fill(255, y * w + 35, y * w + 87);
    different.fill(0, 4 * (y * w + 35), 4 * (y * w + 87));
  }
  const bg = inpaint(data, mask, w, h);
  expect(inpaint(different, mask, w, h)).toEqual(bg);
  expect(bg.slice(0, 4 * w * 14)).toEqual(data.slice(0, 4 * w * 14));
});

test('HD copre tutti i pixel una sola volta con il minimo numero di finestre', () => {
  for (const size of [64,128]) {
    for (const n of [1,32,63,64,65,112,127,128,129,160,451,560,899,1440,1799]) {
      const tiles = tilePlan(n, size);
      expect(tiles.length).toBe(Math.max(1, Math.ceil((n - 16) / (size - 16))));
      let cursor = 0;
      for (const { start, end, offset } of tiles) {
        expect(start).toBe(cursor);
        expect(end).toBeGreaterThan(start);
        expect(start - offset).toBeGreaterThanOrEqual(start ? 8 : 0);
        expect(offset + size - end).toBeGreaterThanOrEqual(end === n ? 0 : 8);
        cursor = end;
      }
      expect(cursor).toBe(n);
    }
  }
  expect(tilePlan(560,128).length * tilePlan(451,128).length).toBe(20);
});

test('HD salta solo finestre completamente trasparenti, mai una maglia nera', () => {
  const data = new Uint8ClampedArray(16);
  const tile = { width: 2, height: 2, getContext: () => ({ getImageData: () => ({ data }) }) };
  expect(pixels(tile, 2, 2, 2, false, true)).toBeNull();
  data[15] = 1;
  expect(pixels(tile, 2, 2, 2, false, true)).toEqual(new Float32Array(12));
});
