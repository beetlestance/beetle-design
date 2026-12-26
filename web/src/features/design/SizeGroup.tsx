/* The dock's Fit, Width and 1:1 for live boards, and the percentage they are drawn at. */
import { ZoomGroup } from '../../components/DockParts.js';
import { zoomPercent } from '../review/zoom.js';
import type { BoardZoom } from './useBoardZoom.js';

export function SizeGroup({ zoom, scale }: { zoom: BoardZoom; scale: number | undefined }) {
  return (
    <ZoomGroup
      size={zoom.size}
      free={zoom.free !== undefined}
      onPick={zoom.choose}
      percent={scale === undefined ? undefined : zoomPercent(scale)}
    />
  );
}
