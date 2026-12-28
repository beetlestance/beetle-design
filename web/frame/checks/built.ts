/* How much a browser builds for a state, by the limits of Lighthouse's DOM size audit, and the pictures it
   loads that nobody sees (web.dev, lazy loading). The worker draws a page without what is hidden in it
   (state-page.ts), so what it left out is counted in. */
import { spared } from '../state-page.js';
import type { Problem } from './problem.js';

/** Where Lighthouse calls a page's DOM excessive. */
const ELEMENTS = 1400;
/** What its audit advised until version 6; it still reports the depth, without a limit. */
const DEPTH = 32;

interface Built {
  elements: number;
  deepest: number;
  /** Fetched although nobody sees them. */
  pictures: HTMLImageElement[];
}

const isFetched = (img: HTMLImageElement) => img.hasAttribute('src') && img.loading !== 'lazy';

function measure(): Built {
  const out: Built = { elements: 0, deepest: 0, pictures: [] };
  const walk = (el: Element, depth: number, unseen: boolean) => {
    out.elements += 1;
    out.deepest = Math.max(out.deepest, depth);
    // An element without a box is hidden, or `display: contents`, or in a drawing's definitions.
    const hides = unseen || (!el.checkVisibility() && getComputedStyle(el).display === 'none');
    if (hides && el instanceof HTMLImageElement && isFetched(el)) out.pictures.push(el);
    for (const child of el.children) walk(child, depth + 1, hides);
  };
  for (const el of document.body.children) walk(el, 1, false);
  return out;
}

const said = (n: number) => n.toLocaleString('en');

/** The number comes first in `found`: a screen's worst state is told by it. */
export function built(): Problem[] {
  const { pictures, ...live } = measure();
  const elements = live.elements + spared.elements;
  const deepest = Math.max(live.deepest, spared.depth);
  const out: Problem[] = [];
  const say = (rule: string, element: Element, message: string, found: string) =>
    out.push({ check: 'Structure', severity: 'warning', rule, element, message, found });
  if (elements > ELEMENTS)
    say(
      'too-many-elements',
      document.body,
      `Builds ${said(elements)} elements, over the ${said(ELEMENTS)} that Lighthouse calls excessive (DOM size): put on the page only what the state shows.`,
      `${elements} elements`,
    );
  if (deepest > DEPTH)
    say(
      'nested-too-deep',
      document.body,
      `Nests ${deepest} elements deep, over the ${DEPTH} that Lighthouse advised (DOM size): take out boxes the page does not need.`,
      `${deepest} deep`,
    );
  const [first] = pictures;
  if (first)
    say(
      'hidden-picture',
      first,
      `Loads ${pictures.length === 1 ? 'a picture' : `${pictures.length} pictures`} nobody sees: leave it off the page, or write loading="lazy" (web.dev, lazy loading).`,
      `${pictures.length} hidden`,
    );
  return out;
}
