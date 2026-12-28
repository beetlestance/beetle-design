/* How much a browser builds for a state, and how much of it the state hides. The worker draws a page
   without what is hidden in it (state-page.ts), so what it left out is counted in. */
import { spared } from '../state-page.js';
import type { Problem } from './problem.js';

/** Where Lighthouse calls a page's DOM excessive. */
const ELEMENTS = 1400;
const DEPTH = 32;
/** Elements a state may hide: a closed menu or two. */
const HIDDEN = 200;

/** They are never drawn, so they are not hidden either. */
const UNDRAWN = /^(style|script|template|title|desc|metadata)$/;

interface Built {
  elements: number;
  deepest: number;
  hidden: number;
  /** Fetched although nobody sees them. */
  pictures: HTMLImageElement[];
}

const isFetched = (img: HTMLImageElement) => img.hasAttribute('src') && img.loading !== 'lazy';

function measure(): Built {
  const out: Built = { elements: 0, deepest: 0, hidden: 0, pictures: [] };
  const walk = (el: Element, depth: number, unseen: boolean) => {
    out.elements += 1;
    out.deepest = Math.max(out.deepest, depth);
    // An element without a box is hidden, or `display: contents`, or in a drawing's definitions.
    const hides = unseen || (!el.checkVisibility() && getComputedStyle(el).display === 'none');
    if (hides && !UNDRAWN.test(el.localName)) out.hidden += 1;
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
  const hidden = live.hidden + spared.elements;
  const deepest = Math.max(live.deepest, spared.depth);
  const out: Problem[] = [];
  const say = (rule: string, element: Element, message: string, found: string) =>
    out.push({ check: 'Structure', severity: 'warning', rule, element, message, found });
  if (elements > ELEMENTS)
    say(
      'too-many-elements',
      document.body,
      `Builds ${said(elements)} elements, over Lighthouse’s limit of ${said(ELEMENTS)}: put on the page only what the state shows.`,
      `${elements} elements`,
    );
  if (deepest > DEPTH)
    say(
      'nested-too-deep',
      document.body,
      `Nests ${deepest} elements deep, over Lighthouse’s limit of ${DEPTH}: take out wrappers without a job.`,
      `${deepest} deep`,
    );
  if (hidden > HIDDEN)
    say(
      'built-but-hidden',
      document.body,
      `Builds ${said(hidden)} elements that the state hides: leave them off its page.`,
      `${hidden} of ${elements} elements hidden`,
    );
  const [first] = pictures;
  if (first)
    say(
      'hidden-picture',
      first,
      `Loads ${pictures.length === 1 ? 'a picture' : `${pictures.length} pictures`} nobody sees: leave it off the page, or write loading="lazy".`,
      `${pictures.length} hidden`,
    );
  return out;
}
