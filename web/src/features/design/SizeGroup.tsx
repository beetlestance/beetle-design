/* The dock's Fit, Width and 1:1 for live boards, and the percentage they are drawn at. */
import { Segment } from '../../components/Segment.js';
import { SIZE_CHOICES } from '../review/Dock.js';
import { zoomPercent } from '../review/zoom.js';
import type { BoardZoom } from './useBoardZoom.js';

export function SizeGroup({ zoom, scale }: { zoom: BoardZoom; scale: number | undefined }) {
  return (
    <>
      <Segment
        label="Size"
        tray
        choices={SIZE_CHOICES.map(([key, label, title, icon]) => ({
          key,
          label,
          title,
          ...(icon ? { icon } : { short: 'Actual' }),
          pressed: zoom.free === undefined && zoom.size === key,
          onPick: () => zoom.choose(key),
        }))}
      />
      {scale !== undefined && (
        <span className="dz-dim" role="status" aria-label={`Zoom ${zoomPercent(scale)}`}>
          {zoomPercent(scale)}
        </span>
      )}
    </>
  );
}
