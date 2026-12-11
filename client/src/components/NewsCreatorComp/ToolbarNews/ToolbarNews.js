import React from 'react';
import EditorToolbar, { KEYS, moveGroup } from '../../ui/EditorToolbar';
import Icon from '../../ui/Icon';
import './ToolbarNews.css';

function ToolbarNews(props = {}) {
  // Estrai le props con valori di default sicuri
  const {
    moveElement = () => {},
    resizeElement = () => {},
    enlargeTextSize = () => {},
    shrinkTextSize = () => {},
    setTitlePosition = () => {},
    setTextPosition = () => {},
    setTitleFontSize = () => {},
    setTextFontSize = () => {},
    setBackgroundImages = () => {},
    setLogos = () => {},
    selectedBackground = null,
    backgroundImages = null,
    logos = null,
    selectedLogo = null,
    moveStep = 2,  
    fontStep = 2,
    rotateStep = 2,
  } = props || {};

  // Protezione estrema per gli array
  const safeBackgroundImages = backgroundImages && Array.isArray(backgroundImages) ? [...backgroundImages] : [];
  const safeLogos = logos && Array.isArray(logos) ? [...logos] : [];

  // Funzioni per gestire titolo e testo
  const moveTitle = (direction) => {
    if (typeof setTitlePosition !== 'function') return;
    
    try {
      setTitlePosition(prev => {
        const safePrev = prev || { x: 0, y: 1200 };
        const delta = moveStep;
        
        if (direction === 'up') return { ...safePrev, y: safePrev.y - delta };
        if (direction === 'down') return { ...safePrev, y: safePrev.y + delta };
        if (direction === 'left') return { ...safePrev, x: safePrev.x - delta };
        if (direction === 'right') return { ...safePrev, x: safePrev.x + delta };
        return safePrev;
      });
    } catch (error) {
      console.error("Error moving title:", error);
    }
  };

  const moveText = (direction) => {
    if (typeof setTextPosition !== 'function') return;
    
    try {
      setTextPosition(prev => {
        const safePrev = prev || { x: 0, y: 1385 };
        const delta = moveStep;
        
        if (direction === 'up') return { ...safePrev, y: safePrev.y - delta };
        if (direction === 'down') return { ...safePrev, y: safePrev.y + delta };
        if (direction === 'left') return { ...safePrev, x: safePrev.x - delta };
        if (direction === 'right') return { ...safePrev, x: safePrev.x + delta };
        return safePrev;
      });
    } catch (error) {
      console.error("Error moving text:", error);
    }
  };

  const moveSelectedElement = (direction) => {
    if (typeof moveElement !== 'function') return;
    
    try {
      // Verifica che ci sia un elemento selezionato e che gli array esistano
      if (selectedBackground && safeBackgroundImages && safeBackgroundImages.length > 0) {
        // Trova l'elemento selezionato con controlli di sicurezza
        const bgImage = safeBackgroundImages.find(img => img && img.id === selectedBackground);
        if (bgImage) {
          moveElement(bgImage, setBackgroundImages, safeBackgroundImages, direction);
        }
      } else if (selectedLogo && safeLogos && safeLogos.length > 0) {
        // Trova il logo selezionato con controlli di sicurezza
        const logo = safeLogos.find(lg => lg && lg.id === selectedLogo);
        if (logo) {
          moveElement(logo, setLogos, safeLogos, direction);
        }
      }
    } catch (error) {
      console.error("Error moving element:", error);
    }
  };

  const resizeSelectedElement = (type) => {
    if (typeof resizeElement !== 'function') return;
    
    try {
      // Verifica che ci sia un elemento selezionato e che gli array esistano
      if (selectedBackground && safeBackgroundImages && safeBackgroundImages.length > 0) {
        // Trova l'elemento selezionato con controlli di sicurezza
        const bgImage = safeBackgroundImages.find(img => img && img.id === selectedBackground);
        if (bgImage) {
          resizeElement(bgImage, setBackgroundImages, safeBackgroundImages, type);
        }
      } else if (selectedLogo && safeLogos && safeLogos.length > 0) {
        // Trova il logo selezionato con controlli di sicurezza
        const logo = safeLogos.find(lg => lg && lg.id === selectedLogo);
        if (logo) {
          resizeElement(logo, setLogos, safeLogos, type);
        }
      }
    } catch (error) {
      console.error("Error resizing element:", error);
    }
  };

  // Funzioni sicure per i pulsanti
  const safeEnlargeTextSize = (setter) => {
    if (typeof enlargeTextSize === 'function' && typeof setter === 'function') {
      try {
        enlargeTextSize(setter);
      } catch (error) {
        console.error("Error enlarging text:", error);
      }
    }
  };

  const safeShrinkTextSize = (setter) => {
    if (typeof shrinkTextSize === 'function' && typeof setter === 'function') {
      try {
        shrinkTextSize(setter);
      } catch (error) {
        console.error("Error shrinking text:", error);
      }
    }
  };

  const normalizeAngle = (a) => ((a % 360) + 360) % 360;

  const setItemRotation = (id, angle, type) => {
    const setter = type === 'logo' ? setLogos : setBackgroundImages;
    setter(items => items.map(item => item.id !== id ? item : ({
      ...item,
      rotation: normalizeAngle(angle)
    })));
  };

  const nudgeItemRotation = (id, delta, type) => {
    const setter = type === 'logo' ? setLogos : setBackgroundImages;
    setter(items => items.map(item => {
      if (item.id !== id) return item;
      const prev = (typeof item.rotation === 'number') ? item.rotation : 0;
      return { ...item, rotation: normalizeAngle(prev + delta) };
    }));
  };


  const hasSelection = Boolean(selectedLogo || selectedBackground);
  const textGroup = (id, label, name, move, setter) => ({
    id, label, layout: 'pair', items: [
      { id: `${id}-up`, area: 'up', icon: 'up', title: `${name}: sposta su`, onClick: () => move('up') },
      { id: `${id}-down`, area: 'down', icon: 'down', title: `${name}: sposta giù`, onClick: () => move('down') },
      { id: `${id}-plus`, area: 'plus', icon: 'plus', title: `${name}: testo più grande`, onClick: () => safeEnlargeTextSize(setter, fontStep) },
      { id: `${id}-minus`, area: 'minus', icon: 'minus', title: `${name}: testo più piccolo`, onClick: () => safeShrinkTextSize(setter, fontStep) },
    ],
  });
  const element = moveGroup({
    id: 'elem', label: 'Elemento', name: 'Elemento selezionato',
    move: moveSelectedElement, resize: resizeSelectedElement,
    shortcuts: { up: KEYS.up, down: KEYS.down, left: KEYS.left, right: KEYS.right, plus: KEYS.plus, minus: KEYS.minus },
  });
  // Le scorciatoie dell'elemento agiscono solo con un logo o uno sfondo selezionato:
  // senza selezione le frecce continuano a scorrere la pagina.
  element.items = element.items.map(item => ({ ...item, enabled: () => hasSelection }));

  const groups = [
    textGroup('title', 'Titolo', 'Titolo', moveTitle, setTitleFontSize),
    textGroup('text', 'Testo', 'Testo', moveText, setTextFontSize),
    element,
  ];

  let rotation = null;
  if (hasSelection) {
    const activeId = selectedLogo || selectedBackground;
    const activeType = selectedLogo ? 'logo' : 'background';
    const items = selectedLogo ? safeLogos : safeBackgroundImages;
    const activeRotation = items.find(i => i?.id === activeId)?.rotation ?? 0;
    rotation = (
      <div className="ce-tb-group ce-tb-rotation" role="group" aria-label="Rotazione elemento">
        <span className="ce-tb-label" aria-hidden="true">Rotazione</span>
        <div className="ce-tb-extra">
          <div className="ce-tb-btns">
            <button type="button" className="ce-tb-btn" data-wide="" data-tip={`Ruota di ${rotateStep}° a sinistra`} aria-label={`Ruota di ${rotateStep} gradi a sinistra`}
              onClick={() => nudgeItemRotation(activeId, -rotateStep, activeType)}>
              <Icon name="rotateLeft" /><span>{rotateStep}°</span>
            </button>
            <button type="button" className="ce-tb-btn" data-wide="" data-tip={`Ruota di ${rotateStep}° a destra`} aria-label={`Ruota di ${rotateStep} gradi a destra`}
              onClick={() => nudgeItemRotation(activeId, rotateStep, activeType)}>
              <Icon name="rotateRight" /><span>{rotateStep}°</span>
            </button>
          </div>
          <input
            className="ce-range rot-slider"
            type="range"
            min="0"
            max="360"
            step={1}
            aria-label="Rotazione in gradi"
            value={activeRotation}
            onChange={(e) => setItemRotation(activeId, Number(e.target.value), activeType)}
          />
          <label className="deg-input">
            <span className="ce-sr">Gradi</span>
            <input
              className="ce-input"
              type="number"
              min="0"
              max="360"
              step={1}
              inputMode="numeric"
              pattern="[0-9]*"
              value={activeRotation}
              onChange={(e) => setItemRotation(activeId, Number(e.target.value), activeType)}
            />
          </label>
          <button type="button" className="ce-btn ce-btn--sm" onClick={() => setItemRotation(activeId, 0, activeType)}>
            Reset
          </button>
        </div>
      </div>
    );
  }

  return (
    <EditorToolbar label="Comandi della news" groups={groups}>
      {rotation}
    </EditorToolbar>
  );

}

export default ToolbarNews;