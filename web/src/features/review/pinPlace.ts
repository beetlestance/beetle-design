/* Placing a comment pin from the keyboard (viewer accessibility plan, follow-up 3): Place pin in
   the comment box puts a point on the screenshot; arrow keys move it in screenshot pixels, Shift
   with an arrow by one pixel, Enter places it and Escape goes back to the comment box. Pure. */
import type { Pin } from './Composer.js';

/** One arrow press, and one with Shift for fine placing, in screenshot pixels. */
export const PIN_STEP = 10;
export const PIN_STEP_FINE = 1;

/** The largest coordinate a pin may have, as `review.json` allows. */
const MAX = 16_384;

export interface Extent {
  width: number;
  height: number;
}

const within = (v: number, size: number) => Math.min(MAX, Math.max(0, Math.min(size - 1, Math.round(v))));

/** A point kept on the image: whole pixels, from 0 to one less than its size. */
export const clampPin = (pin: Pin, shot: Extent): Pin => ({
  x: within(pin.x, shot.width),
  y: within(pin.y, shot.height),
});

/** Where the point starts: the pin already placed, or the middle of the first screen's height
    (a tall page's middle may be far below what is shown). */
export function startPoint(shot: Extent, pin?: Pin, density = 1): Pin {
  return clampPin(pin ?? { x: shot.width / 2, y: Math.min(shot.height, 900 * density) / 2 }, shot);
}

const DIRECTIONS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** The point after an arrow key, kept on the image; undefined for any other key. */
export function movePin(pin: Pin, key: string, shift: boolean, shot: Extent): Pin | undefined {
  const d = DIRECTIONS[key];
  if (!d) return undefined;
  const step = shift ? PIN_STEP_FINE : PIN_STEP;
  return clampPin({ x: pin.x + d[0] * step, y: pin.y + d[1] * step }, shot);
}

/** What a key does while the point is placed: move it, place it, or cancel. */
export type PlaceKey = { move: Pin } | { place: true } | { cancel: true } | undefined;

export function placeKey(pin: Pin, key: string, shift: boolean, shot: Extent): PlaceKey {
  if (key === 'Enter') return { place: true };
  if (key === 'Escape') return { cancel: true };
  const moved = movePin(pin, key, shift, shot);
  return moved && { move: moved };
}

/** The sentence said politely as the point moves. */
export const pointSentence = (pin: Pin) => `Pin at ${pin.x}, ${pin.y}`;

export const PLACE_HINT = `Arrow keys move ${PIN_STEP} px, Shift+arrows ${PIN_STEP_FINE} px, Enter places, Esc cancels`;
