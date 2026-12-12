import React from 'react';
import './NewsCreator.css';
import { NEWS_BACKGROUND_GROUPS, NEWS_FONT_GROUPS, NEWS_POST_TYPES } from '../../../config/newsStyles';

// Menu a gruppi: nome chiaro e uso del font o dello sfondo nell'etichetta.
const GroupedOptions = ({ groups }) => groups.map(group => (
  <optgroup key={group.label} label={group.label}>
    {group.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
  </optgroup>
));

// Un valore salvato che non è più in elenco resta visibile e selezionato.
const withCurrent = (groups, value) => (!value || groups.some(group => group.options.some(option => option.value === value))
  ? groups
  : [...groups, { label: 'Altro', options: [{ value, label: value }] }]);

function NewsCreator({
  title,
  setTitle,
  titleColor,
  setTitleColor,
  titleFont,
  setTitleFont,
  titleFontSize,
  setTitleFontSize,
  textColor,
  setTextColor,
  textFont,
  setTextFont,
  textFontSize,
  setTextFontSize,
  textContainerRef,
  handleTextChange,
  backgroundImage,
  handleBackgroundChange,
  textAboveImages,
  setTextAboveImages,
  downloadImage,
  html,
  highlightColor,
  setHighlightColor,
  sourceText,
  setSourceText,
  sourceFont,
  setSourceFont,
  sourceColor,
  setSourceColor,
  sourceFontSize,
  setSourceFontSize,
  setTitlePosition,
  setTextPosition,
  setSourcePosition,
  autoLayout = false,
  autoTextSize = true,
  onToggleAutoLayout = null,
  layoutFillsWidth = true,
  isInterviewStyle,
  isTransferStyle = false,
  logos = [],
  handleLogoUpload = null,
  removeLogo = null,
  onOpenLogoSearch = null,
  onApplyPostType = null,
  activePostType = null
}) {
  React.useEffect(() => {
    if (textContainerRef.current && textContainerRef.current.innerHTML !== html) {
      textContainerRef.current.innerHTML = html;
    }
  }, [html, textContainerRef]);

  return (
    <div className="news-controls">

      {onApplyPostType && (
        <>
          <div className="control-group">
            <h3 className="group-title">Tipo di post</h3>
            <p className="ce-hint post-type-hint">Imposta sfondo, font, colori e maiuscole del formato. Il testo resta e viene adattato alla larghezza.</p>
            <div className="post-type-carousel" role="group" aria-label="Tipo di post">
              {NEWS_POST_TYPES.map(type => (
                <button
                  key={type.id}
                  type="button"
                  className={`post-type-card ${activePostType === type.id ? 'is-active' : ''}`}
                  aria-pressed={activePostType === type.id}
                  onClick={() => onApplyPostType(type)}
                  title={`${type.name}: ${type.hint}`}
                >
                  <img src={type.thumb} alt="" loading="lazy" width="120" height="150" />
                  <span className="post-type-name">{type.name}</span>
                  <span className="post-type-desc">{type.hint}</span>
                </button>
              ))}
            </div>
          </div>
          <hr className="separator" />
        </>
      )}

      {/* Gruppo 1: Impostazioni Generali (Sfondo e Toggle) */}
      <div className="control-group">
        <h3 className="group-title">Impostazioni Generali</h3>
        <div className="row">
          <div>
            <label>Scegli lo sfondo:</label>
            <select
              className="sfondo-selector"
              aria-label="Sfondo"
              onChange={handleBackgroundChange}
              value={backgroundImage}
            >
              <GroupedOptions groups={withCurrent(NEWS_BACKGROUND_GROUPS, backgroundImage)} />
            </select>
          </div>
          <div className="layer-order-field">
            <label className="layer-order-title">Livelli — posizione del testo</label>
            <div className="layer-toggle" role="group" aria-label="Ordine dei livelli">
              <button
                type="button"
                className={`layer-toggle-btn ${textAboveImages ? 'is-active' : ''}`}
                aria-pressed={!!textAboveImages}
                onClick={() => setTextAboveImages(true)}
              >
                <span className="layer-toggle-stack" aria-hidden="true">
                  <span className="layer-chip layer-chip--text">Aa</span>
                  <span className="layer-chip layer-chip--img"></span>
                </span>
                <span className="layer-toggle-labels">
                  <span className="layer-toggle-main">Testo sopra</span>
                  <span className="layer-toggle-hint">davanti a immagini e loghi</span>
                </span>
              </button>
              <button
                type="button"
                className={`layer-toggle-btn ${!textAboveImages ? 'is-active' : ''}`}
                aria-pressed={!textAboveImages}
                onClick={() => setTextAboveImages(false)}
              >
                <span className="layer-toggle-stack" aria-hidden="true">
                  <span className="layer-chip layer-chip--img"></span>
                  <span className="layer-chip layer-chip--text">Aa</span>
                </span>
                <span className="layer-toggle-labels">
                  <span className="layer-toggle-main">Testo sotto</span>
                  <span className="layer-toggle-hint">dietro immagini e loghi</span>
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {isTransferStyle && (
        <>
          <hr className="separator" />
          <div className="control-group">
            <h3 className="group-title">⚽ Loghi Trasferimento (◄ ►)</h3>
            <p className="ce-hint" style={{ margin: '0 0 1rem 0' }}>
              Configura i 2 loghi posizionati ai lati del triangolino:
            </p>

            {/* Logo 1: Squadra di partenza */}
            <div style={{ background: 'rgba(255, 255, 255, 0.05)', border: '1px solid rgba(180, 255, 0, 0.2)', padding: '0.8rem', borderRadius: '8px', marginBottom: '0.8rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontWeight: '600', color: 'var(--ce-text)', fontSize: '0.9rem' }}>◄ Squadra di Partenza (Sinistra)</span>
                {logos?.some(l => l.id === 'transfer-logo-1') && (
                  <button
                    type="button"
                    className="clean-button clean-button--danger"
                    onClick={() => removeLogo && removeLogo('transfer-logo-1')}
                    
                  >
                    × Rimuovi
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleLogoUpload && handleLogoUpload(e, { id: 'transfer-logo-1', position: { x: 500, y: 1380 }, targetMaxDimension: 280, scale: { scaleX: 0.75, scaleY: 0.75 } })}
                  className="file-input"
                  id="transfer-logo-1-upload-nc"
                  style={{ display: 'none' }}
                />
                <label htmlFor="transfer-logo-1-upload-nc" className="clean-button" style={{ fontSize: '0.8rem', padding: '0.35rem 0.8rem', cursor: 'pointer', margin: 0 }}>
                  📁 Carica Logo
                </label>
                <button
                  type="button"
                  className="clean-button"
                  onClick={() => onOpenLogoSearch && onOpenLogoSearch({ id: 'transfer-logo-1', position: { x: 500, y: 1380 }, targetMaxDimension: 280, scale: { scaleX: 0.75, scaleY: 0.75 } })}
                  style={{ fontSize: '0.8rem', padding: '0.35rem 0.8rem', cursor: 'pointer' }}
                >
                  🌐 Cerca sul web
                </button>
                {logos?.find(l => l.id === 'transfer-logo-1') && (
                  <span style={{ fontSize: '0.8rem', color: 'var(--ce-accent)', marginLeft: 'auto' }}>✓ Inserito</span>
                )}
              </div>
            </div>

            {/* Logo 2: Squadra di arrivo */}
            <div style={{ background: 'rgba(255, 255, 255, 0.05)', border: '1px solid rgba(180, 255, 0, 0.2)', padding: '0.8rem', borderRadius: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontWeight: '600', color: 'var(--ce-text)', fontSize: '0.9rem' }}>► Squadra di Arrivo (Destra)</span>
                {logos?.some(l => l.id === 'transfer-logo-2') && (
                  <button
                    type="button"
                    className="clean-button clean-button--danger"
                    onClick={() => removeLogo && removeLogo('transfer-logo-2')}
                    
                  >
                    × Rimuovi
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleLogoUpload && handleLogoUpload(e, { id: 'transfer-logo-2', position: { x: 950, y: 1380 }, targetMaxDimension: 280, scale: { scaleX: 0.75, scaleY: 0.75 } })}
                  className="file-input"
                  id="transfer-logo-2-upload-nc"
                  style={{ display: 'none' }}
                />
                <label htmlFor="transfer-logo-2-upload-nc" className="clean-button" style={{ fontSize: '0.8rem', padding: '0.35rem 0.8rem', cursor: 'pointer', margin: 0 }}>
                  📁 Carica Logo
                </label>
                <button
                  type="button"
                  className="clean-button"
                  onClick={() => onOpenLogoSearch && onOpenLogoSearch({ id: 'transfer-logo-2', position: { x: 950, y: 1380 }, targetMaxDimension: 280, scale: { scaleX: 0.75, scaleY: 0.75 } })}
                  style={{ fontSize: '0.8rem', padding: '0.35rem 0.8rem', cursor: 'pointer' }}
                >
                  🌐 Cerca sul web
                </button>
                {logos?.find(l => l.id === 'transfer-logo-2') && (
                  <span style={{ fontSize: '0.8rem', color: 'var(--ce-accent)', marginLeft: 'auto' }}>✓ Inserito</span>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      <hr className="separator" />

      {/* Gruppo 2: Configurazione Titolo */}
      <div className="control-group">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(180, 255, 0, 0.3)', paddingBottom: '0.5rem', marginBottom: '0.2rem' }}>
          <h3 className="group-title" style={{ margin: 0, border: 'none', padding: 0 }}>Titolo</h3>
          {setTitlePosition && (
            <button
              type="button"
              className="clean-button"
              onClick={() => setTitlePosition(prev => ({ ...prev, x: 0 }))}
              title="Centra orizzontalmente"
              aria-label="Centra il titolo"
            >
              ↔ Centra
            </button>
          )}
        </div>
        <div className="full-width-item">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Inserisci il titolo qui..."
            aria-label="Titolo"
            className="title-input"
          />
        </div>
        <div className="row" style={{ marginTop: '1rem' }}>
          <div>
            <label>Font del titolo:</label>
            <select aria-label="Font del titolo" value={titleFont} onChange={(e) => setTitleFont(e.target.value)}>
              <GroupedOptions groups={withCurrent(NEWS_FONT_GROUPS.title, titleFont)} />
            </select>
          </div>
          <div>
            <label>Dimensione titolo:</label>
            <div className="font-size-control">
              <button
                type="button"
                className="clean-button font-size-btn"
                onClick={() => setTitleFontSize(prev => Math.max(10, (Number(prev) || 10) - 2))}
                aria-label="Riduci titolo"
              >-</button>
              <input
                type="number"
                min="10"
                max="500"
                value={titleFontSize || ''}
                aria-label="Dimensione titolo"
                onChange={(e) => setTitleFontSize(Number(e.target.value) || 0)}
                className="font-size-input"
              />
              <button
                type="button"
                className="clean-button font-size-btn"
                onClick={() => setTitleFontSize(prev => (Number(prev) || 10) + 2)}
                aria-label="Ingrandisci titolo"
              >+</button>
            </div>
          </div>
          <div>
            <label>Colore del titolo:</label>
            <div className="color-picker-wrapper">
              <input
                type="color"
                value={titleColor}
                aria-label="Colore del titolo"
                onChange={(e) => setTitleColor(e.target.value)}
              />
              <span className="color-value">{titleColor}</span>
            </div>
          </div>
        </div>
      </div>

      <hr className="separator" />

      {/* Gruppo 3: Configurazione Testo */}
      <div className="control-group">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(180, 255, 0, 0.3)', paddingBottom: '0.5rem', marginBottom: '0.2rem' }}>
          <h3 className="group-title" style={{ margin: 0, border: 'none', padding: 0 }}>Testo Principale</h3>
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            {onToggleAutoLayout && (
              <button
                type="button"
                className={`clean-button auto-layout-toggle ${autoLayout ? 'is-active' : ''}`}
                onClick={onToggleAutoLayout}
                aria-pressed={autoLayout}
                title={autoLayout && !autoTextSize
                  ? 'Torna alla dimensione automatica che riempie tutta la larghezza'
                  : 'Va a capo da solo e sceglie la dimensione che riempie tutta la larghezza'}
                aria-label="Impaginazione automatica del testo principale"
              >
                ⤢ Automatico{!autoLayout ? ' · no' : autoTextSize ? ' · sì' : ' · dimensione tua'}
              </button>
            )}
            {setTextPosition && (
              <button
                type="button"
                className="clean-button"
                onClick={() => setTextPosition(prev => ({ ...prev, x: 0 }))}
                title="Centra orizzontalmente"
                aria-label="Centra il testo principale"
              >
                ↔ Centra
              </button>
            )}
          </div>
        </div>

        {/* Editor Testo */}
        <div className="full-width-item">
          <div
            ref={textContainerRef}
            contentEditable
            role="textbox"
            aria-multiline="true"
            aria-label="Testo principale"
            onInput={handleTextChange}
            className="text-editor"
            placeholder="Scrivi qui il testo della notizia..."
          />
          {onToggleAutoLayout && (
            <p className="ce-hint auto-layout-hint" role="status">
              {!autoLayout
                ? 'Impaginazione manuale: vai a capo con Invio e regola la dimensione. Riaccendi «Automatico» per farlo fare all’editor.'
                : !autoTextSize
                  ? (layoutFillsWidth
                    ? 'Dimensione scelta da te con + e −: a capo e posizione si adattano da soli. Premi «⤢» per tornare alla dimensione automatica.'
                    : 'A questa dimensione una parola non entra in larghezza: riducila con −.')
                : layoutFillsWidth
                  ? 'Scrivi di seguito: a capo e dimensione si regolano da soli per riempire tutta la larghezza.'
                  : 'Testo lungo: per riempire tutta la larghezza accorcialo un po’.'}
            </p>
          )}
        </div>

        {/* Strumenti Formattazione Selezione */}
        <div className="selection-tools">
          <span className="tool-label">Formattazione Selezione:</span>
          <div className="tool-actions">
            <input
              type="color"
              onChange={(e) => {
                const color = e.target.value;
                const sel = document.getSelection();
                const editor = textContainerRef?.current;
                if (!sel || sel.rangeCount === 0 || !editor || !editor.contains(sel.anchorNode)) return;

                try {
                  document.execCommand('styleWithCSS', false, true);
                  document.execCommand('foreColor', false, color);
                } catch (_) {
                  try {
                    const range = sel.getRangeAt(0);
                    if (!range.collapsed) {
                      const span = document.createElement('span');
                      span.style.color = color;
                      range.surroundContents(span);
                    }
                  } catch (_) { }
                }
                if (typeof handleTextChange === 'function') handleTextChange();
              }}
              title="Cambia colore testo selezionato"
              className="mini-color-picker"
            />
            <button
              type="button"
              onClick={() => {
                const sel = document.getSelection();
                const editor = textContainerRef?.current;
                if (!sel || sel.rangeCount === 0 || !editor || !editor.contains(sel.anchorNode)) return;

                try {
                  document.execCommand('removeFormat');
                } catch (_) {
                  try {
                    const range = sel.getRangeAt(0);
                    if (!range.collapsed) {
                      const frag = range.cloneContents();
                      frag.querySelectorAll && frag.querySelectorAll('span').forEach(s => s.style && (s.style.color = ''));
                      range.deleteContents();
                      range.insertNode(frag);
                    }
                  } catch (_) { }
                }
                if (typeof handleTextChange === 'function') handleTextChange();
              }}
              className="clean-button"
              title="Rimuovi formattazione dalla selezione"
            >
              Pulisci Stile
            </button>
          </div>
        </div>

        {/* Font e Colore Generale Testo */}
        <div className="row" style={{ marginTop: '1rem' }}>
          <div>
            <label>Font del testo:</label>
            <select aria-label="Font del testo principale" value={textFont} onChange={(e) => setTextFont(e.target.value)}>
              <GroupedOptions groups={withCurrent(NEWS_FONT_GROUPS.text, textFont)} />
            </select>
          </div>
          <div>
            <label>Dimensione testo:</label>
            <div className="font-size-control">
              <button
                type="button"
                className="clean-button font-size-btn"
                onClick={() => setTextFontSize(prev => Math.max(10, (Number(prev) || 10) - 2))}
                aria-label="Riduci testo principale"
              >-</button>
              <input
                type="number"
                min="10"
                max="500"
                value={textFontSize || ''}
                aria-label="Dimensione testo principale"
                onChange={(e) => setTextFontSize(Number(e.target.value) || 0)}
                className="font-size-input"
              />
              <button
                type="button"
                className="clean-button font-size-btn"
                onClick={() => setTextFontSize(prev => (Number(prev) || 10) + 2)}
                aria-label="Ingrandisci testo principale"
              >+</button>
            </div>
          </div>
          <div>
            <label>Colore base testo:</label>
            <div className="color-picker-wrapper">
              <input
                type="color"
                value={textColor}
                aria-label="Colore del testo principale"
                onChange={(e) => setTextColor(e.target.value)}
              />
              <span className="color-value">{textColor}</span>
            </div>
          </div>
          <div>
            <label>Colore evidenziazione (*):</label>
            <div className="color-picker-wrapper">
              <input
                type="color"
                value={highlightColor}
                aria-label="Colore evidenziazione"
                onChange={(e) => setHighlightColor(e.target.value)}
              />
              <span className="color-value">{highlightColor}</span>
            </div>
          </div>
        </div>
      </div>

      <hr className="separator" />

      {isInterviewStyle && (
        <>
          <div className="control-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(180, 255, 0, 0.3)', paddingBottom: '0.5rem', marginBottom: '0.2rem' }}>
              <h3 className="group-title" style={{ margin: 0, border: 'none', padding: 0 }}>Fonte (Intervista)</h3>
              {setSourcePosition && (
                <button
                  type="button"
                  className="clean-button"
                  onClick={() => setSourcePosition(prev => ({ ...prev, x: 0 }))}
                  title="Centra orizzontalmente"
                  aria-label="Centra la fonte"
                >
                  ↔ Centra
                </button>
              )}
            </div>
            <div className="full-width-item">
              <input
                type="text"
                value={sourceText || ''}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder="Es: BERND LENO OLE.GR"
                aria-label="Fonte (intervista)"
                className="title-input"
              />
            </div>
            <div className="row" style={{ marginTop: '1rem' }}>
              <div>
                <label>Font della fonte:</label>
                <select aria-label="Font della fonte" value={sourceFont || 'Kenyan Coffee Regular'} onChange={(e) => setSourceFont(e.target.value)}>
                  <GroupedOptions groups={withCurrent(NEWS_FONT_GROUPS.source, sourceFont || 'Kenyan Coffee Regular')} />
                </select>
              </div>
              <div>
                <label>Dimensione fonte:</label>
                <div className="font-size-control">
                  <button
                    type="button"
                    className="clean-button font-size-btn"
                    onClick={() => setSourceFontSize(prev => Math.max(10, (Number(prev) || 10) - 2))}
                aria-label="Riduci fonte"
                  >-</button>
                  <input
                    type="number"
                    min="10"
                    max="500"
                    value={sourceFontSize || ''}
                aria-label="Dimensione fonte"
                    onChange={(e) => setSourceFontSize(Number(e.target.value) || 0)}
                    className="font-size-input"
                  />
                  <button
                    type="button"
                    className="clean-button font-size-btn"
                    onClick={() => setSourceFontSize(prev => (Number(prev) || 10) + 2)}
                aria-label="Ingrandisci fonte"
                  >+</button>
                </div>
              </div>
              <div>
                <label>Colore base fonte:</label>
                <div className="color-picker-wrapper">
                  <input
                    type="color"
                    value={sourceColor || '#ffffff'}
                    aria-label="Colore della fonte"
                    onChange={(e) => setSourceColor(e.target.value)}
                  />
                  <span className="color-value">{sourceColor || '#ffffff'}</span>
                </div>
              </div>
            </div>
          </div>
          <hr className="separator" />
        </>
      )}

      {/* Action Footer */}
      <div className="action-footer">
        <button className="modern-button download-btn" onClick={downloadImage}>
          Download
        </button>
      </div>
    </div>
  );
}

export default NewsCreator;
