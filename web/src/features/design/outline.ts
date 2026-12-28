/* Where an outline of an element is drawn: round what is seen of it (frame/visible.ts). Pins,
   numbers, names and sizes stay with the whole element. */
import type { Rect } from '../../../frame/protocol.js';
import { isRect } from '../../../frame/shapes.js';
import type { SeenRect } from '../../../frame/visible.js';

/** Undefined for an element of which nothing is seen. */
export function outlineOf(r: SeenRect): Rect | undefined {
  const seen = r.seen && isRect(r.seen) ? r.seen : r;
  return seen.w > 0 && seen.h > 0 ? seen : undefined;
}

/** A rect's place on a picture drawn at `scale`. */
export const placedAt = (r: Rect, scale: number) => ({
  left: r.x * scale,
  top: r.y * scale,
  width: r.w * scale,
  height: r.h * scale,
});
