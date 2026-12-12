import { exportStage } from '../utils/exportStage';
import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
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
import { layoutNewsText } from '../utils/newsLayout';
import { notify } from '../utils/notify';
import { matchPostType, NEWS_TEXT_TOP, textRulesFor } from '../config/newsStyles';
import { restyleNewsText, linesToContent } from '../utils/newsTextCase';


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

  // Impaginazione automatica: a capo e dimensione del testo si calcolano da
  // soli mentre si scrive. Si spegne cambiando a mano dimensione o posizione.
  const [autoLayout, setAutoLayout] = useState(true);
  // Con + e − la dimensione la sceglie l'utente: a capo e posizione restano automatici.
  const [autoTextSize, setAutoTextSize] = useState(true);
  const adaptIncoming = useCallback(data => {
    const next = textToRichText(data);
    // Bozze e progetti di prima tengono la loro impaginazione; un link senza
    // `textFontSize` chiede quella automatica.
    if (!('autoLayout' in next) && ('text' in next || 'richText' in next)) next.autoLayout = !('textFontSize' in next);
    if (!('autoTextSize' in next) && 'autoLayout' in next) next.autoTextSize = !('textFontSize' in next);
    return next;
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
    highlightColor: [highlightColor, setHighlightColor],
    autoLayout: [autoLayout, setAutoLayout],
    autoTextSize: [autoTextSize, setAutoTextSize]
  }, { sanitize: { html: sanitizeHtml }, adapt: adaptIncoming });

  // Misura del testo con il font vero: si ricalcola quando il font è caricato.
  const [measureText, setMeasureText] = useState(null);
  useEffect(() => {
    let alive = true;
    const context = document.createElement('canvas').getContext?.('2d');
    if (!context) return undefined;
    const loading = document.fonts?.load ? document.fonts.load(`100px "${textFont}"`).catch(() => {}) : Promise.resolve();
    loading.then(() => {
      if (!alive) return;
      setMeasureText(() => (value, size) => {
        context.font = `${size}px "${textFont}"`;
        return context.measureText(value).width;
      });
    });
    return () => { alive = false; };
  }, [textFont]);

  const isInterview = backgroundImage.includes('interviste');
  const layout = useMemo(() => {
    if (!autoLayout || !measureText) return null;
    return layoutNewsText({
      richText, text, font: textFont, measure: measureText,
      top: NEWS_TEXT_TOP[backgroundImage] ?? null,
      boxes: textRulesFor(backgroundImage).highlights,
      // Nelle interviste lo spazio della fonte resta riservato sotto il testo.
      sourceFontSize: isInterview ? sourceFontSize : 0,
      fontSize: autoTextSize ? null : Number(textFontSize) || null,
    });
  }, [autoLayout, autoTextSize, textFontSize, measureText, richText, text, textFont, backgroundImage, isInterview, sourceFontSize]);

  useEffect(() => {
    if (!layout) return;
    const same = (a, b) => a && a.x === b.x && a.y === b.y;
    setTextFontSize(prev => (prev === layout.fontSize ? prev : layout.fontSize));
    setTextPosition(prev => (same(prev, layout.position) ? prev : layout.position));
    if (isInterview) setSourcePosition(prev => (same(prev, layout.sourcePosition) ? prev : layout.sourcePosition));
  }, [layout, isInterview, setTextFontSize, setTextPosition, setSourcePosition]);

  // Un cambio manuale di dimensione o posizione spegne l'automatico e tiene
  // gli a capo che aveva scelto, così il testo non cambia sotto gli occhi.
  // Con il testo vuoto non c'è niente da fissare: si spegne e basta.
  const freezeLayout = useCallback(() => {
    if (!autoLayout) return;
    if (layout) {
      const content = linesToContent(layout.lines);
      setRichText(content.richText);
      setText(content.text);
      setHtml(content.html);
    }
    setAutoLayout(false);
    notify('Impaginazione automatica spenta: a capo e dimensione ora sono manuali.');
  }, [autoLayout, layout, setRichText, setText, setHtml]);
  // + e − (e la casella della dimensione): con l'automatico acceso cambiano
  // solo la dimensione; a capo e posizione si ricalcolano da soli.
  const setTextFontSizeManual = useCallback(value => {
    if (autoLayout) setAutoTextSize(false);
    setTextFontSize(value);
  }, [autoLayout, setTextFontSize]);
  const setTextPositionManual = useCallback(value => { freezeLayout(); setTextPosition(value); }, [freezeLayout, setTextPosition]);
  // Interruttore: dimensione a mano → torna tutto automatico; automatico →
  // spento (a capo fissati nell'editor); spento → automatico.
  const toggleAutoLayout = useCallback(() => {
    if (autoLayout && !autoTextSize) setAutoTextSize(true);
    else if (autoLayout) freezeLayout();
    else { setAutoLayout(true); setAutoTextSize(true); }
  }, [autoLayout, autoTextSize, freezeLayout]);

  // Tipo di post: imposta sfondo, font, colori e maiuscole del formato; il
  // testo resta e torna in impaginazione automatica.
  const setters = {
    backgroundImage: setBackgroundImage, textFont: setTextFont, textColor: setTextColor,
    highlightColor: setHighlightColor, sourceFont: setSourceFont, sourceColor: setSourceColor,
  };
  const applyPostType = type => {
    Object.entries(type.settings).forEach(([key, value]) => setters[key]?.(value));
    const restyled = restyleNewsText({ text, richText }, textRulesFor(type.settings.backgroundImage));
    if (restyled) {
      setText(restyled.text);
      setRichText(restyled.richText);
      setHtml(restyled.html);
    }
    setAutoLayout(true);
    setAutoTextSize(true);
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
          setTextPosition={setTextPositionManual}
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
          richText={layout ? layout.lines : richText}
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
              setTextFontSize={setTextFontSizeManual}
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
              autoLayout={autoLayout}
              autoTextSize={autoTextSize}
              onToggleAutoLayout={toggleAutoLayout}
              layoutFillsWidth={!layout || layout.fillsWidth}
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
          setTextPosition={setTextPositionManual}
          setSourcePosition={setSourcePosition}
          setTitleFontSize={setTitleFontSize}
          setTextFontSize={setTextFontSizeManual}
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