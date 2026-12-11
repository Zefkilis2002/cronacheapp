// Barra comandi di FullTime: stessi comandi di sempre (logo 1, logo 2, logo
// competizione, immagine di sfondo, punteggi) sul componente comune.
import React from 'react';
import EditorToolbar, { KEYS, moveGroup } from '../../ui/EditorToolbar';

const Toolbar = ({
  moveLogo,
  resizeLogo,
  increaseImageSize,
  decreaseImageSize,
  setScore1Y,
  setScore2Y,
  showCompetition
}) => {
  const logo = (target, id, label, name) => ({
    ...moveGroup({ id, label, name, move: direction => moveLogo(target, direction), resize: type => resizeLogo(target, type) }),
    layout: 'row',
  });
  const moveScores = delta => {
    setScore1Y(prev => prev + delta);
    setScore2Y(prev => prev + delta);
  };

  const groups = [
    logo(1, 'logo1', 'Logo 1', 'Logo 1'),
    logo(2, 'logo2', 'Logo 2', 'Logo 2'),
    ...(showCompetition ? [logo('comp', 'logoC', 'Comp.', 'Logo competizione')] : []),
    {
      id: 'image', label: 'Img', layout: 'row', items: [
        { id: 'img-plus', icon: 'plus', title: 'Immagine: ingrandisci (Img+)', onClick: increaseImageSize, shortcut: KEYS.plus },
        { id: 'img-minus', icon: 'minus', title: 'Immagine: riduci (Img−)', onClick: decreaseImageSize, shortcut: KEYS.minus },
      ],
    },
    {
      id: 'score', label: 'Punteggi', layout: 'row', items: [
        { id: 'score-up', icon: 'up', title: 'Punteggi: sposta su (↑ Y)', onClick: () => moveScores(-2), shortcut: KEYS.shiftUp },
        { id: 'score-down', icon: 'down', title: 'Punteggi: sposta giù (↓ Y)', onClick: () => moveScores(2), shortcut: KEYS.shiftDown },
      ],
    },
  ];

  return <EditorToolbar label="Comandi del tabellino" groups={groups} />;
};

export default Toolbar;
