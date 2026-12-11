import { exportStage } from '../utils/exportStage';
import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useCanvasElements } from '../hooks/useCanvasElements';
import { useTextEditor } from '../hooks/useTextEditor';
import NewsCreator from '../components/NewsCreatorComp/NewsCreator/NewsCreator';
import ImagesSelector from '../components/NewsCreatorComp/ImagesSelector/ImagesSelector';
import CanvasNews from '../components/NewsCreatorComp/CanvasNews/CanvasNews';
import ToolbarNews from '../components/NewsCreatorComp/ToolbarNews/ToolbarNews';
import { applyAcrSportFilterToSrc, applyUpscaleFilterToSrc } from '../filters/acrSport';
import { separateSubjectFromSrc, warmupSegmenter } from '../filters/subjectSeparation';
import { saveImage } from '../utils/saveImage';
import useImage from 'use-image';
import '../fonts.css';
import './News.css';
import { useProject } from '../hooks/useProject';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import { fitNewsText } from '../utils/fitNewsText';
import { notify } from '../utils/notify';
import { matchPostType } from '../config/newsStyles';


const escapeHtml = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Un link o un JSON scritto a mano può contenere solo `text`, con le righe
// separate da \n e le evidenziazioni tra *asterischi*: il canvas però disegna
// `richText` e l'editor mostra `html`, quindi li ricaviamo qui.
export function textToRichText(data) {
  if (typeof data.text !== 'string' || !data.text) return data;
  const lines = data.text.replace(/\r\n?/g, '\n').split('\n');
  const next = { ...data };
  if (!Array.isArray(next.richText) || !next.richText.length) {
    next.richText = lines.map(line => [{ text: line, color: null }]);
  }
  if (!next.html) next.html = lines.map(escapeHtml).join('<br>');
  return next;
}

function NewsEditor() {
  const stageRef = useRef(null);
  const textContainerRef = useRef(null);

  const {
    backgroundImages, setBackgroundImages,
    logos, setLogos,
    selectedBackground, setSelectedBackground,
    selectedLogo, setSelectedLogo,
    handleBackgroundUpload, handleLogoUpload,
    removeBackgroundImage, removeLogo,
    reorderItems,
    updateItemPosition, moveElement, resizeElement,
    copiedTransform, copyItemTransform, pasteItemTransform, applyTransformToAll
  } = useCanvasElements();

  const {
    title, setTitle,
    text,
    richText,
    titleColor, setTitleColor,
    textColor, setTextColor,
    titleFont, setTitleFont,
    textFont, setTextFont,
    titleFontSize, setTitleFontSize,
    textFontSize, setTextFontSize,
    titlePosition, setTitlePosition,
    textPosition, setTextPosition,
    sourceText, setSourceText,
    sourceFont, setSourceFont,
    sourceColor, setSourceColor,
    sourceFontSize, setSourceFontSize,
    sourcePosition, setSourcePosition,
    textAboveImages, setTextAboveImages,
    handleTextChange,
    enlargeTextSize, shrinkTextSize,
    highlightColor, setHighlightColor,
    html, setHtml,
    setText, setRichText
  } = useTextEditor();

  const [backgroundImage, setBackgroundImage] = useState('/sfondoNotizie/sfumatura.png');
  const [background] = useImage(backgroundImage, 'anonymous');
  const [showSelection, setShowSelection] = useState(true);
  const [busyFilter, setBusyFilter] = useState(false);
  const [activeTab, setActiveTab] = useState('text');
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [externalLogoSearchConfig, setExternalLogoSearchConfig] = useState(null);

  // Un link che porta il testo senza `textFontSize` chiede di adattarlo alla
  // larghezza: lo facciamo appena lo stato del link è applicato.
  const fitPendingRef = useRef(false);
  const adaptIncoming = useCallback(data => {
    if (typeof data.text === 'string' && data.text.trim() && !('textFontSize' in data)) fitPendingRef.current = true;
    return textToRichText(data);
  }, []);

  // Bozza automatica, annulla/ripeti e progetti.
  useProject('news', {
    backgroundImages: [backgroundImages, setBackgroundImages],
    logos: [logos, setLogos],
    backgroundImage: [backgroundImage, setBackgroundImage],
    title: [title, setTitle],
    text: [text, setText],
    html: [html, setHtml],
    richText: [richText, setRichText],
    titleColor: [titleColor, setTitleColor],
    textColor: [textColor, setTextColor],
    titleFont: [titleFont, setTitleFont],
    textFont: [textFont, setTextFont],
    titleFontSize: [titleFontSize, setTitleFontSize],
    textFontSize: [textFontSize, setTextFontSize],
    titlePosition: [titlePosition, setTitlePosition],
    textPosition: [textPosition, setTextPosition],
    sourceText: [sourceText, setSourceText],
    sourceFont: [sourceFont, setSourceFont],
    sourceColor: [sourceColor, setSourceColor],
    sourceFontSize: [sourceFontSize, setSourceFontSize],
    sourcePosition: [sourcePosition, setSourcePosition],
    textAboveImages: [textAboveImages, setTextAboveImages],
    highlightColor: [highlightColor, setHighlightColor]
  }, { sanitize: { html: sanitizeHtml }, adapt: adaptIncoming });

  // Testo principale grande quanto basta a riempire la larghezza (margine
  // uguale ai lati) e appoggiato in basso con l'ultima riga visibile.
  const fitTextToWidth = useCallback(async () => {
    const font = textFont;
    try { await document.fonts.load(`100px "${font}"`); } catch { /* misura con il font disponibile */ }
    const context = document.createElement('canvas').getContext('2d');
    if (!context) return;
    const measure = (value, size) => {
      context.font = `${size}px "${font}"`;
      return context.measureText(value).width;
    };
    const withSource = backgroundImage.includes('interviste') && Boolean(sourceText);
    const fit = fitNewsText({ text, font, measure, sourceFontSize: withSource ? sourceFontSize : 0 });
    if (!fit) {
      notify('Scrivi prima il testo principale.', 'error');
      return;
    }
    setTextFontSize(fit.fontSize);
    setTextPosition(fit.position);
    if (withSource) setSourcePosition(fit.sourcePosition);
    if (!fit.fillsWidth) notify('Il testo ha troppe righe per riempire la larghezza: riscrivilo su meno righe più lunghe.');
  }, [text, textFont, backgroundImage, sourceText, sourceFontSize, setTextFontSize, setTextPosition, setSourcePosition]);

  // Il ricalcolo parte dopo che il nuovo stato (font, sfondo) è applicato.
  const [fitRequest, setFitRequest] = useState(0);
  useEffect(() => {
    if (!fitPendingRef.current || !text) return;
    fitPendingRef.current = false;
    fitTextToWidth();
  }, [text, fitTextToWidth, fitRequest]);

  // Tipo di post: imposta sfondo, font e colori del formato; il testo resta.
  const setters = {
    backgroundImage: setBackgroundImage, textFont: setTextFont, textColor: setTextColor,
    highlightColor: setHighlightColor, sourceFont: setSourceFont, sourceColor: setSourceColor,
  };
  const applyPostType = type => {
    Object.entries(type.settings).forEach(([key, value]) => setters[key]?.(value));
    if (text.trim()) {
      fitPendingRef.current = true;
      setFitRequest(count => count + 1);
    }
    notify(`Formato «${type.name}» applicato.`);
  };
  const activePostType = matchPostType({ backgroundImage, textFont })?.id || null;

  // Passi unificati per controlli UI
  const MOVE_STEP = 2;    // px
  const FONT_STEP = 2;    // px


  // Precarica il modello di segmentazione quando si apre la scheda immagini,
  // così la funzione "Soggetto / Sfondo" è già pronta al primo clic.
  useEffect(() => {
    if (activeTab === 'images') {
      warmupSegmenter();
    }
  }, [activeTab]);

  const handleBackgroundChange = useCallback((e) => {
    setBackgroundImage(e.target.value);
  }, []);

  const handleTextChangeProxy = useCallback(() => {
    handleTextChange(textContainerRef);
  }, [handleTextChange]);




  // Cache per risultati filtrati per ogni immagine (evita ricalcoli)
  const filteredCacheRef = useRef(new Map());

  const applyAcrSportToSelectedBackground = useCallback(async () => {
    if (!selectedBackground) return;
    const idx = backgroundImages.findIndex(i => i.id === selectedBackground);
    if (idx < 0) return;
    const item = backgroundImages[idx];
    const cacheKey = item.src; // se cambi file cambia key
    try {
      setBusyFilter(true);
      // usa cache se presente
      let cached = filteredCacheRef.current.get(cacheKey);
      if (!cached) {
        cached = await applyAcrSportFilterToSrc(item.src);
        filteredCacheRef.current.set(cacheKey, cached);
      }
      const updated = [...backgroundImages];
      updated[idx] = { ...item, originalSrc: item.originalSrc || item.src, src: cached.url, _revoke: cached._revoke, _acr: 'sport' };
      setBackgroundImages(updated);
    } finally {
      setBusyFilter(false);
    }
  }, [selectedBackground, backgroundImages, setBackgroundImages]);

  const applyUpscaleToSelectedBackground = useCallback(async () => {
    if (!selectedBackground) return;
    const idx = backgroundImages.findIndex(i => i.id === selectedBackground);
    if (idx < 0) return;
    const item = backgroundImages[idx];

    try {
      setBusyFilter(true);
      const cached = await applyUpscaleFilterToSrc(item.originalSrc || item.src);

      const updated = [...backgroundImages];
      updated[idx] = {
        ...item,
        originalSrc: item.originalSrc || item.src,
        src: cached.url,
        _revoke: cached._revoke,
        _acr: 'hd'
      };
      setBackgroundImages(updated);
    } catch (err) {
      console.error('Errore upscale:', err);
      alert('Errore durante il miglioramento HD.');
    } finally {
      setBusyFilter(false);
    }
  }, [selectedBackground, backgroundImages, setBackgroundImages]);

  const removeFilterFromSelectedBackground = useCallback(() => {
    if (!selectedBackground) return;
    const idx = backgroundImages.findIndex(i => i.id === selectedBackground);
    if (idx < 0) return;
    const item = backgroundImages[idx];
    // L'URL filtrato resta valido: «annulla» può tornare a mostrarlo.
    // Invalida la cache per questa immagine così il prossimo filtro ricalcola
    if (item.originalSrc) {
      filteredCacheRef.current.delete(item.originalSrc);
    }
    const updated = [...backgroundImages];
    updated[idx] = {
      ...item,
      src: item.originalSrc || item.src,
      _revoke: undefined,
      _acr: undefined
    };
    setBackgroundImages(updated);
  }, [selectedBackground, backgroundImages, setBackgroundImages]);

  // Separa il soggetto principale dallo sfondo creando due livelli distinti:
  // il soggetto (in alto) e lo sfondo ricostruito (in basso), con le stesse
  // trasformazioni dell'immagine originale così da restare perfettamente allineati.
  const separateSubjectBackground = useCallback(async () => {
    if (!selectedBackground) return;
    const idx = backgroundImages.findIndex(i => i.id === selectedBackground);
    if (idx < 0) return;
    const item = backgroundImages[idx];
    try {
      setBusyFilter(true);
      const { subject, background } = await separateSubjectFromSrc(item.originalSrc || item.src);

      const now = Date.now();
      const common = {
        position: { ...item.position },
        scale: { ...item.scale },
        rotation: item.rotation || 0,
        blurRadius: 0
      };
      const subjectEntry = {
        ...common,
        id: `bg-subj-${now}`,
        src: subject.url,
        originalSrc: subject.url,
        _revoke: subject._revoke,
        _layer: 'subject'
      };
      const backgroundEntry = {
        ...common,
        id: `bg-bgnd-${now}`,
        src: background.url,
        originalSrc: background.url,
        blurRadius: item.blurRadius || 0,
        _revoke: background._revoke,
        _layer: 'background'
      };

      // Sostituisce l'immagine originale con [soggetto, sfondo].
      // Indice più basso = livello più in alto -> il soggetto sta sopra lo sfondo.
      const updated = [...backgroundImages];
      updated.splice(idx, 1, subjectEntry, backgroundEntry);
      setBackgroundImages(updated);
      setSelectedBackground(subjectEntry.id);
    } catch (err) {
      console.error('Errore separazione soggetto/sfondo:', err);
      alert('Impossibile separare il soggetto dallo sfondo per questa immagine.');
    } finally {
      setBusyFilter(false);
    }
  }, [selectedBackground, backgroundImages, setBackgroundImages, setSelectedBackground]);

  /*
  // Keyboard shortcuts: arrows to move selected, +/- to resize, Delete to remove
  useEffect(() => {
    const onKeyDown = (e) => {
      // Avoid intercepting when typing in inputs or contenteditable
      const ae = document.activeElement;
      const isTyping = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.getAttribute('contenteditable') === 'true');
      if (isTyping) return;

      const dirMap = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
      if (dirMap[e.key]) {
        e.preventDefault();
        if (selectedBackground) {
          const item = backgroundImages.find(i => i.id === selectedBackground);
          if (item) moveElement(item, setBackgroundImages, backgroundImages, dirMap[e.key]);
        } else if (selectedLogo) {
          const item = logos.find(i => i.id === selectedLogo);
          if (item) moveElement(item, setLogos, logos, dirMap[e.key]);
        } else {
          // Move title by default if nothing is selected
          const delta = 10;
          if (e.key === 'ArrowUp') setTitlePosition(prev => ({ ...prev, y: prev.y - delta }));
          if (e.key === 'ArrowDown') setTitlePosition(prev => ({ ...prev, y: prev.y + delta }));
          if (e.key === 'ArrowLeft') setTitlePosition(prev => ({ ...prev, x: prev.x - delta }));
          if (e.key === 'ArrowRight') setTitlePosition(prev => ({ ...prev, x: prev.x + delta }));
        }
      }

      if ((e.key === '+' || e.key === '=') && (selectedBackground || selectedLogo)) {
        e.preventDefault();
        if (selectedBackground) {
          const item = backgroundImages.find(i => i.id === selectedBackground);
          if (item) resizeElement(item, setBackgroundImages, backgroundImages, 'increase');
        } else if (selectedLogo) {
          const item = logos.find(i => i.id === selectedLogo);
          if (item) resizeElement(item, setLogos, logos, 'increase');
        }
      }
      if ((e.key === '-' || e.key === '_') && (selectedBackground || selectedLogo)) {
        e.preventDefault();
        if (selectedBackground) {
          const item = backgroundImages.find(i => i.id === selectedBackground);
          if (item) resizeElement(item, setBackgroundImages, backgroundImages, 'decrease');
        } else if (selectedLogo) {
          const item = logos.find(i => i.id === selectedLogo);
          if (item) resizeElement(item, setLogos, logos, 'decrease');
        }
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedBackground) {
          removeBackgroundImage(selectedBackground);
        } else if (selectedLogo) {
          removeLogo(selectedLogo);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedBackground, selectedLogo, backgroundImages, logos]);
// Remove handleDragEnd function as it's not being used
*/



  // ... existing code ...

  const executeDownload = useCallback(async () => {
    setShowDownloadModal(false);
    const stage = stageRef.current;
    setShowSelection(false);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

    if (!stage) { setShowSelection(true); return; }
    try {
      const uri = exportStage(stage, { width: 1440, height: 1800, pixelRatio: 3, quality: 0.92 });
      await saveImage(uri, 'final_image.jpg');
    } catch (error) {
      console.error('Export notizie non riuscito:', error);
      alert('Impossibile esportare: verifica che tutte le immagini siano caricate.');
    } finally {
      setShowSelection(true);
    }
  }, []);

  const downloadImage = useCallback(() => {
    let hasEmptySpace = false;
    const stage = stageRef.current;

    if (backgroundImages.length === 0 && logos.length === 0) {
      hasEmptySpace = true;
    } else {
      const layer = stage.getLayers()[0];
      if (layer) {
        const cloneLayer = layer.clone();
        
        cloneLayer.children.forEach(node => {
          if (node.name() !== 'user-image') {
            node.hide();
          }
        });
        
        const tempCanvas = cloneLayer.toCanvas({
          width: 1440,
          height: 1800,
          pixelRatio: 1.0
        });
        
        const ctx = tempCanvas.getContext('2d');
        const imageData = ctx.getImageData(0, 0, tempCanvas.width, tempCanvas.height).data;
        
        // Use a threshold to detect empty space, preventing anti-aliasing near edges from masking it
        for (let i = 3; i < imageData.length; i += 4) {
          if (imageData[i] < 10) { // Check for highly transparent pixels (alpha < 10)
            hasEmptySpace = true;
            break;
          }
        }
        
        cloneLayer.destroy();
      }
    }

    if (hasEmptySpace) {
      setShowDownloadModal(true);
    } else {
      executeDownload();
    }
  }, [backgroundImages, logos, executeDownload]);


  return (
    <div className="news-editor-container">
      {showDownloadModal && (
        <div className="download-modal-overlay" onKeyDown={event => { if (event.key === 'Escape') setShowDownloadModal(false); }}>
          <div className="download-modal-content" role="alertdialog" aria-modal="true" aria-labelledby="news-download-warning">
            <p id="news-download-warning">Attenzione: l'area del canvas è vuota o presenta parti vuote (senza logo e senza immagine di sfondo). Vuoi procedere comunque con il download?</p>
            <div className="download-modal-actions">
              <button className="modal-btn-cancel ce-btn" onClick={() => setShowDownloadModal(false)} autoFocus>Annulla</button>
              <button className="modal-btn-confirm ce-btn ce-btn--primary" onClick={executeDownload}>Download</button>
            </div>
          </div>
        </div>
      )}
      <h1 className="page-title">NEWS CREATOR</h1>
      <div className="editor-container">

        <CanvasNews
          stageRef={stageRef}
          backgroundImages={backgroundImages}
          setBackgroundImages={setBackgroundImages}
          background={background}
          logos={logos}
          setLogos={setLogos}
          updateItemPosition={updateItemPosition}
          title={title}
          titleFontSize={titleFontSize}
          titleColor={titleColor}
          titlePosition={titlePosition}
          titleFont={titleFont}
          text={text}
          textFontSize={textFontSize}
          textColor={textColor}
          textPosition={textPosition}
          textFont={textFont}
          setTitlePosition={setTitlePosition}
          setTextPosition={setTextPosition}
          sourceText={sourceText}
          sourceFont={sourceFont}
          sourceColor={sourceColor}
          sourceFontSize={sourceFontSize}
          sourcePosition={sourcePosition}
          setSourcePosition={setSourcePosition}
          textAboveImages={textAboveImages}
          selectedBackground={selectedBackground}
          selectedLogo={selectedLogo}
          setSelectedBackground={setSelectedBackground}
          setSelectedLogo={setSelectedLogo}
          showSelection={showSelection}
          richText={richText}
          highlightColor={highlightColor}
          downloadImage={downloadImage}
          isInterviewStyle={backgroundImage.includes('interviste')}
        />

        <div className="ce-tabs news-tabs" role="tablist" aria-label="Sezioni della news">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'text'}
            className={`ce-tab ${activeTab === 'text' ? 'active' : ''}`}
            onClick={() => setActiveTab('text')}
          >
            Testi
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'images'}
            className={`ce-tab ${activeTab === 'images' ? 'active' : ''}`}
            onClick={() => setActiveTab('images')}
          >
            Immagini & Sfondi
          </button>
        </div>

        <div className="controls-container ce-panel">
          {activeTab === 'text' && (
            <NewsCreator
              title={title}
              setTitle={setTitle}
              titleColor={titleColor}
              setTitleColor={setTitleColor}
              titleFont={titleFont}
              setTitleFont={setTitleFont}
              titleFontSize={titleFontSize}
              setTitleFontSize={setTitleFontSize}
              textColor={textColor}
              setTextColor={setTextColor}
              textFont={textFont}
              setTextFont={setTextFont}
              textFontSize={textFontSize}
              setTextFontSize={setTextFontSize}
              textContainerRef={textContainerRef}
              handleTextChange={handleTextChangeProxy}
              backgroundImage={backgroundImage}
              handleBackgroundChange={handleBackgroundChange}
              textAboveImages={textAboveImages}
              setTextAboveImages={setTextAboveImages}
              downloadImage={downloadImage}
              html={html}
              highlightColor={highlightColor}
              setHighlightColor={setHighlightColor}
              sourceText={sourceText}
              setSourceText={setSourceText}
              sourceFont={sourceFont}
              setSourceFont={setSourceFont}
              sourceColor={sourceColor}
              setSourceColor={setSourceColor}
              sourceFontSize={sourceFontSize}
              setSourceFontSize={setSourceFontSize}
              setTitlePosition={setTitlePosition}
              setTextPosition={setTextPosition}
              setSourcePosition={setSourcePosition}
              onFitText={fitTextToWidth}
              isInterviewStyle={backgroundImage.includes('interviste')}
              isTransferStyle={backgroundImage.includes('Trasferimento')}
              onApplyPostType={applyPostType}
              activePostType={activePostType}
              logos={logos}
              handleLogoUpload={handleLogoUpload}
              removeLogo={removeLogo}
              onOpenLogoSearch={(options) => {
                setExternalLogoSearchConfig(options);
                setActiveTab('images');
              }}
            />
          )}

          {activeTab === 'images' && (
            <ImagesSelector
              handleBackgroundUpload={handleBackgroundUpload}
              handleLogoUpload={handleLogoUpload}
              backgroundImages={backgroundImages}
              logos={logos}
              removeBackgroundImage={removeBackgroundImage}
              removeLogo={removeLogo}
              reorderItems={reorderItems}
              setBackgroundImages={setBackgroundImages}
              setLogos={setLogos}
              selectedBackground={selectedBackground}
              selectedLogo={selectedLogo}
              setSelectedBackground={setSelectedBackground}
              setSelectedLogo={setSelectedLogo}
              onApplyAcrSport={applyAcrSportToSelectedBackground}
              onApplyUpscale={applyUpscaleToSelectedBackground}
              onRemoveAcrSport={removeFilterFromSelectedBackground}
              onSeparateSubject={separateSubjectBackground}
              busyFilter={busyFilter}
              copiedTransform={copiedTransform}
              copyItemTransform={copyItemTransform}
              pasteItemTransform={pasteItemTransform}
              applyTransformToAll={applyTransformToAll}
              isTransferStyle={backgroundImage.includes('Trasferimento')}
              externalLogoSearchConfig={externalLogoSearchConfig}
              setExternalLogoSearchConfig={setExternalLogoSearchConfig}
            />
          )}
        </div>

        <ToolbarNews
          moveElement={moveElement}
          resizeElement={resizeElement}
          enlargeTextSize={enlargeTextSize}
          shrinkTextSize={shrinkTextSize}
          setTitlePosition={setTitlePosition}
          setTextPosition={setTextPosition}
          setSourcePosition={setSourcePosition}
          setTitleFontSize={setTitleFontSize}
          setTextFontSize={setTextFontSize}
          setSourceFontSize={setSourceFontSize}
          backgroundImages={backgroundImages}
          logos={logos}
          setBackgroundImages={setBackgroundImages}
          setLogos={setLogos}
          selectedBackground={selectedBackground}
          selectedLogo={selectedLogo}
          moveStep={MOVE_STEP}
          fontStep={FONT_STEP}
        />
      </div>
    </div>
  );
}

export default NewsEditor;