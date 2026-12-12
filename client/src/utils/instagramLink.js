// Link Instagram → richiesta per il server (/api/instagram-image).
// Riconosce post, reel, IGTV, link condivisi dall'app (/share/), storie e
// storie in evidenza; le immagini del CDN passano dal proxy del server
// (protezione hotlink e CORS sul canvas).

import config from '../config';

const INSTAGRAM_HOST = /(^|\.)(instagram\.com|instagr\.am)$/i;

/**
 * @param {string} input testo incollato dall'utente
 * @returns {{kind: 'post'|'story'|'highlight'|'share', url: string}|null}
 */
export function parseInstagramLink(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;

  // Shortcode "nudo" (es. DgtCfBLyrcz): lettere, cifre, - e _, non solo cifre.
  if (/^[A-Za-z0-9_-]{5,}$/.test(raw) && !/^\d+$/.test(raw)) {
    return { kind: 'post', url: `https://www.instagram.com/p/${raw}/` };
  }

  let url;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch (_) {
    return null;
  }
  if (!INSTAGRAM_HOST.test(url.hostname)) return null;
  const path = url.pathname;
  const absolute = `https://www.instagram.com${path}${url.search}`;

  const story = path.match(/^\/stories\/(?!highlights\/)([^/]+)(?:\/(\d{6,}))?/i);
  if (story) {
    return story[2]
      ? { kind: 'story', url: `https://www.instagram.com/stories/${story[1]}/${story[2]}/` }
      : { kind: 'story', url: absolute };
  }
  if (url.searchParams.has('story_media_id')) return { kind: 'story', url: absolute };
  if (/^\/(stories\/highlights|s)\//i.test(path)) return { kind: 'highlight', url: absolute };
  if (/^\/share\//i.test(path)) return { kind: 'share', url: absolute };

  const post = path.match(/^\/(?:[^/]+\/)?(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
  if (post) return { kind: 'post', url: `https://www.instagram.com/p/${post[1]}/` };

  return null;
}

/** URL di un'immagine del CDN Instagram servita dal proxy del server. */
export const instagramProxyUrl = url => `${config.API_BASE_URL}/proxy-image?url=${encodeURIComponent(url)}`;

export const blobToDataUrl = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error || new Error('Lettura immagine non riuscita'));
  reader.readAsDataURL(blob);
});

/**
 * Scarica l'immagine (dal proxy) e la restituisce come data URL: resta valida
 * anche quando il link del CDN scade e si salva nei progetti come un file caricato.
 */
export async function imageUrlToDataUrl(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Immagine non scaricabile (${response.status})`);
  const blob = await response.blob();
  if (!blob.type.startsWith('image/')) throw new Error('Il link non contiene un\'immagine');
  return blobToDataUrl(blob);
}
