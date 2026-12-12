import React, { useRef } from 'react';
import { applyAcrSportFilterToSrc, applyUpscaleFilterToSrc } from '../../filters/acrSport';
import { retireObjectUrl } from '../../utils/objectUrls';
import InstagramImport from '../ui/InstagramImport';

const ImageControl = ({
    userImage,
    setUserImage,
    filterApplied,
    setFilterApplied,
    isLoading,
    setIsLoading,
    handleDownload
}) => {
    const fileInputRef = useRef(null);
    const originalImageRef = useRef(null);

    const handleImageUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (ev) => {
            const imageUrl = ev.target.result;
            originalImageRef.current = imageUrl; // Store original
            setUserImage(imageUrl);
            setFilterApplied(false);
        };
        reader.readAsDataURL(file);
    };

    const applyFilter = async () => {
        if (!originalImageRef.current) return;
        setIsLoading(true);
        try {
            const { url } = await applyAcrSportFilterToSrc(originalImageRef.current);
            setUserImage(url);
            setFilterApplied(true);
        } catch (error) {
            console.error('Error applying filter:', error);
            alert('Errore Filtro: ' + (error.message || error));
        } finally {
            setIsLoading(false);
        }
    };

    const removeFilter = () => {
        if (originalImageRef.current) {
            // Archivia il blob filtrato (revoca differita)
            if (userImage && userImage.startsWith('blob:')) {
                retireObjectUrl(userImage);
            }
            setUserImage(originalImageRef.current);
            setFilterApplied(false);
        }
    };

    const applyUpscale = async () => {
        // Determine source (current userImage might be filtered or original)
        // Generally upscale works better on original or needs to be careful. 
        // For simplicity, let's upscale the *current* image or original? 
        // Reference implementation in TabellinoControls upscales the *original* usually or current source.
        // Let's upscale originalImageRef to avoid double filtering issues, or user preference.
        const src = originalImageRef.current || userImage;
        if (!src) return;

        setIsLoading(true);
        try {
            const { url } = await applyUpscaleFilterToSrc(src);
            // Aggiorna l'originale con la versione upscalata per coerenza con filtri successivi
            originalImageRef.current = url;
            setUserImage(url);
            setFilterApplied(false); // Reset filter state since the base image changed
        } catch (error) {
            console.error('Error upscaling:', error);
            alert('Errore Upscale: ' + (error.message || error));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="image-control">

            <div className="image-control-buttons">
                <input
                    type="file"
                    ref={fileInputRef}
                    style={{ display: 'none' }}
                    accept="image/*"
                    onChange={handleImageUpload}
                />

                <button
                    onClick={() => fileInputRef.current.click()}
                    disabled={isLoading}
                    className="neon-button"
                >
                    File
                </button>

                <button
                    onClick={filterApplied ? removeFilter : applyFilter}
                    disabled={!userImage || isLoading}
                    className={`neon-button ${filterApplied ? 'neon-button--danger' : ''}`}
                >
                    {filterApplied ? 'Reset' : 'Filtro'}
                </button>

                <button
                    onClick={applyUpscale}
                    disabled={!userImage || isLoading}
                    className="neon-button"
                >
                    Upscale
                </button>

                <button
                    onClick={handleDownload}
                    className="neon-button neon-button--primary download-btn"
                >
                    Download
                </button>
            </div>

            <div className="image-control-instagram">
                <InstagramImport
                    label="Foto da Instagram"
                    disabled={isLoading}
                    onImage={(image) => {
                        originalImageRef.current = image;
                        setUserImage(image);
                        setFilterApplied(false);
                    }}
                />
            </div>

            {isLoading && (
                <p className="ce-hint" role="status">
                    Elaborazione immagine in corso...
                </p>
            )}
        </div>
    );
};

export default ImageControl;
