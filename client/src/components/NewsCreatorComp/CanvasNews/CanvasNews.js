import React, { useEffect, useState, useRef, useCallback, memo } from 'react';
import { Stage, Layer, Image as KonvaImage, Text, Group, Rect, Circle } from 'react-konva';
import Konva from 'konva';
import useImage from 'use-image';
import { NEWS_LAYOUT } from '../../../config/layoutConstants';
import '../../CanvasPreview.css';
import { useCanvasPreview } from '../../../hooks/useCanvasPreview';
import VideoNode from '../../../video/VideoNode';
import { isVideo } from '../../../video/videoItem';
import { CIRCLE_DIAMETER, circleCrop, isCircle } from '../../../utils/circleImage';

const cacheNodeSafely = (node, image) => {
  if (!node || !image || !image.width || !image.height) return;
  try {
    const maxDim = Math.max(image.width, image.height);
    const pr = maxDim > 2000 ? 1 : maxDim > 1000 ? 1.5 : 2;
    node.cache({ pixelRatio: pr });
  } catch (err) {
    console.error("Errore durante il cache della sfocatura Konva:", err);
  }
};

// Componente per le immagini di sfondo
const BackgroundImage = memo(({ bgImage, updateItemPosition, setBackgroundImages, isSelected = false, onSelect = () => {}, showSelection = true }) => {
  const [image] = useImage(bgImage.src, 'anonymous');
  const imageRef = useRef(null);

  useEffect(() => {
    if (image && imageRef.current && image.width > 0 && image.height > 0) {
      if (bgImage.blurRadius && bgImage.blurRadius > 0) {
        cacheNodeSafely(imageRef.current, image);
      } else {
        imageRef.current.clearCache();
      }
    }
  }, [image, bgImage.blurRadius, isSelected, showSelection, bgImage.src]);

  useEffect(() => {
    imageRef.current?.getLayer()?.batchDraw();
  }, [bgImage.position.x, bgImage.position.y, bgImage.scale.scaleX, bgImage.scale.scaleY, bgImage.rotation, bgImage.blurRadius]);
  
  return (
    <KonvaImage
      ref={imageRef}
      name="user-image"
      key={bgImage.id}
      image={image}
      x={bgImage.position.x}
      y={bgImage.position.y}
      scaleX={bgImage.scale.scaleX}
      scaleY={bgImage.scale.scaleY}
      rotation={bgImage.rotation || 0}
      width={bgImage.displayWidth || image?.width}
      height={bgImage.displayHeight || image?.height}
      offsetX={(bgImage.displayWidth || image?.width || 0) / 2}
      offsetY={(bgImage.displayHeight || image?.height || 0) / 2}
      filters={bgImage.blurRadius && bgImage.blurRadius > 0 ? [Konva.Filters.Blur] : undefined}
      blurRadius={bgImage.blurRadius || 0}
      draggable={true}
      stroke={(showSelection && isSelected) ? '#b4ff00' : undefined}
      strokeWidth={(showSelection && isSelected) ? 3 : 0}
      shadowBlur={(showSelection && isSelected) ? 10 : 0}
      onClick={() => onSelect(bgImage.id)}
      onTap={() => onSelect(bgImage.id)}
      onDragEnd={(e) => {
        updateItemPosition(
          bgImage.id, 
          { x: e.target.x(), y: e.target.y() }, 
          null, 
          setBackgroundImages
        );
      }}
    />
  );
});

// Componente per i loghi
const LogoImage = memo(({ logo, updateItemPosition, setLogos, isSelected = false, onSelect = () => {} , showSelection = true }) => {
  const [image] = useImage(logo.src, 'anonymous');
  const imageRef = useRef(null);

  useEffect(() => {
    if (image && imageRef.current && image.width > 0 && image.height > 0) {
      const targetMax = logo.targetMaxDimension || (logo.id === 'transfer-logo-1' || logo.id === 'transfer-logo-2' ? 280 : null);
      if (targetMax && (!logo.autoScaledForSrc || logo.autoScaledForSrc !== logo.src)) {
        const maxDim = Math.max(image.width, image.height);
        if (maxDim > 0) {
          const idealScale = targetMax / maxDim;
          setLogos(prev => prev.map(l => {
            if (l.id === logo.id && (!l.autoScaledForSrc || l.autoScaledForSrc !== logo.src)) {
              return {
                ...l,
                scale: { scaleX: idealScale, scaleY: idealScale },
                autoScaledForSrc: logo.src
              };
            }
            return l;
          }));
        }
      }

      if (logo.blurRadius && logo.blurRadius > 0) {
        cacheNodeSafely(imageRef.current, image);
      } else {
        imageRef.current.clearCache();
      }
    }
  }, [image, logo.blurRadius, isSelected, showSelection, logo.src, logo.targetMaxDimension, logo.autoScaledForSrc, logo.id, setLogos]);

  useEffect(() => {
    imageRef.current?.getLayer()?.batchDraw();
  }, [logo.position.x, logo.position.y, logo.scale.scaleX, logo.scale.scaleY, logo.rotation, logo.blurRadius]);
  
  return (
    <KonvaImage
      ref={imageRef}
      name="user-image"
      key={logo.id}
      image={image}
      x={logo.position.x}
      y={logo.position.y}
      scaleX={logo.scale.scaleX}
      scaleY={logo.scale.scaleY}
      rotation={logo.rotation || 0} 
      offsetX={image ? image.width / 2 : 0}
      offsetY={image ? image.height / 2 : 0}
      filters={logo.blurRadius && logo.blurRadius > 0 ? [Konva.Filters.Blur] : undefined}
      blurRadius={logo.blurRadius || 0}
      draggable={true}
      stroke={(showSelection && isSelected) ? '#b4ff00' : undefined}
      strokeWidth={(showSelection && isSelected) ? 3 : 0}
      shadowBlur={(showSelection && isSelected) ? 10 : 0}
      onClick={() => onSelect(logo.id)}
      onTap={() => onSelect(logo.id)}
      onDragEnd={(e) => {
        updateItemPosition(
          logo.id, 
          { x: e.target.x(), y: e.target.y() }, 
          null, 
          setLogos
        );
      }}
    />
  );
});

// Foto ritagliata in un cerchio con bordo, sopra il template. Il bordo resta
// dello stesso spessore quando il cerchio viene ingrandito o ridotto.
const CircleLogo = memo(({ item, updateItemPosition, setLogos, isSelected = false, onSelect = () => {}, showSelection = true }) => {
  const [image] = useImage(item.src, 'anonymous');
  const groupRef = useRef(null);
  const radius = CIRCLE_DIAMETER / 2;
  const { border = 0, color = '#ffffff' } = item.circle;
  const crop = image ? circleCrop(image.width, image.height, item.circle) : null;
  // Spessore in pixel del canvas 1440 × 1800, qualunque sia la scala del cerchio.
  const size = Math.abs(item.scale.scaleX) || 1;
  const stroke = border / size;

  useEffect(() => {
    groupRef.current?.getLayer()?.batchDraw();
  }, [item.position.x, item.position.y, item.scale.scaleX, item.scale.scaleY, item.rotation, item.circle, image]);

  return (
    <Group
      ref={groupRef}
      name="user-image"
      x={item.position.x}
      y={item.position.y}
      scaleX={item.scale.scaleX}
      scaleY={item.scale.scaleY}
      rotation={item.rotation || 0}
      draggable
      onClick={() => onSelect(item.id)}
      onTap={() => onSelect(item.id)}
      onDragEnd={(e) => updateItemPosition(item.id, { x: e.target.x(), y: e.target.y() }, null, setLogos)}
    >
      <Group clipFunc={(ctx) => { ctx.arc(0, 0, radius, 0, Math.PI * 2, false); }}>
        {crop ? (
          <KonvaImage
            image={image}
            crop={{ x: crop.x, y: crop.y, width: crop.size, height: crop.size }}
            x={-radius}
            y={-radius}
            width={CIRCLE_DIAMETER}
            height={CIRCLE_DIAMETER}
          />
        ) : (
          <Circle radius={radius} fill="#1d2b40" />
        )}
      </Group>
      {border > 0 && (
        <Circle radius={radius + stroke / 2} stroke={color} strokeWidth={stroke} listening={false} />
      )}
      {showSelection && isSelected && (
        <Circle radius={radius + stroke + 10 / size} stroke="#b4ff00" strokeWidth={5 / size} listening={false} />
      )}
    </Group>
  );
});

// Helper per calcolare il fattore di spaziatura per font particolari
const getSpacingFactor = (fontFamily, defaultFactor = 1) => {
  if (fontFamily === 'Kuunari-Black-Condensed') return 0.84;
  if (fontFamily === 'SkateSans-Regular') return 0.85;
  return defaultFactor;
};

// Componenti Rich Text e Multi Line Text
  const RichTextGroup = memo(({ lines, x, y, fontFamily, fontSize, defaultColor, textScale, ORIGINAL_WIDTH, measureWidth, setTextPosition, highlightColor, onClick = () => {}, isInterviewStyle = false }) => {
    const spacingFactor = getSpacingFactor(fontFamily, 1);
    const lineHeight = Math.round(fontSize * spacingFactor);
    let yOffset = 0;
    const bgElements = [];
    const textElements = [];

    lines.forEach((segments, li) => {
      if (!segments || segments.length === 0 || (segments.length === 1 && !segments[0].text)) {
        yOffset += lineHeight;
        return;
      }

      // PRE-PROCESS: Handle *highlight* markdown
      let processedSegments = [];
      let inHighlight = false;

      segments.forEach(segment => {
        const text = segment.text || '';
        const parts = text.split('*');

        parts.forEach((part, index) => {
          // Nelle interviste le righe alternano bianco e verde: gli asterischi
          // non disegnano riquadri.
          if (index > 0 && !isInterviewStyle) {
             inHighlight = !inHighlight;
          }
          if (part !== '') {
            processedSegments.push({
               text: part,
               color: segment.color,
               highlight: inHighlight
            });
          }
        });
      });

      const totalWidth = processedSegments.reduce((acc, s) => acc + measureWidth(s.text || '', fontFamily, fontSize), 0);
      const startX = -totalWidth / 2;
      let xOffset = 0;

      processedSegments.forEach((segment, si) => {
        const segmentWidth = measureWidth(segment.text || '', fontFamily, fontSize);
        
        let segmentColor = segment.highlight ? '#ffffff' : (segment.color || defaultColor);
        if (isInterviewStyle) {
          // In modalità intervista, alterna bianco e giallo fluo per linea
          segmentColor = (li % 2 === 0) ? '#ffffff' : '#A7FF03';
        }

        const bgColor = segment.highlight ? (highlightColor || '#e3001b') : null; 

        if (bgColor) {
           bgElements.push(
             <Rect
               key={`bg-${li}-${si}`}
               x={startX + xOffset - (fontSize * 0.1)} 
               y={yOffset - (fontSize * 0.15)} 
               width={segmentWidth + (fontSize * 0.2)} 
               height={fontSize * 1.25}
               fill={bgColor}
               cornerRadius={2} 
             />
           );
        }

        textElements.push(
          <Text
            key={`rt-${li}-${si}`}
            text={segment.text || ''}
            fontSize={fontSize}
            fill={segmentColor}
            x={startX + xOffset}
            y={yOffset}
            align="left"
            fontFamily={fontFamily}
            lineHeight={getSpacingFactor(fontFamily, 1)}
          />
        );

        xOffset += segmentWidth;
      });

      yOffset += lineHeight;
    });

    return (
      <Group
        x={x + ORIGINAL_WIDTH / 2}
        y={y}
        draggable
        scaleX={textScale.x}
        scaleY={textScale.y}
        onClick={onClick}
        onTap={onClick}
        onDragEnd={(e) => setTextPosition({ x: e.target.x() - ORIGINAL_WIDTH / 2, y: e.target.y() })}
      >
        {bgElements}
        {textElements}
      </Group>
    );
});

const MultiLineText = memo(({ text, x, y, fontFamily, fontSize, color, width, setTextPosition, isInterviewStyle }) => {
    const spacingFactor = getSpacingFactor(fontFamily, 1.25);
    const lineHeight = Math.round(fontSize * spacingFactor);
    const elements = [];
    
    if (!text) return null;

    const lines = text.split('\n');
    
    lines.forEach((line, i) => {
      let lineColor = color;
      if (isInterviewStyle) {
        lineColor = (i % 2 === 0) ? '#ffffff' : '#A7FF03';
      }

      elements.push(
        <Text
          key={`line-${i}`}
          text={isInterviewStyle ? line.replace(/\*/g, '') : line}
          fontSize={fontSize}
          fill={lineColor}
          x={0}
          y={i * lineHeight}
          align="center"
          width={width}
          fontFamily={fontFamily}
          lineHeight={getSpacingFactor(fontFamily, 1)}
          listening={false}
        />
      );
    });
    
    return (
      <Group
        x={x}
        y={y}
        draggable
        onDragEnd={(e) => setTextPosition({ x: e.target.x(), y: e.target.y() })}
      >
        {elements}
      </Group>
    );
});

const ORIGINAL_WIDTH = NEWS_LAYOUT.STAGE.WIDTH;
const ORIGINAL_HEIGHT = NEWS_LAYOUT.STAGE.HEIGHT;

function CanvasNews({
  stageRef,
  backgroundImages,
  setBackgroundImages,
  background,
  logos,
  setLogos,
  updateItemPosition,
  title,
  titleFontSize,
  titleColor,
  titlePosition,
  titleFont,
  text,
  richText,
  textFontSize,
  textColor,
  textPosition,
  textFont,
  setTitlePosition,
  setTextPosition,
  textAboveImages = true,
  selectedBackground = null,
  selectedLogo = null,
  setSelectedBackground = () => {}, 
  setSelectedLogo = () => {}, 
  showSelection = true,
  highlightColor = '#e3001b',
  downloadImage,
  downloadVideo = null,
  sourceText = '',
  sourceFont = 'Kenyan Coffee Regular',
  sourceColor = '#ffffff',
  sourceFontSize = 30,
  sourcePosition = { x: 0, y: 0 },
  setSourcePosition = () => {},
  isInterviewStyle = false
}) {
  const [containerRef, dimensions] = useCanvasPreview(ORIGINAL_WIDTH, ORIGINAL_HEIGHT);

  // cosa stai controllando con la tastiera: 'title' | 'text' | 'source' | null
  const [selectedText, setSelectedText] = useState(null);

  // scala locale per titolo e testo
  const [titleScale, setTitleScale] = useState({ x: 1, y: 1 });
  const [textScale,  setTextScale ] = useState({ x: 1, y: 1 });

  // handler memoizzati per la selezione
  const handleSelectBackground = useCallback((id) => {
    setSelectedBackground(id);
    setSelectedLogo(null);
  }, [setSelectedBackground, setSelectedLogo]);

  const handleMoveBackground = useCallback((id, position) => {
    updateItemPosition(id, position, null, setBackgroundImages);
  }, [updateItemPosition, setBackgroundImages]);

  const handleSelectLogo = useCallback((id) => {
    setSelectedLogo(id);
    setSelectedBackground(null);
  }, [setSelectedLogo, setSelectedBackground]);

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const nudgePos = (p, dx, dy) => ({ x: p.x + dx, y: p.y + dy });

  // Sensibilità per i tasti
  const KEY_MOVE_STEP = NEWS_LAYOUT.KEY_MOVE_STEP;
  const KEY_SCALE_STEP = NEWS_LAYOUT.KEY_SCALE_STEP;
  const KEY_ROTATE_STEP = NEWS_LAYOUT.KEY_ROTATE_STEP;
  const normalizeAngle = (a) => ((a % 360) + 360) % 360;

  const measureCtxRef = useRef(null);
  useEffect(() => {
    const c = document.createElement('canvas');
    measureCtxRef.current = c.getContext('2d');
  }, []);

  const measureWidth = (t, fontFamily, fontSize) => {
    const ctx = measureCtxRef.current;
    if (!ctx) return 0;
    ctx.font = `${fontSize}px ${fontFamily}`;
    const m = ctx.measureText(t || '');
    return m.width || 0;
  };

  // Gestione tastiera
  const handleKeyDown = (e) => {
    const step = KEY_MOVE_STEP;
    const upF = 1 + KEY_SCALE_STEP;
    const downF = 1 / (1 + KEY_SCALE_STEP);

    let handled = true;

    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;

      if (selectedLogo) {
        const logo = logos.find(l => l.id === selectedLogo);
        if (logo) {
          updateItemPosition(selectedLogo, nudgePos(logo.position, dx, dy), logos, setLogos);
        }
      } else if (selectedBackground) {
        const bg = backgroundImages.find(b => b.id === selectedBackground);
        if (bg) {
          updateItemPosition(selectedBackground, nudgePos(bg.position, dx, dy), backgroundImages, setBackgroundImages);
        }
      } else if (selectedText === 'title') {
        setTitlePosition(p => nudgePos(p, dx, dy));
      } else if (selectedText === 'text') {
        setTextPosition(p => nudgePos(p, dx, dy));
      } else if (selectedText === 'source') {
        setSourcePosition(p => nudgePos(p, dx, dy));
      } else {
        handled = false;
      }
    } else if (e.key === '+' || e.key === '=' || e.key === 'NumpadAdd') {
      if (selectedLogo) {
        setLogos(ls => ls.map(l => l.id !== selectedLogo ? l : ({
          ...l,
          scale: {
            scaleX: clamp(l.scale.scaleX * upF, 0.05, 8),
            scaleY: clamp(l.scale.scaleY * upF, 0.05, 8),
          }
        })));
      } else if (selectedBackground) {
        setBackgroundImages(bs => bs.map(b => b.id !== selectedBackground ? b : ({
          ...b,
          scale: {
            scaleX: clamp(b.scale.scaleX * upF, 0.05, 8),
            scaleY: clamp(b.scale.scaleY * upF, 0.05, 8),
          }
        })));
      } else if (selectedText === 'title') {
        setTitleScale(s => ({ x: s.x * upF, y: s.y * upF }));
      } else if (selectedText === 'text') {
        setTextScale(s => ({ x: s.x * upF, y: s.y * upF }));
      } else {
        handled = false;
      }
    } else if (e.key === '-' || e.key === '_' || e.key === 'NumpadSubtract') {
      if (selectedLogo) {
        setLogos(ls => ls.map(l => l.id !== selectedLogo ? l : ({
          ...l,
          scale: {
            scaleX: clamp(l.scale.scaleX * downF, 0.05, 8),
            scaleY: clamp(l.scale.scaleY * downF, 0.05, 8),
          }
        })));
      } else if (selectedBackground) {
        setBackgroundImages(bs => bs.map(b => b.id !== selectedBackground ? b : ({
          ...b,
          scale: {
            scaleX: clamp(b.scale.scaleX * downF, 0.05, 8),
            scaleY: clamp(b.scale.scaleY * downF, 0.05, 8),
          }
        })));
      } else if (selectedText === 'title') {
        setTitleScale(s => ({ x: s.x * downF, y: s.y * downF }));
      } else if (selectedText === 'text') {
        setTextScale(s => ({ x: s.x * downF, y: s.y * downF }));
      } else {
        handled = false;
      }
    } else if (e.key === '[' || e.key === ']' || e.key === 'NumpadDivide' || e.key === 'NumpadMultiply') {
      if (!selectedLogo) {
        handled = false;
      } else {
        const dir = (e.key === ']' || e.key === 'NumpadMultiply') ? 1 : -1;
        const delta = KEY_ROTATE_STEP * dir;

        setLogos(ls => ls.map(l => {
          if (l.id !== selectedLogo) return l;
          const prev = (typeof l.rotation === 'number') ? l.rotation : 0;
          return { ...l, rotation: normalizeAngle(prev + delta) };
        }));
      }
    } else {
      handled = false;
    }

    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // 🔧 MULTI-TOUCH PINCH ZOOM LOGIC
  const lastDistRef = useRef(0);

  const getDistance = (p1, p2) => {
    return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
  };

  const handleTouchMove = (e) => {
    const touch1 = e.evt.touches[0];
    const touch2 = e.evt.touches[1];

    if (touch1 && touch2) {
      // e.evt.preventDefault(); // Spesso gestito da touch-action CSS, ma utile qui se non blocca lo scroll
      const dist = getDistance(
        { x: touch1.clientX, y: touch1.clientY },
        { x: touch2.clientX, y: touch2.clientY }
      );

      if (lastDistRef.current === 0) {
        lastDistRef.current = dist;
        return;
      }

      const scale = dist / lastDistRef.current;
      
      if (selectedLogo) {
        setLogos(ls => ls.map(l => {
          if (l.id !== selectedLogo) return l;
          return {
            ...l,
            scale: {
              scaleX: l.scale.scaleX * scale,
              scaleY: l.scale.scaleY * scale
            }
          };
        }));
      } else if (selectedBackground) {
        setBackgroundImages(bs => bs.map(b => {
          if (b.id !== selectedBackground) return b;
          return {
            ...b,
            scale: {
              scaleX: b.scale.scaleX * scale,
              scaleY: b.scale.scaleY * scale
            }
          };
        }));
      }

      lastDistRef.current = dist;
    }
  };

  const handleTouchEnd = () => {
    lastDistRef.current = 0;
  };

  return (
    <div className="editor-canvas-preview" ref={containerRef}>
      <div 
        className="editor-canvas-frame"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        style={{ width: dimensions.width, height: dimensions.height, outline: 'none' }}
      >
        {downloadImage && (
          <button 
            className="canvas-download-btn"
            onClick={downloadImage}
            onTouchEnd={(e) => {
              e.preventDefault();
              downloadImage();
            }}
            title="Scarica Immagine"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
          </button>
        )}
        {downloadVideo && (
          <button
            className="canvas-download-btn canvas-download-btn--video"
            onClick={downloadVideo}
            title="Scarica video (MP4)"
            aria-label="Scarica video"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="5" width="14" height="14" rx="2"></rect>
              <polygon points="22 7 16 12 22 17 22 7"></polygon>
            </svg>
          </button>
        )}
        <Stage 
          ref={stageRef} 
          width={dimensions.width}
          height={dimensions.height}
          scaleX={dimensions.scale}
          scaleY={dimensions.scale}
          className="canvas-stage"
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <Layer>
            {/* Renderizza le immagini caricate dall'utente */}
            {[...backgroundImages].reverse().map((bgImage) => isVideo(bgImage) ? (
              <VideoNode
                key={bgImage.id}
                item={bgImage}
                isSelected={selectedBackground === bgImage.id}
                showSelection={showSelection}
                onSelect={handleSelectBackground}
                onMove={handleMoveBackground}
              />
            ) : (
              <BackgroundImage
                key={bgImage.id}
                bgImage={bgImage}
                updateItemPosition={updateItemPosition}
                setBackgroundImages={setBackgroundImages}
                isSelected={selectedBackground === bgImage.id}
                onSelect={handleSelectBackground}
                showSelection={showSelection}
              />
            ))}

            {!textAboveImages && (
              <>
                <Text
                  text={title}
                  fontSize={titleFontSize}
                  fill={titleColor}
                  x={titlePosition.x + (ORIGINAL_WIDTH / 2)}
                  y={titlePosition.y}
                  align="center"
                  offsetX={measureWidth(title, titleFont, titleFontSize) / 2}
                  fontFamily={titleFont}
                  lineHeight={getSpacingFactor(titleFont, 1)}
                  scaleX={titleScale.x}
                  scaleY={titleScale.y}
                  draggable={true}
                  onClick={() => setSelectedText('title')}
                  onTap={() => setSelectedText('title')}
                  onDragEnd={(e) => {
                    const newX = e.target.x() - (ORIGINAL_WIDTH / 2);
                    const newY = e.target.y();
                    setTitlePosition({ x: newX, y: newY });
                  }}
                />

                {(richText && richText.length > 0) ? (
                  <RichTextGroup
                    lines={richText}
                    x={textPosition.x}
                    y={textPosition.y}
                    fontFamily={textFont}
                    fontSize={textFontSize}
                    defaultColor={textColor}
                    textScale={textScale}
                    ORIGINAL_WIDTH={ORIGINAL_WIDTH}
                    measureWidth={measureWidth}
                    setTextPosition={setTextPosition}
                    highlightColor={highlightColor}
                    onClick={() => setSelectedText('text')}
                    isInterviewStyle={isInterviewStyle}
                  />
                ) : (
                  <MultiLineText
                    text={text}
                    fontSize={textFontSize}
                    color={textColor}
                    x={textPosition.x}
                    y={textPosition.y}
                    width={ORIGINAL_WIDTH}
                    fontFamily={textFont}
                    setTextPosition={setTextPosition}
                    isInterviewStyle={isInterviewStyle}
                  />
                )}

                {isInterviewStyle && sourceText && (
                  <Text
                    text={sourceText}
                    fontSize={sourceFontSize}
                    fill={sourceColor}
                    x={sourcePosition.x + (ORIGINAL_WIDTH / 2)}
                    y={sourcePosition.y}
                    align="center"
                    offsetX={measureWidth(sourceText, sourceFont, sourceFontSize) / 2}
                    fontFamily={sourceFont}
                    lineHeight={getSpacingFactor(sourceFont, 1)}
                    draggable={true}
                    onClick={() => setSelectedText('source')}
                    onTap={() => setSelectedText('source')}
                    onDragEnd={(e) => {
                      const newX = e.target.x() - (ORIGINAL_WIDTH / 2);
                      const newY = e.target.y();
                      setSourcePosition({ x: newX, y: newY });
                    }}
                  />
                )}
              </>
            )}

            {/* Background template */}
            {background && (
              <KonvaImage 
                image={background} 
                width={ORIGINAL_WIDTH}
                height={ORIGINAL_HEIGHT}
                listening={false} 
              />
            )}
            
            {/* Loghi */}
            {[...logos].reverse().map((logo) => isCircle(logo) ? (
              <CircleLogo
                key={logo.id}
                item={logo}
                updateItemPosition={updateItemPosition}
                setLogos={setLogos}
                isSelected={selectedLogo === logo.id}
                onSelect={handleSelectLogo}
                showSelection={showSelection}
              />
            ) : (
              <LogoImage
                key={logo.id}
                logo={logo}
                updateItemPosition={updateItemPosition}
                setLogos={setLogos}
                isSelected={selectedLogo === logo.id}
                onSelect={handleSelectLogo}
                showSelection={showSelection}
              />
            ))}
            
            {/* Testo sopra le immagini */}
            {textAboveImages && (
              <>
                <Text
                  text={title}
                  fontSize={titleFontSize}
                  fill={titleColor}
                  x={titlePosition.x + (ORIGINAL_WIDTH / 2)}
                  y={titlePosition.y}
                  align="center"
                  offsetX={measureWidth(title, titleFont, titleFontSize) / 2}
                  fontFamily={titleFont}
                  lineHeight={getSpacingFactor(titleFont, 1)}
                  draggable={true}
                  onDragEnd={(e) => {
                    const newX = e.target.x() - (ORIGINAL_WIDTH / 2);
                    const newY = e.target.y();
                    setTitlePosition({ x: newX, y: newY });
                  }}
                />

                {(richText && richText.length > 0) ? (
                  <RichTextGroup
                    lines={richText}
                    x={textPosition.x}
                    y={textPosition.y}
                    fontFamily={textFont}
                    fontSize={textFontSize}
                    defaultColor={textColor}
                    textScale={textScale}
                    ORIGINAL_WIDTH={ORIGINAL_WIDTH}
                    measureWidth={measureWidth}
                    setTextPosition={setTextPosition}
                    highlightColor={highlightColor}
                    isInterviewStyle={isInterviewStyle}
                  />
                ) : (
                  <Text
                    text={text}
                    fontSize={textFontSize}
                    fill={textColor}
                    x={textPosition.x + (ORIGINAL_WIDTH / 2)}
                    y={textPosition.y}
                    align="center"
                    offsetX={measureWidth(text, textFont, textFontSize) / 2}
                    fontFamily={textFont}
                    lineHeight={getSpacingFactor(textFont, 1)}
                    draggable={true}
                    onDragEnd={(e) => {
                      const newX = e.target.x() - (ORIGINAL_WIDTH / 2);
                      const newY = e.target.y();
                      setTextPosition({ x: newX, y: newY });
                    }}
                  />
                )}

                {isInterviewStyle && sourceText && (
                  <Text
                    text={sourceText}
                    fontSize={sourceFontSize}
                    fill={sourceColor}
                    x={sourcePosition.x + (ORIGINAL_WIDTH / 2)}
                    y={sourcePosition.y}
                    align="center"
                    offsetX={measureWidth(sourceText, sourceFont, sourceFontSize) / 2}
                    fontFamily={sourceFont}
                    lineHeight={getSpacingFactor(sourceFont, 1)}
                    draggable={true}
                    onClick={() => setSelectedText('source')}
                    onTap={() => setSelectedText('source')}
                    onDragEnd={(e) => {
                      const newX = e.target.x() - (ORIGINAL_WIDTH / 2);
                      const newY = e.target.y();
                      setSourcePosition({ x: newX, y: newY });
                    }}
                  />
                )}
              </>
            )}

          </Layer>
        </Stage>
      </div>
    </div>
  );
}

export default memo(CanvasNews);