/* The view transition names on a page, each with the part that has it: where a design moves by
   named groups, the part is what a row is called by. */
import { anchorFor } from './address.js';
import { copyOf } from './marks.js';
import type { MotionPart } from './motion-protocol.js';

export type Names = Map<string, MotionPart['part']>;

const UNNAMED = new Set(['', 'none', 'auto', 'match-element']);
const BOXES = [undefined, '::before', '::after'];

export function partOf(el: Element, screenPath: string): MotionPart['part'] {
  const held = el.closest('[data-id]');
  return held ? { ...anchorFor(held, screenPath), copy: copyOf(held, screenPath) } : null;
}

/** Every name the page gives an element or its `::before` and `::after`; the root's is not among
    them. An element that is not drawn is in no transition. */
export function namesOn(screenPath: string): Names {
  const names: Names = new Map();
  for (const el of document.body.querySelectorAll('*')) {
    for (const box of BOXES) {
      const name = getComputedStyle(el, box).viewTransitionName;
      if (UNNAMED.has(name ?? '') || names.has(name) || el.getClientRects().length === 0) continue;
      names.set(name, partOf(el, screenPath));
    }
  }
  return names;
}
