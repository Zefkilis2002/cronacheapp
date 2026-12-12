import { useState, useRef, useEffect, useCallback } from 'react';
import { NEWS_LAYOUT } from '../config/layoutConstants';

export function useCanvasElements() {
  const [backgroundImages, setBackgroundImages] = useState([]);
  const [logos, setLogos] = useState([]);
  const [selectedBackground, setSelectedBackground] = useState(null);
  const [selectedLogo, setSelectedLogo] = useState(null);
  const [copiedTransform, setCopiedTransform] = useState(null);
  const copiedTransformRef = useRef(null);
  const itemsRef = useRef({ backgroundImages, logos });
  const blobUrlsRef = useRef([]);

  useEffect(() => {
    itemsRef.current = { backgroundImages, logos };
  }, [backgroundImages, logos]);

  useEffect(() => {
    // La lista è sempre lo stesso array: gli upload vi aggiungono soltanto.
    const urls = blobUrlsRef.current;
    // Differito: il salvataggio finale della bozza deve poter leggere le foto
    // appena caricate.
    return () => { setTimeout(() => urls.forEach(url => URL.revokeObjectURL(url)), 5000); };
  }, []);

  const handleBackgroundUpload = useCallback((e) => {
    const file = e.target.files[0];
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);

    const newImage = {
      id: `bg-${Date.now()}`,
      src: objectUrl, originalSrc: objectUrl,
      position: { x: NEWS_LAYOUT.USER_IMAGE.startX, y: NEWS_LAYOUT.USER_IMAGE.startY },
      scale: { scaleX: NEWS_LAYOUT.USER_IMAGE.defaultScaleX, scaleY: NEWS_LAYOUT.USER_IMAGE.defaultScaleY },
      blurRadius: 0
    };

    setSelectedBackground(newImage.id);
    setSelectedLogo(null);
    setBackgroundImages(prev => [newImage, ...prev]);

    e.target.value = null;
  }, []);

  // Livello già pronto (es. un video): va in cima e resta selezionato.
  const addBackgroundItem = useCallback((item) => {
    setSelectedBackground(item.id);
    setSelectedLogo(null);
    setBackgroundImages(prev => [item, ...prev]);
  }, []);

  const handleLogoUpload = useCallback((e, customOptions = null) => {
    const file = e.target.files[0];
    if (!file) return;

    setLogos(prev => {
      const customId = customOptions?.id;

      const objectUrl = URL.createObjectURL(file);
      blobUrlsRef.current.push(objectUrl);

      const newLogo = {
        id: customId || `logo-${Date.now()}`,
        src: objectUrl,
        position: customOptions?.position || { x: NEWS_LAYOUT.LOGO.startX, y: NEWS_LAYOUT.LOGO.startY },
        scale: customOptions?.scale || { scaleX: NEWS_LAYOUT.LOGO.defaultScaleX, scaleY: NEWS_LAYOUT.LOGO.defaultScaleY },
        targetMaxDimension: customOptions?.targetMaxDimension || (customId === 'transfer-logo-1' || customId === 'transfer-logo-2' ? 280 : null),
        blurRadius: 0
      };

      setSelectedLogo(newLogo.id);
      setSelectedBackground(null);

      if (customId) {
        const existingIdx = prev.findIndex(l => l.id === customId);
        if (existingIdx !== -1) {
          const updated = [...prev];
          updated[existingIdx] = {
            ...updated[existingIdx],
            src: objectUrl,
            position: customOptions?.position || updated[existingIdx].position,
            scale: customOptions?.scale || { scaleX: 0.75, scaleY: 0.75 },
            targetMaxDimension: customOptions?.targetMaxDimension || (customId === 'transfer-logo-1' || customId === 'transfer-logo-2' ? 280 : updated[existingIdx].targetMaxDimension)
          };
          return updated;
        }
      }

      return [newLogo, ...prev];
    });

    e.target.value = null;
  }, []);

  const removeBackgroundImage = useCallback((id) => {
    setBackgroundImages(prev => {
      return prev.filter(image => image.id !== id);
    });
    setSelectedBackground(prev => prev === id ? null : prev);
  }, []);

  const removeLogo = useCallback((id) => {
    setLogos(prev => {
      return prev.filter(logo => logo.id !== id);
    });
    setSelectedLogo(prev => prev === id ? null : prev);
  }, []);

  const reorderItems = useCallback((dragIndex, hoverIndex, items, setter) => {
    const updatedItems = [...items];
    const draggedItem = updatedItems[dragIndex];
    updatedItems.splice(dragIndex, 1);
    updatedItems.splice(hoverIndex, 0, draggedItem);
    setter(updatedItems);
  }, []);

  const updateItemPosition = useCallback((id, newPosition, items_ignored, setter) => {
    setter(prevItems => {
      const itemIndex = prevItems.findIndex(item => item.id === id);
      if (itemIndex === -1) return prevItems;
      const updatedItems = [...prevItems];
      updatedItems[itemIndex] = { ...updatedItems[itemIndex], position: newPosition };
      return updatedItems;
    });
  }, []);

  const moveElement = useCallback((item, setter, items_ignored, direction, step = 2) => {
    setter(prevItems => {
      const itemIndex = prevItems.findIndex(i => i.id === item.id);
      if (itemIndex === -1) return prevItems;
      const updatedItems = [...prevItems];
      const updatedItem = { ...updatedItems[itemIndex], position: { ...updatedItems[itemIndex].position } };
      if (direction === 'left') updatedItem.position.x -= step;
      else if (direction === 'right') updatedItem.position.x += step;
      else if (direction === 'up') updatedItem.position.y -= step;
      else if (direction === 'down') updatedItem.position.y += step;
      updatedItems[itemIndex] = updatedItem;
      return updatedItems;
    });
  }, []);

  const resizeElement = useCallback((item, setter, items_ignored, type, step = 0.02) => {
    setter(prevItems => {
      const itemIndex = prevItems.findIndex(i => i.id === item.id);
      if (itemIndex === -1) return prevItems;
      const updatedItems = [...prevItems];
      const updatedItem = { ...updatedItems[itemIndex], scale: { ...updatedItems[itemIndex].scale } };
      if (type === 'increase') {
        updatedItem.scale.scaleX += step;
        updatedItem.scale.scaleY += step;
      } else {
        updatedItem.scale.scaleX = Math.max(0.1, updatedItem.scale.scaleX - step);
        updatedItem.scale.scaleY = Math.max(0.1, updatedItem.scale.scaleY - step);
      }
      updatedItems[itemIndex] = updatedItem;
      return updatedItems;
    });
  }, []);

  const copyItemTransform = useCallback((id, type) => {
    const list = type === 'logo' ? itemsRef.current.logos : itemsRef.current.backgroundImages;
    const item = list.find(i => i.id === id) || list[0];
    if (item) {
      const transform = {
        sourceId: item.id,
        position: { x: item.position.x, y: item.position.y },
        scale: { scaleX: item.scale.scaleX, scaleY: item.scale.scaleY },
        rotation: item.rotation || 0,
        blurRadius: item.blurRadius || 0
      };
      copiedTransformRef.current = transform;
      setCopiedTransform(transform);
    }
  }, []);

  const pasteItemTransform = useCallback((id, type) => {
    const toPaste = copiedTransformRef.current || copiedTransform;
    if (!toPaste) return;
    const setter = type === 'logo' ? setLogos : setBackgroundImages;
    setter(items => items.map(item => {
      // Se l'utente ha selezionato un'altra immagine (id diverso da sourceId), incolla su quell'immagine.
      // Se è ancora sull'immagine copiata (id === toPaste.sourceId), incolla su tutte le ALTRE immagini.
      const shouldPaste = (id && id !== toPaste.sourceId) ? (item.id === id) : (item.id !== toPaste.sourceId);
      if (!shouldPaste) return item;
      return {
        ...item,
        position: { x: toPaste.position.x, y: toPaste.position.y },
        scale: { scaleX: toPaste.scale.scaleX, scaleY: toPaste.scale.scaleY },
        rotation: toPaste.rotation || 0,
        blurRadius: toPaste.blurRadius || 0
      };
    }));
  }, [copiedTransform]);

  const applyTransformToAll = useCallback((id, type) => {
    const list = type === 'logo' ? itemsRef.current.logos : itemsRef.current.backgroundImages;
    const source = list.find(i => i.id === id) || list[0];
    if (!source) return;

    const transformToApply = {
      position: { x: source.position.x, y: source.position.y },
      scale: { scaleX: source.scale.scaleX, scaleY: source.scale.scaleY },
      rotation: source.rotation || 0,
      blurRadius: source.blurRadius || 0
    };

    const setter = type === 'logo' ? setLogos : setBackgroundImages;
    setter(items => items.map(item => {
      if (item.id === source.id) return item;
      return {
        ...item,
        position: { x: transformToApply.position.x, y: transformToApply.position.y },
        scale: { scaleX: transformToApply.scale.scaleX, scaleY: transformToApply.scale.scaleY },
        rotation: transformToApply.rotation,
        blurRadius: transformToApply.blurRadius
      };
    }));
  }, []);

  return {
    backgroundImages, setBackgroundImages,
    logos, setLogos,
    selectedBackground, setSelectedBackground,
    selectedLogo, setSelectedLogo,
    handleBackgroundUpload, handleLogoUpload, addBackgroundItem,
    removeBackgroundImage, removeLogo,
    reorderItems,
    updateItemPosition, moveElement, resizeElement,
    copiedTransform, copyItemTransform, pasteItemTransform, applyTransformToAll
  };
}
