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

/** The loupe with its frame: at most 560 × 420, and never more than about half the window. */
export function loupeSize(win: Size): Size {
  return { width: Math.round(Math.min(560, win.width * 0.45)), height: Math.round(Math.min(420, win.height * 0.6)) };
}

/** The frame's border in matrix.css. */
const FRAME = 6;

/** The room inside the frame, where the image is placed: its centre is the loupe's. */
export const loupeRoom = ({ width, height }: Size): Size => ({ width: width - 2 * FRAME, height: height - 2 * FRAME });

/** Where the loupe goes: beside the tile, on the right when it fits, else on the left; where
    neither side has the room, under the tile or over it. Inside the window, so it does not
    cover the tile being read. */
export function placeLoupe(tile: Rect, box: Size, win: Size, gap = 16): Point {
  const inWindow = (n: number, size: number, room: number) => clamp(n, gap, Math.max(gap, room - size - gap));
  const right = tile.x + tile.width + gap;
  const left = tile.x - gap - box.width;
  const beside = right + box.width <= win.width - gap ? right : left;
  if (beside >= gap) return { x: beside, y: inWindow(tile.y, box.height, win.height) };
  const under = tile.y + tile.height + gap;
  const y = under + box.height <= win.height - gap ? under : tile.y - gap - box.height;
  return { x: inWindow(tile.x, box.width, win.width), y: inWindow(y, box.height, win.height) };
}
