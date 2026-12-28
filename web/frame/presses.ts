/* What on a page that runs can be pressed, and where each is drawn: the links and the triggers that
   open something, as `follow` (press.ts) reads them, those of components among them. */
import { triggers } from './address.js';
import { PRESSES_MAX, type Press } from './play-protocol.js';
import type { LoadPayload, Rect } from './protocol.js';
import { seenRectsIn } from './visible.js';

/** What `follow` (press.ts) looks for from where the press fell. */
const PRESSED = '[data-go], [data-opens]';

/** The elements last told of, in the order told. */
let listed: Element[] = [];

/** Whether something in it is laid out. Asked of the layout: the style of what a screen's other states
    hide would be worked out only for this, which takes seconds on a large page. */
function holdsBoxes(el: Element): boolean {
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getClientRects().length > 0;
}

/** An element with no box of its own is where its children are; none for one that is not shown. */
function boxed(el: Element): Element[] {
  if (el.getClientRects().length > 0) return [el];
  return holdsBoxes(el) ? [...el.children].flatMap(boxed) : [];
}

/** Whether something else takes the press: a dialog over the page behind it, or a link in it. */
function covered(el: Element, { x, y, w, h }: Rect): boolean {
  return ![0.5, 0.25, 0.75].some((part) => {
    const hit = document.elementFromPoint(x + w * part, y + h / 2);
    return hit !== null && (hit.closest(PRESSED) === el || (hit !== el && hit.contains(el)));
  });
}

/** What is seen of an element, or else its whole box; undefined when it is not drawn. */
function drawnAt(el: Element, rectsOf: ReturnType<typeof seenRectsIn>): { rect: Rect; off: boolean } | undefined {
  const rects = rectsOf(boxed(el).filter((part) => getComputedStyle(part).visibility !== 'hidden'));
  if (rects.length === 0) return undefined;
  const seen = rects.map((r) => r.seen ?? r).filter((r) => r.w > 0 && r.h > 0);
  const all = seen.length > 0 ? seen : rects;
  const x = Math.min(...all.map((r) => r.x));
  const y = Math.min(...all.map((r) => r.y));
  const w = Math.max(...all.map((r) => r.x + r.w)) - x;
  const h = Math.max(...all.map((r) => r.y + r.h)) - y;
  const outside = x + w <= 0 || y + h <= 0 || x >= window.innerWidth || y >= window.innerHeight;
  return { rect: { x, y, w, h }, off: seen.length === 0 || outside };
}

function pressOf(el: Element, opened: ReturnType<typeof triggers>): Omit<Press, 'rect' | 'off'> | undefined {
  if (el.matches(':disabled')) return undefined;
  const to = el.getAttribute('data-go');
  if (to !== null) return { to, opens: null };
  const found = opened(el);
  return found && { to: null, opens: found.name };
}

export function presses(at: LoadPayload): Press[] {
  const found: Press[] = [];
  listed = [];
  const opened = triggers(document.body, at.screenPath, at.opens);
  const rectsOf = seenRectsIn();
  for (const el of document.body.querySelectorAll(PRESSED)) {
    if (found.length === PRESSES_MAX) break;
    if (el.getClientRects().length === 0 && !holdsBoxes(el)) continue;
    const press = pressOf(el, opened);
    const drawn = press && drawnAt(el, rectsOf);
    if (!press || !drawn || (!drawn.off && covered(el, drawn.rect))) continue;
    found.push({ ...press, ...drawn });
    listed.push(el);
  }
  return found;
}

export function bring(index: number) {
  const el = listed[index];
  if (el) boxed(el)[0]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
