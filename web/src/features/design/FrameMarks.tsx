/* What is drawn over a live frame, from the rects the frame reports: outlines of elements and
   comment pins, which follow their element through skins, viewports and content. */
import { anchorKey } from '../../../frame/protocol.js';
import type { Anchor, Hit, Rect, Revealed, Severity } from '../../../frame/protocol.js';
import { BreakMarks } from './breakUi/BreakMarks.js';
import type { NumberedMark } from './breakUi/marks.js';
import type { Finding } from './breaking/findings.js';

export interface Pin extends Hit {
  comment: string;
  n: number;
  /** "On the Notes card". */
  on: string;
  status: 'open' | 'fixed' | 'resolved' | 'reopened';
  selected: boolean;
}

export interface Found {
  anchors: Anchor[];
  severity: Severity;
  selected: boolean;
  /** Its part in words. */
  name?: string | undefined;
}

export interface Marks {
  pins: Pin[];
  /** The comment being written. */
  draft: Hit | undefined;
  boxes: Anchor[];
  /** What the checks found, the worst first. */
  found?: Found[];
  /** Break UI's findings, numbered. */
  numbered?: NumberedMark[];
  onNumber?: (finding: Finding) => void;
}

const allOf = ({ pins, draft, boxes, found = [], numbered = [] }: Marks): Anchor[] =>
  [
    ...pins,
    ...(draft ? [draft] : []),
    ...boxes,
    ...found.flatMap((f) => f.anchors),
    ...numbered.flatMap((m) => m.spots.map((s) => s.anchor)),
  ].map(({ file, id }) => ({ file, id }));

/** The elements to ask the frame for. */
export const anchorsOf = (marks: Marks | undefined) => marks && allOf(marks);

/** The chosen finding's element, to scroll to. */
export function revealOf({ numbered = [], found = [] }: Partial<Marks> = {}): Revealed | undefined {
  const spot = numbered.find((m) => m.selected)?.spots[0];
  return spot ? { ...spot.anchor, row: spot.copy } : found.find((f) => f.selected)?.anchors[0];
}

interface Frame {
  rects: Record<string, Rect[]>;
  scale: number;
  width: number;
  height: number;
}

/** A pin's middle stays this far inside the picture (half the pin and its ring), and pins that
    would meet stand this far apart. */
const INSET = 13;
const APART = 24;
const PIN = 22;

interface Spot {
  left: number;
  top: number;
}

const inside = (v: number, size: number) => Math.max(INSET, Math.min(v, size - INSET));

/** Each pin on the top right corner of its element, so it hides none of its words; further pins
    there stand to the left along the top edge. Undefined while the element is hidden or scrolled
    away. */
function spotsOf({ rects, scale, width, height }: Frame, hits: Hit[]): (Spot | undefined)[] {
  const taken: Spot[] = [];
  const meets = (left: number, top: number) =>
    taken.some((t) => Math.abs(t.left - left) < PIN && Math.abs(t.top - top) < PIN);
  return hits.map((hit) => {
    const r = rects[anchorKey(hit)]?.[hit.row ?? 0];
    if (!r || r.x + r.w < 0 || r.y + r.h < 0 || r.x > width || r.y > height) return undefined;
    const top = inside(r.y * scale, height * scale);
    let left = inside((r.x + r.w) * scale, width * scale);
    while (left > INSET && meets(left, top)) left = Math.max(INSET, left - APART);
    taken.push({ left, top });
    return { left, top };
  });
}

/** Says where the element being commented on is, so the comment box stays off it. */
function Chosen({ frame, hit }: { frame: Frame; hit: Hit }) {
  const { scale } = frame;
  const r = frame.rects[anchorKey(hit)]?.[hit.row ?? 0];
  return (
    r && (
      <span
        className="dz-chosen"
        data-chosen={`${hit.fx} ${hit.fy}`}
        style={{ left: r.x * scale, top: r.y * scale, width: r.w * scale, height: r.h * scale }}
      />
    )
  );
}

/** Every place each element is shown; of a list's rows only the one named. */
function Boxes({ frame, anchors }: { frame: Frame; anchors: Revealed[] }) {
  const { scale } = frame;
  const places = (a: Revealed) =>
    (frame.rects[anchorKey(a)] ?? []).filter((_, i) => a.row === undefined || i === a.row);
  return anchors.flatMap((a) =>
    places(a).map((r, i) => (
      <span
        key={`${anchorKey(a)} ${i}`}
        className="dz-box"
        aria-hidden="true"
        style={{ left: r.x * scale, top: r.y * scale, width: r.w * scale, height: r.h * scale }}
      />
    )),
  );
}

/** The worst is drawn last, on top; the selected one above all, with its element's name. */
function FoundBoxes({ frame, found }: { frame: Frame; found: Found[] }) {
  const { scale } = frame;
  const order = [...found].reverse().sort((a, b) => Number(a.selected) - Number(b.selected));
  return order.flatMap((f, n) =>
    f.anchors.flatMap((a) =>
      (frame.rects[anchorKey(a)] ?? []).map((r, i) => (
        <span
          key={`${n} ${anchorKey(a)} ${i}`}
          className={`dz-found is-${f.severity}${f.selected ? ' is-sel' : ''}`}
          aria-hidden="true"
          style={{ left: r.x * scale, top: r.y * scale, width: r.w * scale, height: r.h * scale }}
        >
          {f.selected && i === 0 && (
            <b className={r.y * scale < 28 ? 'is-under' : undefined}>{f.name ?? `el:${a.id}`}</b>
          )}
        </span>
      )),
    ),
  );
}

export function FrameMarks(props: Frame & { marks: Marks; onSelect?: (comment: string) => void }) {
  const { marks, onSelect, ...frame } = props;
  const selected = marks.pins.filter((p) => p.selected);
  const spots = spotsOf(frame, [...marks.pins, ...(marks.draft ? [marks.draft] : [])]);
  const draft = marks.draft && spots[marks.pins.length];
  return (
    <div className="dz-overlay">
      <Boxes frame={frame} anchors={[...marks.boxes, ...selected, ...(marks.draft ? [marks.draft] : [])]} />
      <FoundBoxes frame={frame} found={marks.found ?? []} />
      {marks.numbered && <BreakMarks marks={marks.numbered} {...frame} onSelect={marks.onNumber} />}
      {marks.draft && <Chosen frame={frame} hit={marks.draft} />}
      {marks.pins.map((pin, i) => {
        const at = spots[i];
        return (
          at && (
            <button
              key={pin.comment}
              type="button"
              className={`pin st-${pin.status}${pin.selected ? ' is-sel' : ''}`}
              style={at}
              aria-label={`Comment ${pin.n}, ${pin.status}, ${pin.on.replace(/^On/, 'on')}`}
              aria-pressed={pin.selected}
              onClick={() => onSelect?.(pin.comment)}
            >
              {pin.n}
            </button>
          )
        );
      })}
      {draft && (
        <span className="pin is-draft" style={draft} aria-hidden="true">
          +
        </span>
      )}
    </div>
  );
}
