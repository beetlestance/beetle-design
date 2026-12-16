/* Diff's arithmetic, apart from the canvas so it can be tested: After dimmed, the pixels that
   differ from Before lit in the status amber. Pixels only one image has stay transparent, so
   the hatch under them shows. */

/** The lit colour: the amber of the region outlines, readable on any surround. */
export const LIT = [242, 181, 61] as const;
/** How much of After's brightness shows where nothing changed. */
export const DIM = 0.3;
/** The largest working canvas, in pixels; bigger pairs are drawn scaled down. */
export const MAX_PIXELS = 1 << 21;

/** The scale that fits `width` × `height` into the working canvas. */
export const workingScale = (width: number, height: number) =>
  Math.min(1, Math.sqrt(MAX_PIXELS / Math.max(1, width * height)));

const at = (data: Uint8ClampedArray, i: number) => data[i] as number;

/** Whether any colour channel of pixel `i` differs by more than `threshold`. */
function differs(after: Uint8ClampedArray, before: Uint8ClampedArray, i: number, threshold: number): boolean {
  for (let c = 0; c < 3; c++) if (Math.abs(at(after, i + c) - at(before, i + c)) > threshold) return true;
  return false;
}

/** Writes the diff of two RGBA buffers of one size into `out`; returns how many pixels differ.
    A channel must differ by more than `threshold` (of 255) for a pixel to count. */
export function diffPixels(
  after: Uint8ClampedArray,
  before: Uint8ClampedArray,
  out: Uint8ClampedArray,
  threshold: number,
): number {
  let changed = 0;
  for (let i = 0; i + 3 < out.length; i += 4) {
    if (at(after, i + 3) === 0 || at(before, i + 3) === 0) {
      out[i + 3] = 0;
      continue;
    }
    const lit = differs(after, before, i, threshold);
    if (lit) changed++;
    for (let c = 0; c < 3; c++) out[i + c] = lit ? (LIT[c] as number) : at(after, i + c) * DIM;
    out[i + 3] = 255;
  }
  return changed;
}
