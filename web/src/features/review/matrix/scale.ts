/* Matrix scale (viewer plan): Fit, the default, fills the width, capped so a row stays under
   about a third of the window height; − and + step from the size on screen. */
import { SCALE_STEPS, type Scale } from '../useViewPrefs.js';
import { ROW_GAP, ROW_HEAD_WIDTH, type MatrixLayout } from './layout.js';

const MIN_TILE = SCALE_STEPS[0];
const MAX_TILE = SCALE_STEPS[SCALE_STEPS.length - 1] as (typeof SCALE_STEPS)[number];
/** The grid's left edge and room for a scrollbar on the right. */
const GUTTER = 32;

/** The thumbnail height that fills `width` with every column, capped by a third of `height`. */
export function fitTile(layout: MatrixLayout, width: number, height: number): number {
  const across = layout.columns.reduce((sum, c) => sum + c.aspect, 0);
  const fill = across > 0 ? (width - ROW_HEAD_WIDTH - GUTTER) / across : MAX_TILE;
  const cap = height / 3 - ROW_GAP;
  return Math.round(Math.max(MIN_TILE, Math.min(MAX_TILE, fill, cap)));
}

export const tileOf = (scale: Scale, fit: number): number => (scale === 'fit' ? fit : scale);

/** The next step smaller (`by` -1) or larger (+1) than `tile`, or the end step. */
export function stepFrom(tile: number, by: -1 | 1): Scale {
  const steps = [...SCALE_STEPS];
  if (by > 0) return steps.find((s) => s > tile) ?? MAX_TILE;
  return steps.reverse().find((s) => s < tile) ?? MIN_TILE;
}
