/* The magnifier's arithmetic (viewer plan: hold ⌥ over a thumbnail, or press z, for an
   actual-size loupe). Pure, so it is tested without a browser. */
import type { Frame } from '../useViewPrefs.js';

export interface Size {
  width: number;
  height: number;
}
export interface Point {
  x: number;
  y: number;
}
export type Rect = Point & Size;

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** The image pixel under `at` (relative to the tile). The tile draws the image from the top,
    centred across: covering the tile when cropped, inside it when whole. */
export function imagePoint(frame: Frame, tile: Size, image: Size, at: Point): Point {
  const fit = frame === 'crop' ? Math.max : Math.min;
  const scale = fit(tile.width / image.width, tile.height / image.height);
  if (!(scale > 0)) return { x: image.width / 2, y: 0 };
  const left = (tile.width - image.width * scale) / 2;
  return {
    x: clamp((at.x - left) / scale, 0, image.width),
    y: clamp(at.y / scale, 0, image.height),
  };
}

/** Where the image sits inside the loupe so `point` is at its centre, never showing past the
    image's edges; an image smaller than the loupe is centred. */
export function loupeOffset(point: Point, image: Size, box: Size): Point {
  const axis = (p: number, size: number, room: number) =>
    size <= room ? (room - size) / 2 : clamp(room / 2 - p, room - size, 0);
  return { x: axis(point.x, image.width, box.width), y: axis(point.y, image.height, box.height) };
}

/** The room inside the loupe's 6 px frame (340 × 217 with it), never more than about half the
    window. */
export function loupeSize(win: Size): Size {
  return { width: Math.round(Math.min(328, win.width * 0.45)), height: Math.round(Math.min(205, win.height * 0.6)) };
}

/** Where the loupe goes: beside the tile, on the right when it fits, else on the left, inside
    the window; so it never covers the tile being read. */
export function placeLoupe(tile: Rect, box: Size, win: Size, gap = 16): Point {
  const right = tile.x + tile.width + gap;
  const x = right + box.width <= win.width - gap ? right : Math.max(gap, tile.x - gap - box.width);
  const y = clamp(tile.y, gap, Math.max(gap, win.height - box.height - gap));
  return { x, y };
}
