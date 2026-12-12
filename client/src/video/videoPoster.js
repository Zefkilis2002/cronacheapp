// «Scarica immagine» con i video: ogni video va sul fotogramma di copertina,
// si esporta come una foto e poi si torna dove si era.
import { posterTime } from './videoTime';
import { isVideo } from './videoItem';
import { getEntry } from './videoRegistry';

const SEEK_TIMEOUT = 4000;

function seek(video, time) {
  if (Math.abs(video.currentTime - time) < 0.01 && video.readyState >= 2) return Promise.resolve();
  return new Promise(resolve => {
    const timer = setTimeout(done, SEEK_TIMEOUT);
    function done() {
      clearTimeout(timer);
      video.removeEventListener('seeked', done);
      resolve();
    }
    video.addEventListener('seeked', done);
    video.currentTime = time;
  });
}

/** Porta i video alla copertina; la funzione restituita li rimette a posto. */
export async function showPosterFrames(items) {
  const moved = [];
  await Promise.all(items.filter(isVideo).map(async item => {
    const video = getEntry(item.mediaId)?.video;
    if (!video) return;
    video.pause();
    moved.push([video, video.currentTime]);
    await seek(video, posterTime(item));
  }));
  return () => moved.forEach(([video, time]) => { video.currentTime = time; });
}
