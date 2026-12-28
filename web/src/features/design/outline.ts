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

/** What of a box drawn round or in an element is left on the sides where the element is cut off;
    undefined for nothing. A side that does not cut the element cuts nothing here. */
export function shadedOf(box: Rect, part: SeenRect): Rect | undefined {
  const seen = outlineOf(part);
  if (!seen || seen === part) return seen && box;
  // A pixel of rounding is no cut, as in frame/visible.ts.
  const x = seen.x > part.x + 1 ? Math.max(box.x, seen.x) : box.x;
  const y = seen.y > part.y + 1 ? Math.max(box.y, seen.y) : box.y;
  const right = seen.x + seen.w < part.x + part.w - 1 ? Math.min(box.x + box.w, seen.x + seen.w) : box.x + box.w;
  const bottom = seen.y + seen.h < part.y + part.h - 1 ? Math.min(box.y + box.h, seen.y + seen.h) : box.y + box.h;
  return right > x && bottom > y ? { x, y, w: right - x, h: bottom - y } : undefined;
}

/** A rect's place on a picture drawn at `scale`. */
export const placedAt = (r: Rect, scale: number) => ({
  left: r.x * scale,
  top: r.y * scale,
  width: r.w * scale,
  height: r.h * scale,
});
