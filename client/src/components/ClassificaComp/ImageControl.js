import React, { useRef } from 'react';
import { LayerTools } from '../../filters/PhotoLayers';
import InstagramImport from '../ui/InstagramImport';

export default function ImageControl({ photo, handleDownload }) {
  const fileInput = useRef(null);
  return (
    <div className="image-control">
      <div className="image-control-buttons">
        <input type="file" ref={fileInput} hidden accept="image/*" onChange={event => {
          const file = event.target.files[0];
          if (file) photo.upload(URL.createObjectURL(file));
          event.target.value = '';
        }} />
        <button onClick={() => fileInput.current.click()} className="neon-button">File</button>
        <LayerTools photo={photo} buttonClass="neon-button" />
        <button onClick={handleDownload} className="neon-button neon-button--primary download-btn">Download</button>
      </div>
      <div className="image-control-instagram">
        <InstagramImport label="Foto da Instagram" onImage={photo.upload} />
      </div>
    </div>
  );
}
