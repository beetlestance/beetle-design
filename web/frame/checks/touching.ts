/* Two named parts side by side with no space left between them, anywhere on the page. Many parts
   touch on purpose, so it is for comparing with the page as designed. */
import { rectOf, styleOf } from './measures.js';
import { shownElements } from './problem.js';
import type { Found } from './shape.js';
import { isDrawn } from './spill.js';
import { across, branch, commonOf, down, edgesOf, layered, linesOf, seen, type Box } from './visible.js';

const CONTROL = 'button, a[href], input, select, textarea, [role="switch"], [role="checkbox"]';

interface Thing {
  element: Element;
  box: Box;
}

const union = (boxes: Box[]): Box => ({
  left: Math.min(...boxes.map((b) => b.left)),
  top: Math.min(...boxes.map((b) => b.top)),
  right: Math.max(...boxes.map((b) => b.right)),
  bottom: Math.max(...boxes.map((b) => b.bottom)),
});

/** The part of the element's own box that is on screen. */
function whole(el: Element): Box | undefined {
  const { left, top, right, bottom } = rectOf(el);
  return seen({ left, top, right, bottom }, edgesOf(el.parentElement ?? el));
}

/** The element's box inside its padding: what its words had to wrap in. */
function roomOf(el: Element): Box | undefined {
  const box = whole(el);
  const style = styleOf(el);
  const inset = (side: 'Left' | 'Right') => parseFloat(style[`padding${side}`]) || 0;
  return box && { ...box, left: box.left + inset('Left'), right: box.right - inset('Right') };
}

/** A box that is drawn or pressed is seen whole; else only where its words are. */
function boxOf(el: Element): Box | undefined {
  if (el.matches(CONTROL) || isDrawn(styleOf(el))) return whole(el);
  // Its own words and those in it that no other named part holds.
  const own = [el, ...el.querySelectorAll('*:not([data-id])')].filter((at) => at.closest('[data-id]') === el);
  const lines = own.flatMap((at) => linesOf(at).flatMap((line) => seen(line, edgesOf(at)) ?? []));
  if (lines.length === 0) return undefined;
  const words = union(lines);
  // Words that wrap have taken all the width their box was given.
  const tops = new Set(lines.map((line) => Math.round(line.top)));
  return tops.size > 1 ? (roomOf(el) ?? words) : words;
}

const things = (): Thing[] =>
  shownElements()
    .filter((el) => el.hasAttribute('data-id'))
    .flatMap((element) => {
      const box = boxOf(element);
      return box ? [{ element, box }] : [];
    });

/** Meant to meet: one holds the other, one lies on a layer, or both are parts of one sentence. */
function meant(a: Element, b: Element): boolean {
  if (a.contains(b) || b.contains(a)) return true;
  if ([a, b].every((el) => styleOf(el).display === 'inline')) return true;
  const top = commonOf(a, b);
  return [...branch(a, top), ...branch(b, top)].some(layered);
}

export function touching(): Found[] {
  const all = things().sort((a, b) => a.box.top - b.box.top);
  const said = new Set<Element>();
  const out: Found[] = [];
  all.forEach((a, i) => {
    for (let j = i + 1; j < all.length; j += 1) {
      const b = all[j] as Thing;
      if (b.box.top > a.box.bottom - 4) break;
      const over = across(a.box, b.box);
      if (down(a.box, b.box) < 4 || over <= -1 || over > 3 || meant(a.element, b.element)) continue;
      const [first, other] = a.box.left <= b.box.left ? [a.element, b.element] : [b.element, a.element];
      if (said.has(first)) continue;
      said.add(first);
      out.push({ element: first, other, happens: 'No space is left between it and what is beside it.' });
    }
  });
  return out;
}
