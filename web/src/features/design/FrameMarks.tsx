/* What is drawn over a live frame, from the rects the frame reports: outlines of elements and
   comment pins, which follow their element through skins, viewports and content. */
import { anchorKey } from '../../../frame/protocol.js';
import type { Anchor, Hit, Rect, Revealed, Severity } from '../../../frame/protocol.js';
import { BreakMarks } from './breakUi/BreakMarks.js';
import type { NumberedMark } from './breakUi/marks.js';
import type { Finding } from './breaking/findings.js';
import { outlineOf, placedAt } from './outline.js';

export interface Pin extends Hit {
  comment: string;
  n: number;
  /** "On the Notes card". */
  on: string;
  status: 'open' | 'fixed' | 'resolved' | 'reopened';
  selected: boolean;
}

export interface Found {
  anchors: Revealed[];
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
        // With nothing of it seen, the comment box still has a place to stand by.
        style={placedAt(outlineOf(r) ?? r, scale)}
      />
    )
  );
}

/** Every place an element is shown; of a list's rows only the one named. */
const placesOf = ({ rects }: Frame, a: Revealed) =>
  (rects[anchorKey(a)] ?? []).filter((_, i) => a.row === undefined || i === a.row);

function Boxes({ frame, anchors }: { frame: Frame; anchors: Revealed[] }) {
  const { scale } = frame;
  return anchors.flatMap((a) =>
    placesOf(frame, a).map((r, i) => {
      const seen = outlineOf(r);
      const key = `${anchorKey(a)} ${i}`;
      return seen && <span key={key} className="dz-box" aria-hidden="true" style={placedAt(seen, scale)} />;
    }),
  );
}

/** A found element's name, above it or, at the page's top, under it. */
const Named = ({ r, scale, children }: { r: Rect; scale: number; children: string }) => (
  <b className={r.y * scale < 28 ? 'is-under' : undefined}>{children}</b>
);

/** One place of a finding: outlined round what is seen, named by where the whole element is. */
function FoundBox({ r, scale, tone, name }: { r: Rect; scale: number; tone: string; name: string | undefined }) {
  const seen = outlineOf(r);
  const label = name !== undefined && (
    <Named r={r} scale={scale}>
      {name}
    </Named>
  );
  return (
    <>
      {seen && (
        <span className={`dz-found ${tone}`} aria-hidden="true" style={placedAt(seen, scale)}>
          {seen === r && label}
        </span>
      )}
      {seen !== r && label && (
        <span className="dz-found is-named" aria-hidden="true" style={placedAt(r, scale)}>
          {label}
        </span>
      )}
    </>
  );
}

/** The worst is drawn last, on top; the selected one above all, with its element's name. */
function FoundBoxes({ frame, found }: { frame: Frame; found: Found[] }) {
  const { scale } = frame;
  const order = [...found].reverse().sort((a, b) => Number(a.selected) - Number(b.selected));
  return order.flatMap((f, n) =>
    f.anchors.flatMap((a) =>
      placesOf(frame, a).map((r, i) => (
        <FoundBox
          key={`${n} ${anchorKey(a)} ${i}`}
          r={r}
          scale={scale}
          tone={`is-${f.severity}${f.selected ? ' is-sel' : ''}`}
          name={f.selected && i === 0 ? (f.name ?? `el:${a.id}`) : undefined}
        />
      )),
    ),
  );
}

export function FrameMarks(props: Frame & { marks: Marks; onSelect?: ((comment: string) => void) | undefined }) {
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
