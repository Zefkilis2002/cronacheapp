// Salva il video esportato: download diretto su PC e Android, foglio di
// condivisione su iPhone/iPad («Salva video» nelle Foto).
import { isIOS } from '../utils/saveImage';

export async function saveVideo(blob, filename) {
  if (isIOS() && navigator.canShare) {
    try {
      const file = new File([blob], filename, { type: blob.type });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
        return 'shared';
      }
    } catch (error) {
      if (error?.name === 'AbortError') return 'canceled';
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'downloaded';
}
