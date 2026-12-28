/* The chosen part's margin and padding shaded on the live page, each side with its length, and cut
   where the part is. */
import type { Rect } from '../../../frame/protocol.js';
import type { PartBox } from '../../../frame/parts-protocol.js';
import { shadedOf } from './outline.js';
import { samePart, type Inspecting } from './useInspect.js';

interface Band {
  kind: 'margin' | 'pad';
  /** 0 to 3: top, right, bottom, left. */
  side: number;
  box: Rect;
  px: number;
}

/** The strip of one side: outside a box for its margin, inside it for its padding, where the left
    and right strips run the whole height and the others lie between them. */
function strip(kind: Band['kind'], side: number, of: Rect, sizes: number[]): Rect {
  const [top = 0, right = 0, bottom = 0, left = 0] = sizes;
  if (kind === 'margin') {
    return [
      { x: of.x, y: of.y - top, w: of.w, h: top },
      { x: of.x + of.w, y: of.y, w: right, h: of.h },
      { x: of.x, y: of.y + of.h, w: of.w, h: bottom },
      { x: of.x - left, y: of.y, w: left, h: of.h },
    ][side] as Rect;
  }
  const between = Math.max(0, of.w - left - right);
  return [
    { x: of.x + left, y: of.y, w: between, h: top },
    { x: of.x + of.w - right, y: of.y, w: right, h: of.h },
    { x: of.x + left, y: of.y + of.h - bottom, w: between, h: bottom },
    { x: of.x, y: of.y, w: left, h: of.h },
  ][side] as Rect;
}

/** Every side that has a length; none for nothing, or for a margin that pulls inwards. */
function bandsOf(at: Rect, { margin, border, padding, zoom }: PartBox): Band[] {
  const [top = 0, right = 0, bottom = 0, left = 0] = border.map((v) => v * zoom);
  const inner = { x: at.x + left, y: at.y + top, w: at.w - left - right, h: at.h - top - bottom };
  const sides = (kind: Band['kind'], of: Rect, lengths: number[]) => {
    const sizes = lengths.map((v) => Math.max(0, v * zoom));
    return lengths.flatMap((px, side) => (px > 0 ? [{ kind, side, px, box: strip(kind, side, of, sizes) }] : []));
  };
  return [...sides('margin', at, margin), ...sides('pad', inner, padding)];
}

/** Padding writes opposite sides of one length once, and four of one length once, at the top. A
    short or narrow part does the same for its margin. */
function saidOpposite({ kind, side, px }: Band, part: Rect, sides: PartBox, scale: number): boolean {
  if (kind === 'pad' && side === 1 && sides.padding.every((v) => v === px)) return true;
  const small = side % 2 === 0 ? part.h * scale < 40 : part.w * scale < 80;
  const once = kind === 'pad' || small;
  return once && side >= 2 && (kind === 'pad' ? sides.padding : sides.margin)[side - 2] === px;
}

/** A strip too thin for two numbers has its padding's moved along it, clear of the margin's. */
function alongThin({ side, box }: Band, sides: PartBox, scale: number): string {
  const across = side % 2 === 0;
  const thin = (across ? box.h : box.w) * scale < (across ? 14 : 24);
  if (!thin || (sides.margin[side] ?? 0) <= 0) return '';
  return across ? ' is-beside' : ' is-under';
}

/** Padding's number goes outside the part where writing it inside would cover the content: a
    short part, or a side strip narrower than the number. */
function outside({ side, box }: Band, part: Rect, scale: number): string {
  const short = part.h * scale < 28;
  if (side % 2 === 0) return short ? ' is-below' : '';
  if (!short && box.w * scale >= 18) return '';
  return side === 1 ? ' is-right' : ' is-left';
}

/** Where a side's number stands, as a class of its own; null for one that is not written. */
function placeOf(band: Band, part: Rect, sides: PartBox, scale: number): string | null {
  if (saidOpposite(band, part, sides, scale)) return null;
  if (band.kind !== 'pad') return '';
  return outside(band, part, scale) || alongThin(band, sides, scale);
}

export function InspectBands({ at, scale, inspect }: { at: Rect; scale: number; inspect: Inspecting }) {
  // What the frame last said may still be of the part chosen before. With a distance to another
  // part being read, as drawn, the shading is left out.
  const measuring = inspect.hover && !samePart(inspect.chosen, inspect.hover);
  const box = !measuring && samePart(inspect.chosen, inspect.detail) ? inspect.detail?.box : undefined;
  if (!box) return null;
  return bandsOf(at, box).map((whole) => {
    const shaded = shadedOf(whole.box, at);
    if (!shaded) return null;
    const band = { ...whole, box: shaded };
    const place = placeOf(band, at, box, scale);
    return (
      <span
        key={`${band.kind}${band.side}`}
        className={`ins-band is-${band.kind}`}
        style={{
          left: band.box.x * scale,
          top: band.box.y * scale,
          width: band.box.w * scale,
          height: band.box.h * scale,
        }}
      >
        {place !== null && <b className={`ins-px${place}`}>{Math.round(band.px * 10) / 10}</b>}
      </span>
    );
  });
}
