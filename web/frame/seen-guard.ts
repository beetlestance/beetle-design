/* What a screenshot cannot settle between two versions of a page (seen.ts): every word shown, and
   each drawn line that the picture does not wholly show, because it lies outside the screen, outside
   a box that cuts or scrolls, or where something placed over scrolling content can lie on it. Two
   pages with the same guard may be compared by their pixels. In doubt a line goes in: a missed
   difference is worse than an extra one. The lines are sorted, so the order of the markup does not
   count. */
import { fingerprint, hashOf } from './hash.js';

export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const bothOf = (a: Area, b: Area): Area => ({
  left: Math.max(a.left, b.left),
  right: Math.min(a.right, b.right),
  top: Math.max(a.top, b.top),
  bottom: Math.min(a.bottom, b.bottom),
});

/** What a screenshot of the frame shows, without its scrollbars. */
export function screen(): Area {
  const { clientWidth, clientHeight } = document.documentElement;
  return { left: 0, top: 0, right: clientWidth, bottom: clientHeight };
}

/** The page's own overflow is the screen's: the root's always, the body's where the root sets none. */
const ofScreen = (el: Element) =>
  el === document.documentElement ||
  (el === document.body && getComputedStyle(document.documentElement).overflow === 'visible');

/** What of an element's insides the picture can show, within what it shows of the element. Every box
    that cuts or scrolls counts, also for what is placed out of the flow and may escape it. */
export function shownIn(el: Element, style: CSSStyleDeclaration, rect: DOMRect, view: Area): Area {
  const { display, overflowX, overflowY } = style;
  if (overflowX === 'visible' && overflowY === 'visible') return view;
  if (display === 'inline' || display === 'contents' || ofScreen(el)) return view;
  const left = rect.left + el.clientLeft;
  const top = rect.top + el.clientTop;
  return bothOf(view, {
    left,
    top,
    right: Math.min(rect.right, left + el.clientWidth),
    bottom: Math.min(rect.bottom, top + el.clientHeight),
  });
}

/** Within half a pixel. A box without a size says nothing of where its drawing is. */
const inside = (r: DOMRect, view: Area) =>
  r.width > 0 &&
  r.height > 0 &&
  r.left >= view.left - 0.5 &&
  r.top >= view.top - 0.5 &&
  r.right <= view.right + 0.5 &&
  r.bottom <= view.bottom + 0.5;

const meet = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export interface Sight {
  /** What the picture shows of the boxes around. */
  view: Area;
  /** Inside something that scrolls, so what is placed over it now lies elsewhere after a scroll. */
  moves: boolean;
}

export function guardLines() {
  // Hashes, as a picture's line can be long.
  const kept: string[] = [];
  const waiting: { rects: readonly DOMRect[]; line: string }[] = [];
  const covers: DOMRect[] = [];
  const keep = (line: string) => void kept.push(hashOf(line));
  return {
    keep,
    /** A box placed over others. */
    cover: (rect: DOMRect) => void covers.push(rect),
    /** A drawn line, kept unless the picture shows all of it. */
    drawn(line: string, rects: readonly DOMRect[], { view, moves }: Sight) {
      if (!rects.every((r) => inside(r, view))) keep(line);
      else if (moves) waiting.push({ rects, line: hashOf(line) });
    },
    value() {
      for (const { rects, line } of waiting)
        if (rects.some((r) => covers.some((cover) => meet(r, cover)))) kept.push(line);
      const hash = fingerprint();
      for (const line of kept.sort()) hash.append(line);
      return hash.value();
    },
  };
}
export type Guard = ReturnType<typeof guardLines>;
