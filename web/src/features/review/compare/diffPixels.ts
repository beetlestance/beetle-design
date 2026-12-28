/* Diff's arithmetic, apart from the canvas: After faint and grey, the pixels that differ from Before
   lit in one colour; After as it is where none does. Pixels only one image has stay transparent, so
   the hatch under them shows. */

type Colour = readonly [number, number, number];
/** What differs is drawn in `lit`; the rest is faded into `paper`. */
export interface Inks {
  lit: Colour;
  paper: Colour;
}
/** How much of After shows where nothing changed, as over two live pages (styles/design-content.css). */
const FAINT = 0.4;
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

const greyOf = (data: Uint8ClampedArray, i: number) =>
  0.2126 * at(data, i) + 0.7152 * at(data, i + 1) + 0.0722 * at(data, i + 2);

/** Writes the diff of two RGBA buffers of one size into `out`; returns how many pixels differ.
    A channel must differ by more than `threshold` (of 255) for a pixel to count. */
export function diffPixels(
  after: Uint8ClampedArray,
  before: Uint8ClampedArray,
  out: Uint8ClampedArray,
  threshold: number,
  { lit, paper }: Inks,
): number {
  let changed = 0;
  for (let i = 0; i + 3 < out.length; i += 4) {
    if (at(after, i + 3) === 0 || at(before, i + 3) === 0) {
      out[i + 3] = 0;
      continue;
    }
    const on = differs(after, before, i, threshold);
    if (on) changed++;
    const grey = greyOf(after, i) * FAINT;
    for (let c = 0; c < 3; c++) out[i + c] = on ? (lit[c] as number) : grey + (paper[c] as number) * (1 - FAINT);
    out[i + 3] = 255;
  }
  if (!changed) for (let i = 0; i < out.length; i++) if (i % 4 !== 3) out[i] = at(after, i);
  return changed;
}
