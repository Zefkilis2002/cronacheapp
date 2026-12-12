import { createVideoItem, sanitizeVideoItem, sanitizeVideoList, collectMediaIds, coverScale, isVideo, isOffStage } from './videoItem';
import { packSnapshot, unpackSnapshot, validateData, toPortable } from '../utils/snapshot';

const stage = { width: 1440, height: 1800 };
const info = { width: 1080, height: 1920, duration: 12.3456, hasAudio: true };

test('un video nuovo copre il canvas e conserva taglio, audio e copertina', () => {
  const item = createVideoItem({ mediaId: 'm1', info, stage, now: 5 });
  expect(item).toMatchObject({
    id: 'vid-5', type: 'video', mediaId: 'm1', start: 0, end: 12.346, duration: 12.346,
    muted: false, volume: 1, loop: false, poster: 0, displayWidth: 1080, displayHeight: 1920,
    position: { x: 720, y: 900 },
  });
  expect(item.scale.scaleX).toBeCloseTo(1.3333, 3);
  expect(item.src).toBeUndefined();
  expect(coverScale(0, 0, 10, 10)).toBe(1);
});

test('i valori arrivati da fuori vengono ripuliti', () => {
  const item = sanitizeVideoItem({ type: 'video', mediaId: 'x', duration: 10, start: -2, end: 99, volume: 7, muted: 'sì', src: 'https://evil.example/v.mp4' });
  expect(item).toMatchObject({ start: 0, end: 10, volume: 1, muted: true, poster: 0 });
  expect(item.src).toBeUndefined();
  const list = sanitizeVideoList([{ id: 'a', src: 'blob:x' }, { type: 'video', mediaId: 'y', duration: 3, src: 'x' }]);
  expect(list[0].src).toBe('blob:x');
  expect('src' in list[1]).toBe(false);
  expect(isVideo(list[1])).toBe(true);
});

test('un video trascinato del tutto fuori dal canvas risulta fuori schermo', () => {
  const base = { displayWidth: 100, displayHeight: 100, scale: { scaleX: 1, scaleY: 1 } };
  expect(isOffStage({ ...base, position: { x: 720, y: 900 } }, 1440, 1800)).toBe(false);
  expect(isOffStage({ ...base, position: { x: -60, y: 900 } }, 1440, 1800)).toBe(false);
  expect(isOffStage({ ...base, position: { x: -80, y: 900 } }, 1440, 1800)).toBe(true);
  expect(isOffStage({ ...base, position: { x: 720, y: 1900 } }, 1440, 1800)).toBe(true);
});

test('mediaId raccolti da stati e progetti annidati', () => {
  const data = { backgroundImages: [{ type: 'video', mediaId: 'a' }, { src: 'x' }], other: { list: [{ type: 'video', mediaId: 'b' }] } };
  expect([...collectMediaIds(data)].sort()).toEqual(['a', 'b']);
  expect(collectMediaIds(null).size).toBe(0);
});

describe('serializzazione nel progetto', () => {
  const video = createVideoItem({ mediaId: 'm1', info, stage, now: 1 });
  const state = { backgroundImages: [{ id: 'bg-1', src: 'https://example.com/a.jpg', position: { x: 0, y: 0 }, scale: { scaleX: 1, scaleY: 1 } }, video] };

  test('il video resta solo un riferimento: niente Blob nella bozza né data URL nel JSON', async () => {
    const packed = await packSnapshot(state);
    expect(packed.backgroundImages[1]).toEqual(video);
    const portable = await toPortable(packed);
    const json = JSON.stringify(portable);
    expect(json).toContain('"mediaId":"m1"');
    expect(json).not.toMatch(/data:video|blob:/);
    expect(unpackSnapshot(packed)).toEqual(state);
  });

  test('i progetti aperti con lo schema attuale mantengono i campi del video', () => {
    const defaults = { backgroundImages: [] };
    const restored = validateData(defaults, JSON.parse(JSON.stringify(state)));
    expect(restored.backgroundImages[1]).toEqual(video);
  });

  test('i progetti salvati prima dei video si aprono come prima', () => {
    const old = { backgroundImages: [{ id: 'bg-1', src: 'https://example.com/a.jpg', position: { x: 1, y: 2 }, scale: { scaleX: 1, scaleY: 1 }, _layer: 'subject' }] };
    const restored = validateData({ backgroundImages: [] }, old);
    expect(sanitizeVideoList(restored.backgroundImages)).toEqual(old.backgroundImages);
  });
});
