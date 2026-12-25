/* The findings over the live page: each element outlined in its level's colour with its number at
   the box's top right, outside its text where the page has room. */
import { anchorKey, type Rect } from '../../../../frame/protocol.js';
import type { Finding } from '../breaking/findings.js';
import { LEVEL_NAMES, LEVEL_TONE } from './words.js';

export interface NumberedMark {
  finding: Finding;
  n: number;
  selected: boolean;
}

/** A number is this large on screen, whatever the board's scale. */
const DOT = 24;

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
function placeOf(box: Box, { width, height, taken }: Page) {
  const right = box.left + box.width;
  const under = box.top + box.height;
  const tries = [
    { left: right - 4, top: box.top - DOT + 4 },
    { left: right - DOT, top: box.top - DOT },
    { left: right + 2, top: box.top },
    { left: right - DOT, top: under },
  ];
  const free = (at: { left: number; top: number }) =>
    at.left >= 0 &&
    at.top >= 0 &&
    at.left + DOT <= width &&
    at.top + DOT <= height &&
    !taken.some((t) => Math.abs(t.left - at.left) < DOT && Math.abs(t.top - at.top) < DOT);
  const inside = { left: Math.min(Math.max(0, right - DOT), width - DOT), top: Math.max(0, box.top) };
  return tries.find(free) ?? inside;
}

/** The finding's row, else the copy that reaches furthest: in a list the one most likely broken. */
function rectOf(rects: Rect[] | undefined, row: number | undefined): Rect | undefined {
  if (!rects) return undefined;
  if (row !== undefined) return rects[row];
  return rects.reduce<Rect | undefined>((far, r) => (!far || r.x + r.w > far.x + far.w ? r : far), undefined);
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
  const placed = marks.flatMap((mark) => {
    const { anchors, row } = mark.finding;
    const boxes = anchors.flatMap((a) => {
      const r = rectOf(rects[anchorKey(a)], row);
      return r ? [{ left: r.x * scale, top: r.y * scale, width: r.w * scale, height: r.h * scale }] : [];
    });
    const [first] = boxes;
    // One that runs off the side is the worst broken: its number stays at the edge.
    if (!first || first.top >= page.height) return [];
    const at = placeOf(first, page);
    page.taken.push(at);
    return [{ ...mark, boxes, at }];
  });
  return placed.map(({ finding, n, selected, boxes, at }) => (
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
