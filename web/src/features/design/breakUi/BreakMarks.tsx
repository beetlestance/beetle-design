/* The findings over the live page: each element outlined in its level's colour with its number at
   the box's top right, outside its text where the page has room. */
import { anchorKey, type Rect } from '../../../../frame/protocol.js';
import type { Finding } from '../breaking/findings.js';
import { outlineOf, placedAt } from '../outline.js';
import type { NumberedMark, Spot } from './marks.js';
import { LEVEL_NAMES, LEVEL_TONE } from './words.js';

/** A number is this large on screen, whatever the board's scale; the open one's larger, as in
    break.css. */
const DOT = 24;
const OPEN_DOT = 30;

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Page {
  width: number;
  height: number;
  taken: { left: number; top: number }[];
}

/** Right of the top corner, above it, beside the box, below it; inside its end when nothing else. */
function placeOf(box: Box, { width, height, taken }: Page, dot: number) {
  const right = box.left + box.width;
  const under = box.top + box.height;
  const tries = [
    { left: right - 4, top: box.top - dot + 4 },
    { left: right - dot, top: box.top - dot },
    { left: right + 2, top: box.top },
    { left: right - dot, top: under },
  ];
  const free = (at: { left: number; top: number }) =>
    at.left >= 0 &&
    at.top >= 0 &&
    at.left + dot <= width &&
    at.top + dot <= height &&
    !taken.some((t) => Math.abs(t.left - at.left) < dot && Math.abs(t.top - at.top) < dot);
  // At the page's edge for what is off it, in a row when several are.
  const top = Math.min(Math.max(0, box.top), height - dot);
  const inside = { left: Math.min(Math.max(0, right - dot), width - dot), top };
  const beside = Array.from({ length: 12 }, (_, i) => ({ left: inside.left - i * dot, top }));
  return tries.find(free) ?? beside.find(free) ?? inside;
}

/** That copy, else the one that reaches furthest: in a list the one most likely broken. */
function rectOf(rects: Rect[] | undefined, copy: number | undefined): Rect | undefined {
  if (!rects) return undefined;
  const known = copy === undefined ? undefined : rects[copy];
  return known ?? rects.reduce<Rect | undefined>((far, r) => (!far || r.x + r.w > far.x + far.w ? r : far), undefined);
}

export function BreakMarks(props: {
  marks: NumberedMark[];
  rects: Record<string, Rect[]>;
  scale: number;
  width: number;
  height: number;
  onSelect: ((finding: Finding) => void) | undefined;
}) {
  const { marks, rects, scale, width, height, onSelect } = props;
  const page: Page = { width: width * scale, height: height * scale, taken: [] };
  const boxOf = ({ anchor, copy }: Spot) => {
    const r = rectOf(rects[anchorKey(anchor)], copy);
    const seen = r && outlineOf(r);
    // The number goes by the whole element; only what is seen of it is outlined.
    return r ? [{ whole: placedAt(r, scale), seen: seen && placedAt(seen, scale) }] : [];
  };
  // The open one comes first, so it gets the best place.
  const placed = marks.flatMap((mark) => {
    const boxes = mark.spots.flatMap(boxOf);
    const [first] = boxes;
    // One that runs off the side, or is below the fold, has its number at the page's edge.
    if (!first) return [];
    const at = placeOf(first.whole, page, mark.selected ? OPEN_DOT : DOT);
    page.taken.push(at);
    const outlines = boxes.flatMap(({ seen }) => (seen && seen.top < page.height ? [seen] : []));
    return [{ ...mark, boxes: outlines, at }];
  });
  // Drawn in the list's order, which the keyboard follows; the open one is on top by its style.
  return [...placed]
    .sort((a, b) => a.n - b.n)
    .map(({ finding, n, selected, boxes, at }) => (
      <div key={finding.key}>
        {boxes.map((box, i) => (
          <span
            key={i}
            className={`dz-mark ${LEVEL_TONE[finding.level]}${selected ? ' is-sel' : ''}`}
            aria-hidden="true"
            style={box}
          />
        ))}
        <button
          type="button"
          className={`dz-num ${LEVEL_TONE[finding.level]}${selected ? ' is-sel' : ''}`}
          style={at}
          aria-label={`Finding ${n}, ${LEVEL_NAMES[finding.level].toLowerCase()}: ${finding.name}`}
          aria-pressed={selected}
          onClick={() => onSelect?.(finding)}
        >
          {n}
        </button>
      </div>
    ));
}
