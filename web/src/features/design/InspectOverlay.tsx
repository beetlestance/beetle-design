/* Inspect over the live page: the chosen part outlined and named, the one under the pointer
   dashed, and the distance between the two. */
import { anchorKey, type Rect } from '../../../frame/protocol.js';
import type { PartRef } from '../../../frame/parts-protocol.js';
import { InspectBands } from './InspectBands.js';
import { shownId } from './inspectSubject.js';
import { otherRects, type OtherUses } from './otherUses.js';
import { outlineOf, placedAt as styleOf } from './outline.js';
import { samePart, type Inspecting } from './useInspect.js';

interface Gap {
  box: Rect;
  px: number;
}

/** The clear space between two boxes, across and down; none where they overlap that way. */
function gaps(a: Rect, b: Rect): Gap[] {
  const [left, right] = a.x <= b.x ? [a, b] : [b, a];
  const [top, under] = a.y <= b.y ? [a, b] : [b, a];
  const across = right.x - (left.x + left.w);
  const down = under.y - (top.y + top.h);
  const middleY = a.y + a.h / 2;
  const middleX = a.x + a.w / 2;
  return [
    ...(across > 0.5 ? [{ box: { x: left.x + left.w, y: middleY, w: across, h: 0 }, px: across }] : []),
    ...(down > 0.5 ? [{ box: { x: middleX, y: top.y + top.h, w: 0, h: down }, px: down }] : []),
  ];
}

const tagOf = (name: Props['name'], part: PartRef, rect: Rect) =>
  `${name(part) ?? `el:${shownId(part.id)}`} · ${Math.round(rect.w)} × ${Math.round(rect.h)}`;

function Gaps({ from, to, scale }: { from: Rect; to: Rect; scale: number }) {
  return gaps(from, to).map(({ box, px }) => (
    <span key={`${box.w > 0}`} className={box.w > 0 ? 'ins-gap' : 'ins-gap is-down'} style={styleOf(box, scale)}>
      <b>{Math.round(px)}</b>
    </span>
  ));
}

/** About what one letter of the name's 12px takes. */
const TAG_LETTER = 7;

interface Props {
  name: (part: PartRef) => string | undefined;
  inspect: Inspecting;
  rects: Record<string, Rect[]>;
  scale: number;
  /** The page's own size, to keep the name inside it and to outline the whole page. */
  width: number;
  height?: number;
  /** For a component's part, the component's uses on the page. */
  others?: OtherUses | undefined;
}

/** The name and size, on the chosen part, else on the one under the pointer. */
function Tag({
  name,
  part,
  rect,
  scale,
  width,
  said,
}: Omit<Props, 'inspect' | 'rects' | 'others' | 'height'> & { part: PartRef; rect: Rect; said?: string | undefined }) {
  const below = rect.y * scale < 24 ? ' is-below' : '';
  const text = said ?? tagOf(name, part, rect);
  // At the part's left, but at its right where the name would run off the page.
  const end = rect.x * scale + text.length * TAG_LETTER > width * scale ? ' is-end' : '';
  return (
    <span className="ins-hl is-tag" style={styleOf(rect, scale)}>
      <span className={`ins-tag${below}${end}`}>{text}</span>
    </span>
  );
}

/** The chosen part where the frame says it is now, and another one under the pointer. */
function placesOf({ chosen, hover }: Inspecting, rects: Props['rects']) {
  const at = chosen && rects[anchorKey(chosen)]?.[chosen.copy];
  const other = hover && !samePart(chosen, hover) ? hover : undefined;
  const tagged = chosen && at ? { part: chosen, rect: at } : other && { part: other, rect: other.rect };
  return { at, other, tagged };
}

/** The component's other uses. */
function Others({ others, rects, scale, inspect }: Props) {
  if (!others || !inspect.chosen) return null;
  return otherRects(others, rects, inspect.chosen.copy).map((r, i) => {
    const seen = outlineOf(r);
    return seen && <span key={i} className="ins-hl is-other" style={styleOf(seen, scale)} />;
  });
}

/** A part's outline, round what is seen of it. */
function Outline({ rect, scale, hover }: { rect: Rect | undefined; scale: number; hover?: boolean }) {
  const seen = rect && outlineOf(rect);
  return seen && <span className={hover ? 'ins-hl is-hover' : 'ins-hl'} style={styleOf(seen, scale)} />;
}

/** The page itself, when it is what is chosen. */
function PageOutline({ inspect, width, height, scale }: Props) {
  if (!inspect.page || !height) return null;
  return (
    <span className="ins-hl is-tag" style={styleOf({ x: 0, y: 0, w: width, h: height }, scale)}>
      <span className="ins-tag is-below">{`Page · ${width} × ${height}`}</span>
    </span>
  );
}

export function InspectOverlay(props: Props) {
  const { inspect, rects, scale, others } = props;
  const { at, other, tagged } = placesOf(inspect, rects);
  // Where the frame said it is when asked, which alone says what of it is seen.
  const under = other && rects[anchorKey(other)]?.[other.copy];
  return (
    <div className="dz-overlay" aria-hidden="true">
      <PageOutline {...props} />
      {at && <InspectBands {...{ at, scale, inspect }} />}
      {at && <Others {...props} />}
      <Outline rect={at} scale={scale} />
      <Outline rect={under} scale={scale} hover />
      {at && other && <Gaps from={at} to={other.rect} scale={scale} />}
      {tagged && <Tag {...props} {...tagged} said={at && others?.said} />}
    </div>
  );
}
