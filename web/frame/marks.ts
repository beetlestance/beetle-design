/* Elements for comments and changes: where each is shown, which can be named, and which one a
   press landed on. An expanded component's element is named with its component file. */
import { anchorKey, type Anchor, type Hit, type Rect, type Revealed } from './protocol.js';
import { FILE } from './render.js';

/** The file that holds an element: its component's, else the screen's. */
export const fileOf = (el: Element, screenPath: string) => el.getAttribute(FILE) ?? screenPath;

/** Every element with an id, by `anchorKey`; a list's copies (`id.0`, `id.1`) count as their source. */
function shown(screenPath: string): Map<string, Element[]> {
  const out = new Map<string, Element[]>();
  for (const el of document.body.querySelectorAll('[data-id]')) {
    const id = (el.getAttribute('data-id') ?? '').split('.')[0] ?? '';
    const key = anchorKey({ file: fileOf(el, screenPath), id });
    out.set(key, [...(out.get(key) ?? []), el]);
  }
  return out;
}

const visible = (r: DOMRect) => r.width > 0 && r.height > 0;

export function rectsOf(screenPath: string, anchors: Anchor[]): Record<string, Rect[]> {
  const all = shown(screenPath);
  return Object.fromEntries(
    anchors.map((anchor) => {
      const key = anchorKey(anchor);
      const rects = (all.get(key) ?? []).map((el) => el.getBoundingClientRect()).filter(visible);
      return [key, rects.map((r) => ({ x: r.left, y: r.top, w: r.width, h: r.height }))];
    }),
  );
}

/** Which of its anchor's copies on screen holds the element, counted as `rectsOf` counts them. */
export function copyOf(element: Element, screenPath: string): number {
  const named = element.closest('[data-id]');
  if (!named) return 0;
  const base = (el: Element) => (el.getAttribute('data-id') ?? '').split('.')[0];
  const copies = [...document.body.querySelectorAll('[data-id]')].filter(
    (el) =>
      base(el) === base(named) &&
      fileOf(el, screenPath) === fileOf(named, screenPath) &&
      visible(el.getBoundingClientRect()),
  );
  return Math.max(0, copies.indexOf(named));
}

export function reveal(screenPath: string, anchor: Revealed) {
  const copies = shown(screenPath).get(anchorKey(anchor)) ?? [];
  // Counted as `rectsOf` counts them, so the one scrolled to is the one marked.
  const drawn = copies.filter((e) => visible(e.getBoundingClientRect()));
  const el = drawn[anchor.row ?? 0] ?? drawn[0];
  if (!el) return;
  const { scrollX: across, innerWidth } = window;
  const { left } = el.getBoundingClientRect();
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  // One that starts on screen and runs past its edge is seen doing so.
  if (left >= 0 && left < innerWidth) window.scrollTo(across, window.scrollY);
}

/** The element's name when it names that element alone: not a list's copy, nor a component placed twice. */
function nameOf(all: Map<string, Element[]>, el: Element, screenPath: string): Anchor | undefined {
  const id = el.getAttribute('data-id');
  if (id === null || !/^[A-Za-z0-9_-]{1,32}$/.test(id)) return undefined;
  const anchor = { file: fileOf(el, screenPath), id };
  return all.get(anchorKey(anchor))?.length === 1 ? anchor : undefined;
}

export function elementsShown(screenPath: string): Anchor[] {
  const all = shown(screenPath);
  return [...document.body.querySelectorAll('[data-id]')]
    .filter((el) => visible(el.getBoundingClientRect()))
    .flatMap((el) => nameOf(all, el, screenPath) ?? [])
    .slice(0, 1000);
}

const within = (n: number) => Math.min(1, Math.max(0, n));

/** The nearest element that can be named at or above the one pressed, and where in it. */
export function hitAt(screenPath: string, target: Element, x: number, y: number): Hit | null {
  const all = shown(screenPath);
  for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
    const anchor = nameOf(all, el, screenPath);
    if (!anchor) continue;
    const r = el.getBoundingClientRect();
    if (!visible(r)) continue;
    return { ...anchor, fx: within((x - r.left) / r.width), fy: within((y - r.top) / r.height) };
  }
  return null;
}
