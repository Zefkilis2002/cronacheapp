// Controlli prima dell'esportazione. Producono solo avvisi: una scelta grafica
// intenzionale non deve mai impedire il download.

const label = (element) => (element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 32);

const hasOwnText = (element) => Array.from(element.childNodes)
  .some(node => node.nodeType === 3 && node.nodeValue.trim());

export function inspectPoster(root, { pixelRatio = 1 } = {}) {
  const warnings = new Set();

  root.querySelectorAll('img').forEach(image => {
    if (!image.getAttribute('src')) return;
    if (image.complete && image.naturalWidth === 0) {
      warnings.add(`Immagine non caricata: ${image.alt || 'senza nome'}`);
      return;
    }
    const isVector = /\.svg($|\?)|^data:image\/svg/i.test(image.currentSrc || image.src);
    const needed = image.offsetWidth * pixelRatio;
    // Solo le immagini grandi: sugli stemmi piccoli un lieve ingrandimento non si nota.
    if (!isVector && image.offsetWidth >= 200 && image.naturalWidth > 0 && needed > image.naturalWidth * 1.6) {
      warnings.add(`Bassa risoluzione: ${image.alt || 'immagine'} (${image.naturalWidth} px per ${Math.round(needed)} px)`);
    }
  });

  root.querySelectorAll('*').forEach(element => {
    if (!hasOwnText(element) || !element.clientWidth) return;
    const style = window.getComputedStyle(element);
    const clips = ['hidden', 'clip'].includes(style.overflowX);
    if (clips && element.scrollWidth > element.clientWidth + 2) {
      warnings.add(`Testo tagliato: «${label(element)}»`);
    }
  });

  if (document.fonts && typeof document.fonts.forEach === 'function') {
    document.fonts.forEach(face => {
      if (face.status === 'error') warnings.add(`Font non caricato: ${face.family}`);
    });
  }

  return Array.from(warnings).slice(0, 6);
}
