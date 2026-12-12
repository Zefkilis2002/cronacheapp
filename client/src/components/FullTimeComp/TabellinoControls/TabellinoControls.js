import { exportStage } from '../../../utils/exportStage';
// TabellinoControls.js - Versione migliorata per immagini complete

import React, { useState, useRef } from 'react';
import config from '../../../config';
import { applyAcrSportFilterToSrc, applyUpscaleFilterToSrc } from '../../../filters/acrSport';
import InstagramImport from '../../ui/InstagramImport';
import { saveImage } from '../../../utils/saveImage';
import LogoFetcher from '../LogoFetcher/LogoFetcher';
import './TabellinoControls.css';
import { retireObjectUrl } from '../../../utils/objectUrls';

function TabellinoControls({
  stageRef,
  borderRef,
  selectedTabellino,
  setSelectedTabellino,
  instagramLink,
  setInstagramLink,
  setInstagramImage,
  score1,
  setScore1,
  score2,
  setScore2,
  isPenaltyMatch,
  setIsPenaltyMatch,
  penaltiesScore1,
  setPenaltiesScore1,
  penaltiesScore2,
  setPenaltiesScore2,
  setUserImage,
  competitionLogo,
  setCompetitionLogo
}) {

  const [showCompetitionFetcher, setShowCompetitionFetcher] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [imageQualityInfo, setImageQualityInfo] = useState(null);
  // Stato filtro RAW
  const [isFiltering, setIsFiltering] = useState(false);
  const [filterApplied, setFilterApplied] = useState(false);
  const originalUserImageRef = useRef(null);
  const originalInstagramImageRef = useRef(null);
  const filteredUrlRef = useRef(null);
  const currentSourceRef = useRef(null); // 'instagram' | 'user'

  // Immagine dell'utente: file caricato o screenshot incollato nel campo Instagram.
  const applyUserImage = (imageUrl) => {
    originalUserImageRef.current = imageUrl;
    currentSourceRef.current = 'user';
    setFilterApplied(false);
    if (filteredUrlRef.current) { retireObjectUrl(filteredUrlRef.current); filteredUrlRef.current = null; }

    const img = new Image();
    img.onload = () => {
      setImageQualityInfo({
        width: img.width,
        height: img.height,
        source: 'upload',
        aspectRatio: (img.width / img.height).toFixed(2)
      });
    };
    img.src = imageUrl;

    setInstagramImage(null);
    setUserImage(imageUrl);
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => applyUserImage(ev.target.result);
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Funzione migliorata per il download che preserva l'aspect ratio
  const downloadImage = async () => {
    const stage = stageRef.current;
    if (!stage) {
      alert('Stage non disponibile.');
      return;
    }

    try {
      const uri = exportStage(stage, { width: 1440, height: 1800, hiddenNodes: [borderRef?.current] });
      await saveImage(uri, `tabellino_${Date.now()}.jpg`);

    } catch (error) {
      console.error('Errore durante il download:', error);
      alert('Errore durante il download dell\'immagine.');
    }
  };

  // Le immagini del CDN Instagram passano sempre dal proxy del server
  // (hotlink protection + CORS sul canvas).
  const toProxyUrl = (url) => `${config.API_BASE_URL}/proxy-image?url=${encodeURIComponent(url)}`;


  // Carica una singola slide (scelta dall'utente o unica del post)
  const selectCarouselImage = async (slide) => {
    const imageUrl = typeof slide === 'string' ? slide : slide?.url;
    if (!imageUrl) return;

    try {
      // Misura l'immagine passando dal proxy (il CDN Instagram blocca l'hotlink)
      const imageInfo = await getImageInfo(toProxyUrl(imageUrl));
      if (imageInfo.error) {
        throw new Error('Immagine non accessibile');
      }

      // Memorizza l'originale e la sorgente
      originalInstagramImageRef.current = imageUrl;
      currentSourceRef.current = 'instagram';
      setFilterApplied(false);
      if (filteredUrlRef.current) { retireObjectUrl(filteredUrlRef.current); filteredUrlRef.current = null; }

      setImageQualityInfo({
        width: imageInfo.width,
        height: imageInfo.height,
        source: 'instagram',
        aspectRatio: imageInfo.aspectRatio,
        quality: 'original',
        isCarousel: typeof slide === 'object' && slide.totalSlides > 1,
        totalImages: typeof slide === 'object' ? slide.totalSlides : undefined,
        slide: typeof slide === 'object' ? slide.slide : undefined
      });

      // Pulisci l'immagine utente precedente per evitare sovrapposizioni
      setUserImage(null);
      setInstagramImage(imageUrl);
      setErrorMessage('');

    } catch (error) {
      console.error("Errore nel caricamento dell'immagine:", error);
      setErrorMessage("Errore nel caricamento della slide selezionata. Prova con un'altra.");
    }
  };


  // Funzione per ottenere informazioni dettagliate sull'immagine
  const getImageInfo = (imageUrl) => {
    return new Promise((resolve) => {
      const img = new Image();

      img.onload = () => {
        resolve({
          width: img.width,
          height: img.height,
          aspectRatio: (img.width / img.height).toFixed(2),
          resolution: img.width * img.height,
          url: imageUrl,
          error: false
        });
      };

      img.onerror = () => {
        resolve({
          width: 0,
          height: 0,
          aspectRatio: 0,
          resolution: 0,
          url: imageUrl,
          error: true
        });
      };

      img.src = imageUrl;
    });
  };


  // Applica filtro RAW allo sfondo attivo (instagram > upload)
  const applyRawFilter = async () => {
    const srcType = currentSourceRef.current;
    let srcUrl = null;
    if (srcType === 'instagram' && originalInstagramImageRef.current) {
      // usa lo stesso proxy del Canvas per garantire CORS
      srcUrl = `${config.API_BASE_URL}/proxy-image?url=${encodeURIComponent(originalInstagramImageRef.current)}`;
    } else if (srcType === 'user' && originalUserImageRef.current) {
      srcUrl = originalUserImageRef.current;
    } else {
      alert('Nessuna immagine da filtrare.');
      return;
    }
    setIsFiltering(true);
    try {
      const { url } = await applyAcrSportFilterToSrc(srcUrl);
      // il blob precedente resta disponibile per «annulla»
      if (filteredUrlRef.current) { retireObjectUrl(filteredUrlRef.current); }
      filteredUrlRef.current = url;
      // Per Instagram sposta il risultato su userImage e svuota instagramImage (il Canvas usa il proxy su instagramImage)
      if (srcType === 'instagram') {
        setInstagramImage(null);
        setUserImage(url);
      } else {
        setUserImage(url);
      }
      setFilterApplied(true);
    } catch (err) {
      console.error('Errore filtro RAW:', err);
      alert('Errore durante l’applicazione del filtro RAW: ' + (err.message || err));
    } finally {
      setIsFiltering(false);
    }
  };

  // Applica filtro HD Upscale
  const applyUpscale = async () => {
    const srcType = currentSourceRef.current;
    let srcUrl = null;
    if (srcType === 'instagram' && originalInstagramImageRef.current) {
      srcUrl = `${config.API_BASE_URL}/proxy-image?url=${encodeURIComponent(originalInstagramImageRef.current)}`;
    } else if (srcType === 'user' && originalUserImageRef.current) {
      srcUrl = originalUserImageRef.current;
    } else {
      alert('Nessuna immagine da migliorare.');
      return;
    }
    setIsFiltering(true);
    try {
      const { url } = await applyUpscaleFilterToSrc(srcUrl);
      if (filteredUrlRef.current) { retireObjectUrl(filteredUrlRef.current); }
      filteredUrlRef.current = url;

      if (srcType === 'instagram') {
        setInstagramImage(null);
        setUserImage(url);
      } else {
        setUserImage(url);
      }
      setFilterApplied(true);
    } catch (err) {
      console.error('Errore Upscale:', err);
      alert('Errore durante il miglioramento HD.');
    } finally {
      setIsFiltering(false);
    }
  };

  // Rimuovi filtro e ripristina la sorgente originale
  const removeRawFilter = () => {
    // Archivia il blob filtrato (revoca differita)
    if (filteredUrlRef.current) {
      retireObjectUrl(filteredUrlRef.current);
      filteredUrlRef.current = null;
    }
    setFilterApplied(false);
    const srcType = currentSourceRef.current;
    if (srcType === 'instagram' && originalInstagramImageRef.current) {
      setUserImage(null);
      setInstagramImage(originalInstagramImageRef.current);
    } else if (srcType === 'user' && originalUserImageRef.current) {
      setUserImage(originalUserImageRef.current);
    }
    // Non azzerare currentSourceRef — mantieni il tracciamento della sorgente
  };


  return (
    <div className="controls-top ce-panel">

      {/* Selettore tabellino */}
      <h3><label htmlFor="tabellinoSelect">Scegli Tabellino:</label></h3>
      <select
        id="tabellinoSelect"
        value={selectedTabellino}
        onChange={(e) => setSelectedTabellino(e.target.value)}
      >
        <option value="superleague.png">Superleague</option>
        <option value="nationsleague.png">Nations League</option>
        <option value="europaleague.png">Europa League</option>
        <option value="conferenceleague.png">Conference League</option>
        <option value="championsleague.png">Champions League</option>
        <option value="greekcup.png">Greek Cup</option>
        <option value="worldcup.png">World Cup</option>
        <option value="youthleague.png">Youth League</option>
        <option value="superleague2.png">Superleague 2</option>
        <option value="friendly.png">Friendly</option>
        <option value="worldcup2014.png">World Cup 2014</option>
        <option value="euro2004.png">Euro 2004</option>
        <option value="general.png">Generale (logo competizione)</option>
      </select>

      {/* Logo competizione: disponibile solo per il tabellino "Generale".
          Il logo scelto si posiziona automaticamente al centro del tabellino. */}
      {selectedTabellino === 'general.png' && (
        <div className="competition-logo-section">
          <h3><label>Logo Competizione:</label></h3>
          <div className="competition-logo-actions">
            <button
              className="upload-logo ce-btn"
              onClick={() => setShowCompetitionFetcher(true)}
            >
              Cerca Web
            </button>
            <button
              className="upload-logo ce-btn"
              onClick={() => document.getElementById('competitionLogoUpload').click()}
            >
              Carica Logo
            </button>
            {competitionLogo && (
              <button
                className="upload-logo ce-btn ce-btn--danger"
                onClick={() => setCompetitionLogo(null)}
              >
                Rimuovi
              </button>
            )}
            <input
              type="file"
              id="competitionLogoUpload"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (ev) => setCompetitionLogo(ev.target.result);
                reader.readAsDataURL(file);
              }}
              style={{ display: 'none' }}
            />
          </div>
          {showCompetitionFetcher && (
            <LogoFetcher
              searchMode="competition"
              onLogoSelect={setCompetitionLogo}
              onClose={() => setShowCompetitionFetcher(false)}
            />
          )}
        </div>
      )}

      {/* Caricamento immagine */}
      <h3>Carica sfondo:</h3>

      <InstagramImport
        label="Link Instagram (post, reel o storia)"
        output="url"
        value={instagramLink}
        onChange={setInstagramLink}
        onImage={(url, slide) => selectCarouselImage(slide || url)}
        onPasteImage={applyUserImage}
      />

      {/* Pulsanti azioni */}
      <div className="action-buttons-row">
        <button
          className="customFileUpload"
          onClick={() => document.getElementById('fileUpload').click()}
        >
          File
        </button>

        <input
          id="fileUpload"
          type="file"
          accept="image/*"
          onChange={handleImageUpload}
          style={{ display: 'none' }}
        />


        {/* Nuovi pulsanti filtro */}
        {/* Toggle Button Filtro */}
        <button
          className={filterApplied ? "customFileUpload" : "instagramButton"}
          onClick={filterApplied ? removeRawFilter : applyRawFilter}
          disabled={isFiltering || (!originalUserImageRef.current && !originalInstagramImageRef.current)}
          title={filterApplied ? "Rimuovi il filtro e ripristina l'immagine originale" : "Applica il filtro Camera Raw allo sfondo corrente"}
        >
          {isFiltering ? '...' : (filterApplied ? '❌ Filtro' : 'Filtro')}
        </button>

        <button
          className="instagramButton"
          onClick={applyUpscale}
          disabled={isFiltering || (!originalUserImageRef.current && !originalInstagramImageRef.current)}
          title="Raddoppia la risoluzione e applica nitidezza"
        >
          {isFiltering ? '...' : 'Upscale'}
        </button>
      </div>

      {/* Informazioni qualità immagine */}
      {imageQualityInfo && (
        <div className="image-quality-info ce-alert ok">
          <div><strong>Dimensioni:</strong> {imageQualityInfo.width}x{imageQualityInfo.height}</div>
          <div><strong>Aspect Ratio:</strong> {imageQualityInfo.aspectRatio}</div>
          <div><strong>Sorgente:</strong> {imageQualityInfo.source}</div>
          {imageQualityInfo.quality && (
            <div><strong>Qualità:</strong> {imageQualityInfo.quality}</div>
          )}
          {imageQualityInfo.isCarousel && (
            <div><strong>Carosello:</strong> {imageQualityInfo.totalImages} immagini</div>
          )}
        </div>
      )}

      {/* Messaggio di errore */}
      {errorMessage && (
        <div className="error-message ce-alert error" role="alert">
          {errorMessage}
        </div>
      )}


      {/* Controlli risultato */}
      <div className="result-inputs">
        <div className="scores-row">
          <div className="result-group">
            <label htmlFor="resultTeam1">Score 1:</label>
            <input
              id="resultTeam1"
              type="number"
              value={score1}
              onChange={(e) => setScore1(Number(e.target.value))}
            />
          </div>

          <div className="result-group">
            <label htmlFor="resultTeam2">Score 2:</label>
            <input
              id="resultTeam2"
              type="number"
              value={score2}
              onChange={(e) => setScore2(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="penalty-box">
          <label className="ce-check">
            <input
              type="checkbox"
              checked={isPenaltyMatch}
              onChange={(e) => setIsPenaltyMatch && setIsPenaltyMatch(e.target.checked)}
            />
            Partita terminata ai rigori?
          </label>
          {isPenaltyMatch && (
            <div className="penalty-row">
              <div className="ce-field">
                <label htmlFor="penalty1Input" className="ce-label">Rigori Sq. 1:</label>
                <input
                  id="penalty1Input"
                  type="number"
                  value={penaltiesScore1}
                  onChange={(e) => setPenaltiesScore1 && setPenaltiesScore1(Number(e.target.value))}
                />
              </div>
              <div className="ce-field">
                <label htmlFor="penalty2Input" className="ce-label">Rigori Sq. 2:</label>
                <input
                  id="penalty2Input"
                  type="number"
                  value={penaltiesScore2}
                  onChange={(e) => setPenaltiesScore2 && setPenaltiesScore2(Number(e.target.value))}
                />
              </div>
            </div>
          )}
        </div>

        <button className="download-button ce-btn ce-btn--primary" onClick={downloadImage}>
          Download
        </button>
      </div>
    </div>
  );
}

export default TabellinoControls;