/* Matrix scale (viewer plan): Fit, the default, fills the width, capped so a row stays under
   about a third of the window height; − and + step from the size on screen. */
import { SCALE_STEPS, type Scale } from '../useViewPrefs.js';
import { ROW_GAP, type Metrics, type MatrixLayout } from './layout.js';

const MIN_TILE = SCALE_STEPS[0];
const MAX_TILE = SCALE_STEPS[SCALE_STEPS.length - 1] as (typeof SCALE_STEPS)[number];
/** The grid's left edge and room for a scrollbar on the right. */
const GUTTER = 32;

/** Narrow: the least thumbnail height Fit uses, so the columns stay readable and scroll sideways
    rather than shrink; a phone-width window gets a taller one. */
const NARROW_MIN = 120;
const PHONE_MIN = 150;
const PHONE = 560;

/** The thumbnail height that fills `width` with every column, capped by a third of `height`. */
export function fitTile(layout: MatrixLayout, width: number, height: number, metrics: Metrics): number {
  const across = layout.columns.reduce((sum, c) => sum + c.aspect, 0);
  const fill = across > 0 ? (width - metrics.headWidth - GUTTER) / across : MAX_TILE;
  const cap = height / 3 - ROW_GAP;
  const tile = Math.min(MAX_TILE, fill, cap);
  if (metrics.caseLine === 0) return Math.round(Math.max(MIN_TILE, tile));
  return Math.round(Math.max(Math.min(width <= PHONE ? PHONE_MIN : NARROW_MIN, cap), tile));
}

export const tileOf = (scale: Scale, fit: number): number => (scale === 'fit' ? fit : scale);

/** The next step smaller (`by` -1) or larger (+1) than `tile`, or the end step. */
export function stepFrom(tile: number, by: -1 | 1): Scale {
  const steps = [...SCALE_STEPS];
  if (by > 0) return steps.find((s) => s > tile) ?? MAX_TILE;
  return steps.reverse().find((s) => s < tile) ?? MIN_TILE;
}

/* A pinch over the grid (or Ctrl/⌘ + wheel) steps through the same sizes as − and +: it gathers
   until it passes a threshold, then moves one step and starts gathering again, so a pinch never
   skips sizes. */

/** Wheel delta, in pixels, a pinch gathers for one step: one mouse wheel notch. */
export const PINCH_WHEEL = 50;
/** Safari's pinch scale, relative to the last step, that moves one step. */
export const PINCH_SCALE = 1.2;

export type PinchStep = -1 | 0 | 1;

/** Adds a wheel delta (negative is a pinch out, larger) to what the pinch has gathered. */
export function wheelStep(sum: number, delta: number): { sum: number; step: PinchStep } {
  const next = sum + delta;
  if (next <= -PINCH_WHEEL) return { sum: 0, step: 1 };
  if (next >= PINCH_WHEEL) return { sum: 0, step: -1 };
  return { sum: next, step: 0 };
}

/** Safari: the gesture's scale against the scale at the last step. */
export function gestureStep(base: number, scale: number): { base: number; step: PinchStep } {
  if (base <= 0 || !Number.isFinite(scale)) return { base: 1, step: 0 };
  if (scale / base >= PINCH_SCALE) return { base: scale, step: 1 };
  if (scale / base <= 1 / PINCH_SCALE) return { base: scale, step: -1 };
  return { base, step: 0 };
}
