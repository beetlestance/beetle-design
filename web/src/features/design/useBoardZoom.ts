/* The zoom of a design's live boards: a pinch or Ctrl/⌘ + wheel as over screenshots (10 to 800 %,
   around the pointer, panning by scrolling), and Fit, Width and 1:1, which end a free zoom. */
import { useState } from 'react';
import type { KeyMap } from '../review/useReviewKeys.js';
import { useStageZoom, zoomKeys, type Boards } from '../review/useStageZoom.js';
import type { Size } from '../review/useViewPrefs.js';

/** Review, Compare and Compare with design: the pages on the stage. */
export const STAGE_BOARDS: Boards = { stage: '.dz-stage', boxes: '.dz-fw' };

/** A free zoom is not kept for another `id`; Fit, Width or 1:1 is, while the screen stays. */
export function useBoardZoom(id: string, boards: Boards = STAGE_BOARDS, enabled = true) {
  const zoom = useStageZoom(id, enabled, boards);
  const [size, setSize] = useState<Size>('fit');
  const choose = (next: Size) => {
    zoom.reset();
    setSize(next);
  };
  const keys: KeyMap = zoomKeys(zoom, choose);
  /** The scale to draw at, given what Fit and Width come to. */
  const scaleOf = (fit: { scale: number; wide: number }) =>
    zoom.zoom ?? { fit: fit.scale, width: fit.wide, actual: 1 }[size];
  /** Boards can be larger than the stage: it scrolls. */
  const panned = zoom.zoom !== undefined || size !== 'fit';
  const { zoom: free, shown, step, rootRef } = zoom;
  /** `shown` is the scale the first board is really drawn at. */
  return { free, shown, size, choose, keys, step, rootRef, scaleOf, panned };
}

export type BoardZoom = ReturnType<typeof useBoardZoom>;
