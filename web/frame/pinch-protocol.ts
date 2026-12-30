import * as shape from './shapes.js';

/** A pinch over the page, which the frame cancelled: the viewer zooms its board instead. `x` and
    `y` are the pointer in the frame's own pixels. A `wheel` is a Ctrl/⌘ wheel event; a `gesture` is
    Safari's, `scale` being relative to its start.

    While the browser has magnified the page itself, a pinch out is left to it, or nothing could undo
    the magnification: the viewer says so with `magnified`, since a frame cannot see it. */
export type Pinched =
  | { bd: 1; type: 'wheel'; delta: number; mode: number; x: number; y: number }
  | { bd: 1; type: 'gesture'; start: boolean; scale: number; x: number; y: number }
  /** The pointer has moved since: the fingers have lifted. */
  | { bd: 1; type: 'freed'; x: number; y: number };

export type PinchToFrame =
  | { bd: 1; type: 'magnified'; on: boolean }
  /** A click the viewer took after a pinch, in the frame's own pixels. */
  | { bd: 1; type: 'tapped'; x: number; y: number };

export const PINCH_COMMANDS: Record<PinchToFrame['type'], shape.Shape> = {
  magnified: { on: (v) => typeof v === 'boolean' },
  tapped: { x: shape.isWithin, y: shape.isWithin },
};

export const isOfPinch = (message: { type: string }): message is PinchToFrame =>
  Object.hasOwn(PINCH_COMMANDS, message.type);

/** How far a pointer moves before it is a hand's doing, in pixels of the screen. */
export const NUDGE = 3;

/** Tells when the pointer moves on from a pinch: it stands still while the fingers are at it, and no
    event says that they lifted. */
export function movedOn(say: (at: MouseEvent) => void) {
  let from: { x: number; y: number } | undefined;
  return {
    pinched: ({ screenX: x, screenY: y }: { screenX: number; screenY: number }) => void (from = { x, y }),
    moved: (event: MouseEvent) => {
      if (!from || Math.hypot(event.screenX - from.x, event.screenY - from.y) <= NUDGE) return;
      from = undefined;
      say(event);
    },
  };
}

/** A pinch's wheel events come closer together than this, in ms. */
const SAME_PINCH = 250;

/** Says of each Ctrl/⌘ wheel event whether it is the browser's: a pinch out (or Ctrl + wheel) of a
    magnified page, and the rest of that pinch, so that the board does not move when it reaches 1. */
export function browsersWheel(magnified: () => boolean) {
  let until = -Infinity;
  return ({ ctrlKey, metaKey, deltaY }: { ctrlKey: boolean; metaKey: boolean; deltaY: number }): boolean => {
    if (deltaY < 0) until = -Infinity;
    if (!ctrlKey || metaKey || deltaY <= 0 || !(magnified() || performance.now() < until)) return false;
    until = performance.now() + SAME_PINCH;
    return true;
  };
}

/** Says of each of Safari's gesture events whether it is the browser's: from the first that pinches
    out while magnified to the gesture's end, so that the board does not move when it reaches 1. */
export function browsersGesture(magnified: () => boolean) {
  let theirs = false;
  return ({ type, scale }: { type: string; scale: number }): boolean => {
    if (type === 'gesturestart') theirs = false;
    else if (magnified() && scale < 1) theirs = true;
    return theirs;
  };
}
