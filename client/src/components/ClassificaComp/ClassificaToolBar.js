import React from 'react';
import EditorToolbar, { KEYS } from '../ui/EditorToolbar';

const ClassificaToolBar = ({
    increaseImageSize,
    decreaseImageSize
}) => (
    <EditorToolbar
        label="Comandi della classifica"
        groups={[{
            id: 'image', label: 'Img', layout: 'row', items: [
                { id: 'img-plus', icon: 'plus', title: 'Immagine: ingrandisci (Img+)', onClick: increaseImageSize, shortcut: KEYS.plus },
                { id: 'img-minus', icon: 'minus', title: 'Immagine: riduci (Img−)', onClick: decreaseImageSize, shortcut: KEYS.minus },
            ],
        }]}
    />
);

export default ClassificaToolBar;
