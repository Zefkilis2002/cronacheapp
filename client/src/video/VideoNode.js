// Livello video nel canvas Konva: si comporta come una foto (sposta,
// ridimensiona, ruota, ordine dei livelli). Se il file manca mostra un
// segnaposto che invita a ricaricarlo.
import React, { memo } from 'react';
import { Group, Image as KonvaImage, Rect, Text } from 'react-konva';
import { useVideoEntry } from './videoRegistry';

export const videoNodeId = item => `video-${item.id}`;

function VideoNode({ item, isSelected = false, showSelection = true, onSelect = () => {}, onMove = () => {}, draggable = true, name = 'user-image' }) {
  const entry = useVideoEntry(item.mediaId);
  const width = item.displayWidth || 1080;
  const height = item.displayHeight || 1920;
  const selected = showSelection && isSelected;
  const common = {
    id: videoNodeId(item),
    x: item.position?.x || 0,
    y: item.position?.y || 0,
    scaleX: item.scale?.scaleX ?? 1,
    scaleY: item.scale?.scaleY ?? 1,
    rotation: item.rotation || 0,
    offsetX: width / 2,
    offsetY: height / 2,
    draggable,
    onClick: () => onSelect(item.id),
    onTap: () => onSelect(item.id),
    onDragEnd: event => onMove(item.id, { x: event.target.x(), y: event.target.y() }),
  };

  if (entry?.video && entry.status !== 'error') {
    return (
      <KonvaImage
        {...common}
        name={name}
        image={entry.video}
        width={width}
        height={height}
        stroke={selected ? '#b4ff00' : undefined}
        strokeWidth={selected ? 3 / Math.max(0.05, common.scaleX) : 0}
        shadowBlur={selected ? 10 : 0}
      />
    );
  }

  const fontSize = Math.max(28, Math.round(width / 16));
  const message = entry?.status === 'error'
    ? 'Video non leggibile in questo browser'
    : entry?.status === 'loading' || entry?.status === 'idle'
      ? 'Carico il video…'
      : 'Video mancante\nSelezionalo e premi «Ricarica video»';
  return (
    <Group {...common} name="video-placeholder">
      <Rect width={width} height={height} fill="#0b1220" stroke={selected ? '#b4ff00' : '#54e6cf'} strokeWidth={6 / Math.max(0.05, common.scaleX)} dash={[30, 18]} />
      <Text
        text={`▶\n${message}`}
        width={width}
        y={height / 2 - fontSize * 2}
        align="center"
        fontSize={fontSize}
        lineHeight={1.3}
        fill="#eef4fa"
        fontFamily="system-ui, sans-serif"
        listening={false}
      />
    </Group>
  );
}

export default memo(VideoNode);
