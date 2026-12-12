import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import PhotoTools from './PhotoTools';
import { createWorker } from './createWorker';

jest.mock('./createWorker', () => ({ createWorker: jest.fn() }));

const originalFetch = global.fetch;
const button = name => screen.getByRole('button', { name });
let worker, replace;
beforeEach(() => {
  worker = { postMessage: jest.fn(), terminate: jest.fn() };
  createWorker.mockReturnValue(worker);
  replace = jest.fn();
  global.fetch = jest.fn(async () => ({ ok: true, blob: async () => new Blob(['image']) }));
  window.matchMedia = () => ({ matches: false });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  URL.createObjectURL = jest.fn(blob => 'blob:' + blob.name);
  URL.revokeObjectURL = jest.fn();
});
afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

async function open(action, item = { src: 'blob:file' }) {
  render(<PhotoTools news item={item} replace={replace} />);
  fireEvent.click(button(action));
  await waitFor(() => expect(worker.postMessage).toHaveBeenCalledTimes(1));
}
function reply(result) {
  act(() => worker.onmessage({ data: { result } }));
}

test('Annulla termina HD senza alterare la foto', async () => {
  await open('Migliora HD');
  expect(button('Rimuovi filtro').disabled).toBe(true);
  expect(button('Rimuovi filtro').title).toMatch(/Nessun filtro/);
  fireEvent.click(button('Annulla'));
  expect(worker.terminate).toHaveBeenCalled();
  expect(replace).not.toHaveBeenCalled();
});

test('il cursore RAW riparte dalla base HD e la preview viene revocata', async () => {
  await open('Filtro RAW', { src: 'blob:raw', originalSrc: 'blob:file', hdSrc: 'blob:hd', rawIntensity: 30 });
  expect(global.fetch).toHaveBeenCalledWith('blob:hd', expect.anything());
  reply({ blob: { name: 'preview' } });
  const slider = await screen.findByRole('slider');
  fireEvent.change(slider, { target: { value: '55' } });
  expect(Number(screen.getByAltText('Prima del RAW').style.opacity)).toBeCloseTo(0.45);
  expect(Number(screen.getByAltText('Dopo il RAW').style.opacity)).toBeCloseTo(0.55);
  fireEvent.click(button('Mostra prima'));
  expect(screen.getByAltText('Dopo il RAW').style.opacity).toBe('0');
  fireEvent.click(button('Applica RAW'));
  expect(worker.postMessage.mock.calls[1][0].raw).toBe(55);
  reply({ blob: { name: 'result' } });
  await waitFor(() => expect(replace).toHaveBeenCalledWith([expect.objectContaining({
    src: 'blob:result', originalSrc: 'blob:file', hdSrc: 'blob:hd', rawIntensity: 55,
  })]));
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
});

test('la separazione richiede conferma e trasferisce la maschera al worker', async () => {
  const pixels = { data: new Uint8ClampedArray(8) };
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    canvas: { width: 2, height: 1 }, createImageData: () => pixels,
    getImageData: () => pixels, putImageData: jest.fn(),
  });
  await open('Soggetto / Sfondo', { src: 'blob:raw', hdSrc: 'blob:hd', originalSrc: 'blob:file', rawIntensity: 80 });
  expect(global.fetch).toHaveBeenCalledWith('blob:file', expect.anything());
  const mask = new Uint8ClampedArray([0, 188]);
  reply({ mask, width: 2, height: 1 });
  await screen.findByLabelText('Maschera del soggetto');
  expect(replace).not.toHaveBeenCalled();
  fireEvent.click(button('Solo maschera'));
  fireEvent.click(button('Applica livelli'));
  expect(worker.postMessage).toHaveBeenLastCalledWith({ action: 'layers', mask });
  reply({ subject: { name: 'top' }, background: { name: 'bottom' } });
  await waitFor(() => expect(replace).toHaveBeenCalledWith([
    expect.objectContaining({ src: 'blob:top', _layer: 'subject' }),
    expect.objectContaining({ src: 'blob:bottom', _layer: 'background' }),
  ]));
});

test('anteprime e conferma condividono i due PNG e rilasciano gli URL temporanei', async () => {
  const pixels = { data: new Uint8ClampedArray(8) };
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    canvas: { width: 2, height: 1 }, createImageData: () => pixels,
    getImageData: () => pixels, putImageData: jest.fn(),
  });
  await open('Soggetto / Sfondo');
  reply({ mask: new Uint8ClampedArray([0, 255]), width: 2, height: 1 });
  fireEvent.click(await screen.findByText('Vedi sfondo'));
  reply({ subject: { name: 'cut' }, background: { name: 'fill' } });
  await screen.findByAltText('Sfondo ricostruito');
  fireEvent.click(button('Pulisci sfondo'));
  expect(screen.getByLabelText('Pennello pulizia sfondo')).toBeTruthy();
  fireEvent.click(button('Vedi ritaglio'));
  await screen.findByAltText('Soggetto ritagliato');
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fill');
  expect(replace).not.toHaveBeenCalled();
  fireEvent.click(button('Applica livelli'));
  await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
  expect(worker.postMessage).toHaveBeenCalledTimes(2);
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:cut');
});
test('pulizia e annullamento conservano esattamente il PNG del soggetto', async () => {
  const pixels = { data: new Uint8ClampedArray(8) };
  const ctx = {
    canvas: { width: 2, height: 1 }, createImageData: () => pixels,
    getImageData: () => pixels, putImageData: jest.fn(), beginPath: jest.fn(), setTransform: jest.fn(),
    arc: jest.fn(), fill: jest.fn(), clearRect: jest.fn(),
  };
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
  await open('Soggetto / Sfondo');
  reply({ mask: new Uint8ClampedArray([0, 255]), width: 2, height: 1 });
  fireEvent.click(await screen.findByText('Vedi sfondo'));
  const subject = { name: 'cut' };
  reply({ subject, background: { name: 'fill' } });
  fireEvent.click(await screen.findByText('Pulisci sfondo'));
  const brush = screen.getByLabelText('Pennello pulizia sfondo');
  brush.setPointerCapture = jest.fn();
  screen.getByLabelText('Maschera del soggetto').getBoundingClientRect = () => ({ left: 0, top: 0, width: 2, height: 1 });
  for (const type of ['pointerdown', 'pointerup']) {
    const event = new MouseEvent(type, { bubbles: true, clientX: 0, clientY: 0 });
    Object.assign(event, { pointerId: 7, isPrimary: true });
    fireEvent(brush, event);
  }
  expect(worker.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({
    subject, cleanup: [{ size: 28, path: [0, 0] }],
  }));
  reply({ subject, background: { name: 'clean' } });
  await waitFor(() => expect(button('Annulla pulizia').disabled).toBe(false));
  fireEvent.click(button('Annulla pulizia'));
  const request = worker.postMessage.mock.calls[3][0];
  expect(request.subject).toBe(subject);
  expect(request.cleanup).toBeUndefined();
  reply({ subject, background: { name: 'fill' } });
  await waitFor(() => expect(button('Annulla pulizia').disabled).toBe(true));
  expect(replace).not.toHaveBeenCalled();
});
