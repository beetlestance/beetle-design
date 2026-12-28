/* Where each element is shown, with the part of it that can be seen when what holds it cuts some
   off, for outlines: the live frame's rects (runtime.ts) and the focus the worker saves a picture's
   marks from (marks.ts). Being in the worker's frame, a change here draws saved pictures again. */
import { finder } from './address.js';
import { anchorKey, type Anchor, type Rect } from './protocol.js';

/** A rect as the frame tells it. `seen` is the part that can be seen, sent when what holds
    the element cuts some off; of no size when nothing is. Outlines are drawn round it. */
export type SeenRect = Rect & { seen?: Rect };

interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** What an element's style says of where its insides are seen. */
interface Holder {
  position: string;
  /** Whether it has no box of its own, so holds and cuts nothing. */
  boxless: boolean;
  /** Whether it is the containing block of what is fixed, and so of what is absolute. */
  holdsFixed: boolean;
  cut: Area | undefined;
}

const EVERYWHERE: Area = { left: -1e7, top: -1e7, right: 1e7, bottom: 1e7 };

/** The page's own scrolling is the window's, whichever of the two names it. */
const ofPage = (el: Element) => el === document.documentElement || el === document.body;

const holdsFixed = (s: CSSStyleDeclaration) =>
  [s.transform, s.translate, s.rotate, s.scale, s.perspective, s.filter].some((v) => v && v !== 'none') ||
  /paint|layout|strict|content/.test(s.contain) ||
  /transform|perspective|filter/.test(s.willChange);

/** The inside of an element's borders and scroll bars. */
function insideOf(el: Element): Area {
  const r = el.getBoundingClientRect();
  if (!(el instanceof HTMLElement) || el.offsetWidth === 0 || el.offsetHeight === 0) return r;
  // Its own lengths are told as before any scaling.
  const across = r.width / el.offsetWidth;
  const down = r.height / el.offsetHeight;
  const left = r.left + el.clientLeft * across;
  const top = r.top + el.clientTop * down;
  return { left, top, right: left + el.clientWidth * across, bottom: top + el.clientHeight * down };
}

/** What an element cuts to, on the axes it cuts. */
function cutOf(el: Element, { overflowX, overflowY, display }: CSSStyleDeclaration): Area | undefined {
  const x = overflowX !== 'visible';
  const y = overflowY !== 'visible';
  if ((!x && !y) || display === 'inline') return undefined;
  const inside = insideOf(el);
  return {
    left: x ? inside.left : EVERYWHERE.left,
    right: x ? inside.right : EVERYWHERE.right,
    top: y ? inside.top : EVERYWHERE.top,
    bottom: y ? inside.bottom : EVERYWHERE.bottom,
  };
}

function holderOf(el: Element): Holder {
  const style = getComputedStyle(el);
  const boxless = style.display === 'contents';
  return {
    position: style.position,
    boxless,
    holdsFixed: !boxless && holdsFixed(style),
    cut: boxless ? undefined : cutOf(el, style),
  };
}

/** Whether an ancestor is on the way up from what is placed so: what is out of the flow is not cut
    by the boxes of the flow it left. */
function holds(holder: Holder, position: string): boolean {
  if (holder.boxless) return false;
  if (position === 'fixed') return holder.holdsFixed;
  return position !== 'absolute' || holder.position !== 'static' || holder.holdsFixed;
}

/** One pass over the page: each ancestor's style is read once. */
function seenIn() {
  const known = new Map<Element, Holder>();
  const of = (el: Element) => {
    let holder = known.get(el);
    if (!holder) known.set(el, (holder = holderOf(el)));
    return holder;
  };
  return (el: Element, r: DOMRect): Area => {
    let { left, top, right, bottom } = r;
    let { position } = of(el);
    for (let up = el.parentElement; up && !ofPage(up); up = up.parentElement) {
      const holder = of(up);
      if (!holds(holder, position)) continue;
      const { cut } = holder;
      if (cut) {
        left = Math.max(left, cut.left);
        top = Math.max(top, cut.top);
        right = Math.min(right, cut.right);
        bottom = Math.min(bottom, cut.bottom);
      }
      position = holder.position;
    }
    return { left, top, right, bottom };
  };
}

const NOTHING = { w: 0, h: 0 };

/** The element's whole box, and as `seen` what is left of it when that is not all. */
function rectWith(r: DOMRect, { left, top, right, bottom }: Area): SeenRect {
  const whole = { x: r.left, y: r.top, w: r.width, h: r.height };
  // A pixel of rounding is no cut.
  if (left <= r.left + 1 && top <= r.top + 1 && right >= r.right - 1 && bottom >= r.bottom - 1) return whole;
  const some = right > left && bottom > top;
  const seen = { x: left, y: top, ...(some ? { w: right - left, h: bottom - top } : NOTHING) };
  return { ...whole, seen };
}

/** Each element's rect with what is seen of it, in one pass; none for one that is not drawn. */
export function seenRectsIn() {
  const seen = seenIn();
  return (elements: Element[]): SeenRect[] =>
    elements.flatMap((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? [rectWith(r, seen(el, r))] : [];
    });
}

export const seenRects = (elements: Element[]) => seenRectsIn()(elements);

/** `rectsOf` (marks.ts) with what is seen: the same copies, counted the same way. */
export function rectsSeen(screenPath: string, anchors: Anchor[]): Record<string, SeenRect[]> {
  const find = finder(document.body, screenPath);
  const rectsFor = seenRectsIn();
  return Object.fromEntries(anchors.map((anchor) => [anchorKey(anchor), rectsFor(find(anchor))]));
}
