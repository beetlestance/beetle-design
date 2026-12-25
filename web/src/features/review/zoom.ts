/* Artboard zoom (Review): pure maths. A free zoom is a factor of each screenshot's own pixels,
   from 10 % to 800 %, kept around the point under the pointer. Matrix steps through its
   thumbnail sizes instead (matrix/scale.ts). */

export const ZOOM_MIN = 0.1;
export const ZOOM_MAX = 8;
/** The factors + and − step through. */
export const ZOOM_STEPS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8] as const;

/** One wheel event moves the zoom by at most this much delta, so a mouse notch is a step, not a jump. */
const MAX_DELTA = 50;
/** Wheel delta in lines or pages, as some browsers report a mouse wheel, in pixels. */
const LINE = 16;
const PAGE = 800;

export function clampZoom(k: number): number {
  if (!Number.isFinite(k)) return 1;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, k));
}

/** A wheel event's vertical delta in pixels, capped. */
export function wheelDelta(deltaY: number, deltaMode: number): number {
  const px = deltaMode === 1 ? deltaY * LINE : deltaMode === 2 ? deltaY * PAGE : deltaY;
  return Math.max(-MAX_DELTA, Math.min(MAX_DELTA, px));
}

/** The zoom after a pinch or Ctrl/⌘ wheel event: up (negative delta) zooms in. */
export function wheelZoom(k: number, delta: number): number {
  return clampZoom(k * Math.exp(-delta * 0.01));
}

/** The next step in (`dir` 1) or out (-1) from `k`, or the end. */
export function stepZoom(k: number, dir: 1 | -1): number {
  const near = 0.001;
  if (dir > 0) return ZOOM_STEPS.find((s) => s > k + near) ?? ZOOM_MAX;
  return [...ZOOM_STEPS].reverse().find((s) => s < k - near) ?? ZOOM_MIN;
}

/** "175%". */
export const zoomPercent = (k: number): string => `${Math.round(k * 100)} %`;

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The pointer and the point of the image under it, as a fraction of the image. */
export interface Anchor {
  x: number;
  y: number;
  fx: number;
  fy: number;
}

export function anchorOf(x: number, y: number, rect: Rect): Anchor {
  const frac = (v: number, size: number) => (size > 0 ? v / size : 0);
  return { x, y, fx: frac(x - rect.left, rect.width), fy: frac(y - rect.top, rect.height) };
}

/** How far to scroll so the anchored image point is under the pointer again, once the image
    has its new size (`rect`, on screen). */
export function anchorShift(anchor: Anchor, rect: Rect): { dx: number; dy: number } {
  return {
    dx: rect.left + anchor.fx * rect.width - anchor.x,
    dy: rect.top + anchor.fy * rect.height - anchor.y,
  };
}
