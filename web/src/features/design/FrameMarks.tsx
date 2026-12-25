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
  status: 'open' | 'fixed' | 'resolved' | 'reopened';
  selected: boolean;
}

export interface Found {
  anchors: Anchor[];
  severity: Severity;
  selected: boolean;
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

/** Where a pin lies on the scaled frame; undefined while its element is hidden or scrolled away. */
function pointOf({ rects, scale, width, height }: Frame, hit: Hit) {
  const r = rects[anchorKey(hit)]?.[0];
  if (!r) return undefined;
  const x = r.x + hit.fx * r.w;
  const y = r.y + hit.fy * r.h;
  return x < 0 || y < 0 || x > width || y > height ? undefined : { left: x * scale, top: y * scale };
}

function Boxes({ frame, anchors }: { frame: Frame; anchors: Anchor[] }) {
  const { scale } = frame;
  return anchors.flatMap((a) =>
    (frame.rects[anchorKey(a)] ?? []).map((r, i) => (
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
          {f.selected && i === 0 && <b className={r.y * scale < 28 ? 'is-under' : undefined}>el:{a.id}</b>}
        </span>
      )),
    ),
  );
}

export function FrameMarks(props: Frame & { marks: Marks; onSelect?: (comment: string) => void }) {
  const { marks, onSelect, ...frame } = props;
  const selected = marks.pins.filter((p) => p.selected);
  const draft = marks.draft && pointOf(frame, marks.draft);
  return (
    <div className="dz-overlay">
      <Boxes frame={frame} anchors={[...marks.boxes, ...selected, ...(marks.draft ? [marks.draft] : [])]} />
      <FoundBoxes frame={frame} found={marks.found ?? []} />
      {marks.numbered && <BreakMarks marks={marks.numbered} {...frame} onSelect={marks.onNumber} />}
      {marks.pins.map((pin) => {
        const at = pointOf(frame, pin);
        return (
          at && (
            <button
              key={pin.comment}
              type="button"
              className={`pin st-${pin.status}${pin.selected ? ' is-sel' : ''}`}
              style={at}
              aria-label={`Comment ${pin.n}, ${pin.status}, on el:${pin.id}`}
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
