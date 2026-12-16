/* Changed regions of an image pair (comparison plan, Changed regions). Both images are aligned
   at the top left; only the area both have is compared, scaled to a bounded working size with the
   same factor on both sides, so unchanged pixels stay exactly equal. Changed pixels are gathered
   into grid cells; touching cells join; the grid coarsens until at most `maxRegions` boxes
   remain. Boxes are returned in After's pixels. Pure: the caller decodes the pixels. */

export interface Size {
  width: number;
  height: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Decoded pixels, four channels (RGBA) per pixel, row by row. */
export interface Raster extends Size {
  pixels: Uint8Array;
}

export const regionRules = {
  /** The working size holds at most this many pixels (1024²): 4 MiB of RGBA per image. */
  workingPixels: 1 << 20,
  /** A pixel differs when a channel differs by more than this (of 255). */
  threshold: 3,
  maxRegions: 20,
  /** The first grid's cell side, in working pixels; it doubles until the regions fit. */
  firstCell: 8,
} as const;

/** The area both images have when aligned at the top left. */
export const overlap = (a: Size, b: Size): Size => ({
  width: Math.min(a.width, b.width),
  height: Math.min(a.height, b.height),
});

/** `area` scaled to at most `budget` pixels, keeping its aspect; never enlarged. */
export function workingSize(area: Size, budget: number = regionRules.workingPixels): Size {
  const scale = Math.min(1, Math.sqrt(budget / (area.width * area.height)));
  return {
    width: Math.max(1, Math.floor(area.width * scale)),
    height: Math.max(1, Math.floor(area.height * scale)),
  };
}

/** The part of `outer` that `inner` does not cover, both at the top left, in outer's pixels:
    a band to the right of inner and a band below it (which takes the corner). */
export function onlyIn(outer: Size, inner: Size): Box[] {
  const bands: Box[] = [];
  const shared = Math.min(outer.height, inner.height);
  if (outer.width > inner.width) bands.push({ x: inner.width, y: 0, width: outer.width - inner.width, height: shared });
  if (outer.height > inner.height)
    bands.push({ x: 0, y: inner.height, width: outer.width, height: outer.height - inner.height });
  return bands;
}

function pixelDiffers(a: Uint8Array, b: Uint8Array, at: number, threshold: number): boolean {
  // Two fully transparent pixels look the same whatever colour they carry.
  if (a[at + 3] === 0 && b[at + 3] === 0) return false;
  for (let c = 0; c < 4; c++) if (Math.abs((a[at + c] as number) - (b[at + c] as number)) > threshold) return true;
  return false;
}

/** One byte per working pixel, 1 where the two rasters differ; undefined when none does. */
export function changedMask(before: Raster, after: Raster, threshold: number = regionRules.threshold) {
  if (before.width !== after.width || before.height !== after.height)
    throw new Error('Rasters to compare must have the same size.');
  const mask = new Uint8Array(after.width * after.height);
  let any = false;
  for (let i = 0; i < mask.length; i++)
    if (pixelDiffers(before.pixels, after.pixels, i * 4, threshold)) {
      mask[i] = 1;
      any = true;
    }
  return any ? mask : undefined;
}

interface Grid {
  columns: number;
  rows: number;
  /** Per cell: min x, min y, max x, max y of its changed pixels; min x is -1 for an unchanged cell. */
  extents: Int32Array;
}

function extentsOf(mask: Uint8Array, size: Size, cell: number): Grid {
  const columns = Math.ceil(size.width / cell);
  const rows = Math.ceil(size.height / cell);
  const extents = new Int32Array(columns * rows * 4).fill(-1);
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === 0) continue;
    const x = i % size.width;
    const y = (i - x) / size.width;
    const at = (Math.floor(y / cell) * columns + Math.floor(x / cell)) * 4;
    if (extents[at] === -1) extents.set([x, y, x, y], at);
    else
      extents.set(
        [Math.min(extents[at] as number, x), extents[at + 1] as number, Math.max(extents[at + 2] as number, x), y],
        at,
      );
  }
  return { columns, rows, extents };
}

function root(parent: Int32Array, i: number): number {
  let r = i;
  while (parent[r] !== r) r = parent[r] as number;
  for (let n = i; n !== r;) {
    const next = parent[n] as number;
    parent[n] = r;
    n = next;
  }
  return r;
}

/** Joins each changed cell with its changed neighbours (eight directions). */
function joinCells(grid: Grid): Int32Array {
  const parent = Int32Array.from({ length: grid.columns * grid.rows }, (_, i) => i);
  const changed = (c: number, r: number) =>
    c >= 0 && c < grid.columns && r < grid.rows && grid.extents[(r * grid.columns + c) * 4] !== -1;
  for (let r = 0; r < grid.rows; r++)
    for (let c = 0; c < grid.columns; c++) {
      if (!changed(c, r)) continue;
      for (const [dc, dr] of [
        [1, 0],
        [-1, 1],
        [0, 1],
        [1, 1],
      ] as const)
        if (changed(c + dc, r + dr))
          parent[root(parent, r * grid.columns + c)] = root(parent, (r + dr) * grid.columns + c + dc);
    }
  return parent;
}

const union = (a: Box, b: Box): Box => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
};

const byPosition = (a: Box, b: Box) => a.y - b.y || a.x - b.x || a.width - b.width || a.height - b.height;

/** One box per joined group of cells, in working pixels, top to bottom. */
function componentBoxes(mask: Uint8Array, size: Size, cell: number): Box[] {
  const grid = extentsOf(mask, size, cell);
  const parent = joinCells(grid);
  const boxes = new Map<number, Box>();
  for (let i = 0; i < grid.columns * grid.rows; i++) {
    const e = grid.extents.subarray(i * 4, i * 4 + 4);
    if (e[0] === -1) continue;
    const box = {
      x: e[0] as number,
      y: e[1] as number,
      width: (e[2] as number) - (e[0] as number) + 1,
      height: (e[3] as number) - (e[1] as number) + 1,
    };
    const key = root(parent, i);
    const known = boxes.get(key);
    boxes.set(key, known ? union(known, box) : box);
  }
  return [...boxes.values()].sort(byPosition);
}

const touch = (a: Box, b: Box) =>
  a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height;

/** Merges boxes that overlap or touch until none do. */
function mergeTouching(boxes: Box[]): Box[] {
  const merged = [...boxes];
  for (let i = 0; i < merged.length; i++)
    for (let j = i + 1; j < merged.length; j++)
      if (touch(merged[i] as Box, merged[j] as Box)) {
        merged[i] = union(merged[i] as Box, merged[j] as Box);
        merged.splice(j, 1);
        j = i;
      }
  return merged.sort(byPosition);
}

/** Changed boxes in working pixels: at most `maxRegions`, coarsening the grid as needed. */
export function workingRegions(mask: Uint8Array, size: Size, max: number = regionRules.maxRegions): Box[] {
  for (let cell = regionRules.firstCell; ; cell *= 2) {
    const boxes = componentBoxes(mask, size, cell);
    // Merging is quadratic, so a grid that leaves very many groups is coarsened first.
    const merged = boxes.length <= max * 10 ? mergeTouching(boxes) : boxes;
    if (merged.length <= max) return merged;
  }
}

/** A working box in the pixels of `target`, the area the working raster was scaled from. */
export function toPixels(box: Box, working: Size, target: Size): Box {
  const sx = target.width / working.width;
  const sy = target.height / working.height;
  const x = Math.floor(box.x * sx);
  const y = Math.floor(box.y * sy);
  const right = Math.min(target.width, Math.ceil((box.x + box.width) * sx));
  const bottom = Math.min(target.height, Math.ceil((box.y + box.height) * sy));
  return { x, y, width: Math.max(1, right - x), height: Math.max(1, bottom - y) };
}

/** True when one region covers more than half of the image: a layout shift, not an edit. */
export const mostDiffers = (regions: readonly Box[], image: Size): boolean =>
  regions.some((r) => r.width * r.height > (image.width * image.height) / 2);
