/* Elements for comments and changes: where each is shown, which can be named, and which one a
   press landed on. address.ts says what an anchor names. */
import { addressPattern } from '@beetle-design/contracts/address';
import { anchorFor, finder, outerNamed, rowIndex } from './address.js';
import { kept, rectOf } from './checks/measures.js';
import { anchorKey, type Anchor, type Hit, type Rect, type Revealed } from './protocol.js';
import { seenRects, type SeenRect } from './visible.js';

const visible = (r: DOMRect) => r.width > 0 && r.height > 0;

const tenth = (n: number) => Math.round(n * 10) / 10;
const short = ({ x, y, w, h }: Rect): Rect => ({ x: tenth(x), y: tenth(y), w: tenth(w), h: tenth(h) });
/** Marks travel in one response header, which a proxy may hold to 4 KiB: 32 rects, each with what is
    seen of it, fit in tenths of a pixel. */
const brief = ({ seen, ...whole }: SeenRect): SeenRect => ({ ...short(whole), ...(seen && { seen: short(seen) }) });

export function rectsOf(screenPath: string, anchors: Anchor[]): Record<string, Rect[]> {
  const find = finder(document.body, screenPath);
  return Object.fromEntries(
    anchors.map((anchor) => {
      const key = anchorKey(anchor);
      const rects = find(anchor)
        .map((el) => el.getBoundingClientRect())
        .filter(visible);
      return [key, rects.map((r) => ({ x: r.left, y: r.top, w: r.width, h: r.height }))];
    }),
  );
}

/** What an anchor names that is on screen. Within one look the page is read over once for all of
    them: reading it again for each finding takes seconds on a large screen. */
function copiesOf(anchor: Anchor, screenPath: string): Element[] {
  const find = kept('finder', document.body, () => finder(document.body, screenPath));
  const known = kept('copies', document.body, () => new Map<string, Element[]>());
  const key = anchorKey(anchor);
  let copies = known.get(key);
  if (!copies) known.set(key, (copies = find(anchor).filter((el) => visible(rectOf(el)))));
  return copies;
}

/** Which of its anchor's copies on screen holds the element, counted as `rectsOf` counts them. */
export function copyOf(element: Element, screenPath: string): number {
  const named = element.closest('[data-id]');
  if (!named) return 0;
  return Math.max(0, copiesOf(anchorFor(named, screenPath), screenPath).indexOf(named));
}

export function reveal(screenPath: string, anchor: Revealed) {
  const copies = finder(document.body, screenPath)(anchor);
  // Counted as `rectsOf` counts them, so the one scrolled to is the one marked.
  const drawn = copies.filter((e) => visible(e.getBoundingClientRect()));
  const el = drawn[anchor.row ?? 0] ?? drawn[0];
  if (el) bring(el, 'auto');
}

function bring(el: Element, behavior: ScrollBehavior) {
  const { scrollX: across, innerWidth } = window;
  const { left } = el.getBoundingClientRect();
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior });
  if (left >= 0 && left < innerWidth) window.scrollTo({ left: across, top: window.scrollY, behavior });
}

/** Reuse one address lookup for the saved preview's reveal and outline. */
export function focusPart(screenPath: string, anchor: Revealed) {
  const drawn = finder(document.body, screenPath)(anchor).filter((el) => visible(el.getBoundingClientRect()));
  const targets = anchor.row === undefined ? drawn.slice(0, 32) : drawn.slice(anchor.row, anchor.row + 1);
  const first = targets[0];
  if (!first) return { scrolled: false, rects: [] };
  const before = first.getBoundingClientRect();
  bring(first, 'instant');
  const after = first.getBoundingClientRect();
  // Told after the scroll, so what is seen is what the picture shows.
  return { rects: seenRects(targets).map(brief), scrolled: before.left !== after.left || before.top !== after.top };
}

/** The element's address when it names that element alone: not a list's copy. */
function nameOf(find: ReturnType<typeof finder>, el: Element, screenPath: string): Anchor | undefined {
  const id = el.getAttribute('data-id');
  if (id === null || id.includes('.')) return undefined;
  const anchor = anchorFor(el, screenPath);
  return addressPattern.test(anchor.id) && find(anchor).length === 1 ? anchor : undefined;
}

export function elementsShown(screenPath: string): Anchor[] {
  const find = finder(document.body, screenPath);
  return [...document.body.querySelectorAll('[data-id]')]
    .filter((el) => visible(el.getBoundingClientRect()))
    .flatMap((el) => nameOf(find, el, screenPath) ?? [])
    .slice(0, 1000);
}

const within = (n: number) => Math.min(1, Math.max(0, n));

/** A list's row, or an element in one, shares its address with the other rows: which it is. */
function inRow(el: Element, screenPath: string): { anchor: Anchor; row: number } | undefined {
  const row = rowIndex(el);
  const anchor = anchorFor(el, screenPath);
  return row !== undefined && addressPattern.test(anchor.id) ? { anchor, row } : undefined;
}

/** The nearest element that can be named at or above the one pressed, and where in it. */
export function hitAt(screenPath: string, target: Element, x: number, y: number): Hit | null {
  const find = finder(document.body, screenPath);
  const from = outerNamed(target) === target.closest('[data-id]') ? target : outerNamed(target);
  for (let el: Element | null = from; el && el !== document.body; el = el.parentElement) {
    const listed = inRow(el, screenPath);
    const anchor = listed?.anchor ?? nameOf(find, el, screenPath);
    if (!anchor) continue;
    const r = el.getBoundingClientRect();
    if (!visible(r)) continue;
    const at = { fx: within((x - r.left) / r.width), fy: within((y - r.top) / r.height) };
    return { ...anchor, ...at, ...(listed && { row: listed.row }) };
  }
  return null;
}
