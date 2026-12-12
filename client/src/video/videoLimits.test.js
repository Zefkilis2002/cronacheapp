import { LIMITS, isVideoFile, checkVideoFile, checkVideoInfo, decodeErrorMessage, isConstrainedDevice } from './videoLimits';

const MB = 1024 * 1024;
const file = (name, type, size = 10 * MB) => ({ name, type, size });

test('riconosce i formati accettati anche senza tipo MIME', () => {
  expect(isVideoFile(file('a.mp4', 'video/mp4'))).toBe(true);
  expect(isVideoFile(file('IMG_0001.MOV', 'video/quicktime'))).toBe(true);
  expect(isVideoFile(file('clip.webm', 'video/webm'))).toBe(true);
  expect(isVideoFile(file('clip.mov', ''))).toBe(true);
  expect(isVideoFile(file('clip.mov', 'application/octet-stream'))).toBe(true);
  expect(isVideoFile(file('foto.jpg', 'image/jpeg'))).toBe(false);
  expect(isVideoFile(file('clip.avi', 'video/x-msvideo'))).toBe(false);
  expect(isVideoFile(null)).toBe(false);
});

test('peso, numero di video e formato', () => {
  expect(checkVideoFile(file('a.mp4', 'video/mp4'), 0, LIMITS.desktop)).toBeNull();
  expect(checkVideoFile(file('a.mp4', 'video/mp4', 301 * MB), 0, LIMITS.desktop)).toMatch(/limite è 300 MB/);
  expect(checkVideoFile(file('a.mp4', 'video/mp4', 200 * MB), 0, LIMITS.mobile)).toMatch(/limite è 150 MB/);
  expect(checkVideoFile(file('a.mp4', 'video/mp4'), 3, LIMITS.desktop)).toMatch(/al massimo 3 video/);
  expect(checkVideoFile(file('a.gif', 'image/gif'), 0, LIMITS.desktop)).toMatch(/MP4, MOV o WebM/);
});

test('durata e risoluzione', () => {
  const ok = { duration: 60, width: 1920, height: 1080 };
  expect(checkVideoInfo(ok, LIMITS.desktop)).toBeNull();
  expect(checkVideoInfo({ ...ok, duration: 90.3 }, LIMITS.desktop)).toBeNull();
  expect(checkVideoInfo({ ...ok, duration: 95 }, LIMITS.desktop)).toMatch(/dura 1:35.*limite è 1:30/);
  expect(checkVideoInfo({ ...ok, width: 7680, height: 4320 }, LIMITS.desktop)).toMatch(/4K/);
  expect(checkVideoInfo({ ...ok, duration: 0 }, LIMITS.desktop)).toMatch(/durata/);
  expect(checkVideoInfo({ ...ok, width: 0 }, LIMITS.desktop)).toMatch(/immagini/);
});

test('messaggi di decodifica in italiano con la soluzione', () => {
  expect(decodeErrorMessage('hevc')).toMatch(/Più compatibile/);
  expect(decodeErrorMessage('vp9')).toMatch(/VP9/);
  expect(decodeErrorMessage(null)).toMatch(/MP4 \(H\.264\)/);
});

test('dispositivi con poca memoria o touch usano i limiti da telefono', () => {
  expect(isConstrainedDevice({ deviceMemory: 4 }, () => ({ matches: false }))).toBe(true);
  expect(isConstrainedDevice({ deviceMemory: 8 }, () => ({ matches: true }))).toBe(true);
  expect(isConstrainedDevice({ deviceMemory: 8 }, () => ({ matches: false }))).toBe(false);
  expect(isConstrainedDevice({}, null)).toBe(false);
});
