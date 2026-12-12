// Scarica il video di un reel o di un post tramite il proxy del server (che lo
// passa in streaming), con l'avanzamento. Gli URL del CDN scadono: va fatto
// subito dopo aver letto il post.
import config from '../config';
import { currentLimits } from './videoLimits';

export const instagramVideoProxyUrl = url => `${config.API_BASE_URL}/proxy-video?url=${encodeURIComponent(url)}`;

export async function downloadInstagramVideo(url, { onProgress = () => {}, signal } = {}) {
  const limit = currentLimits().maxBytes;
  const response = await fetch(instagramVideoProxyUrl(url), { signal });
  if (!response.ok) {
    let message = `Video non scaricato (errore ${response.status}).`;
    try { message = (await response.json()).message || message; } catch { /* risposta non JSON */ }
    throw new Error(message);
  }
  const total = Number(response.headers.get('content-length')) || 0;
  if (total > limit) throw new Error(`Il video pesa ${Math.round(total / 1048576)} MB: il limite su questo dispositivo è ${Math.round(limit / 1048576)} MB.`);
  const type = response.headers.get('content-type') || 'video/mp4';
  if (!response.body?.getReader) return new Blob([await response.blob()], { type });
  const reader = response.body.getReader();
  const parts = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    received += value.length;
    if (received > limit) {
      reader.cancel();
      throw new Error(`Il video supera il limite di ${Math.round(limit / 1048576)} MB.`);
    }
    onProgress(received, total);
  }
  return new Blob(parts, { type });
}
