/* Changed regions (comparison plan, Changed regions): thin numbered outlines over After where
   it differs from Before, in After's own proportions. A region's number opens Swipe at 1:1 on
   it. A box over most of the image says nothing, so none is drawn then; the status line says
   "most of the image differs" instead. */
import type { CSSProperties } from 'react';
import { tip } from '../../../components/HoverLabel.js';
import type { Regions } from './data.js';
import type { Box } from './Swipe.js';

/** The boxes worth drawing: none when the pair was refused or most of the image differs. */
export function drawnRegions(regions: Regions | undefined): Box[] {
  if (!regions || regions.outcome !== 'compared' || regions.mostDiffers) return [];
  return regions.regions;
}

/** --x is the box's left edge as a share of the picture, which keeps its number inside it. */
const place = (r: Box, size: { width: number; height: number }): CSSProperties => ({
  ['--x' as string]: (r.x / size.width) * 100,
  left: `${(r.x / size.width) * 100}%`,
  top: `${(r.y / size.height) * 100}%`,
  width: `${(r.width / size.width) * 100}%`,
  height: `${(r.height / size.height) * 100}%`,
});

/** Outlines in a layer over an image of `size`; with `onZoom`, each number is a button. */
export function RegionMarks(props: {
  regions: Box[];
  size: { width: number; height: number };
  onZoom?: ((region: Box) => void) | undefined;
}) {
  const { regions, size, onZoom } = props;
  if (regions.length === 0) return null;
  return (
    <div className="cmp-regions">
      {regions.map((r, i) => (
        <span key={`${r.x},${r.y}`} className="cmp-region" style={place(r, size)}>
          {onZoom ? (
            <button
              type="button"
              className="cmp-region-n"
              aria-label={`Region ${i + 1}: open it in Swipe at 1:1`}
              {...tip(`Region ${i + 1}: open it in Swipe at 1:1`)}
              onClick={() => onZoom(r)}
            >
              {i + 1}
            </button>
          ) : (
            <span className="cmp-region-n" aria-hidden="true">
              {i + 1}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}
