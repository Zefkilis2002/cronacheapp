export function createWorker() {
  return new Worker(new URL('./photo.worker.js', import.meta.url), { type: 'module' });
}
