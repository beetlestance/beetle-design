/* What does not fit sideways: the page itself, or a list that should only scroll down. */
import { rectOf, styleOf } from './measures.js';
import { shownElements, type Problem } from './problem.js';

const SCROLLS = /^(auto|scroll)$/;
const HOLDS = /^(auto|scroll|hidden|clip)$/;

/** Inside something that scrolls or cuts sideways, an element cannot widen the page. */
function held(el: Element): boolean {
  for (let at = el.parentElement; at && at !== document.body; at = at.parentElement)
    if (HOLDS.test(styleOf(at).overflowX)) return true;
  return false;
}

const px = (n: number) => `${Math.round(n)} px`;

/** Which of the elements past the edge are named: where the page breaks out, or what is pushed out. */
export type Which = 'outermost' | 'innermost';

/** A page read right to left grows past its left edge, so it is measured from the right. */
const rtl = () => styleOf(document.documentElement).direction === 'rtl';
const fromStart = (x: number) => (rtl() ? document.documentElement.clientWidth - x : x);

/** How far an element reaches in the direction the page is read. */
const rightOf = (el: Element) => fromStart(rectOf(el)[rtl() ? 'left' : 'right'] + window.scrollX);

/** How far its content reaches, which can be past its own box: one long word does that. */
const reachOf = (el: Element) => fromStart(rectOf(el)[rtl() ? 'right' : 'left'] + window.scrollX) + el.scrollWidth;

/** Everything that holds one of these, each walked up to once. */
function holding(all: Element[]): Set<Element> {
  const out = new Set<Element>();
  for (const el of all) for (let up = el.parentElement; up && !out.has(up); up = up.parentElement) out.add(up);
  return out;
}

const innermost = (all: Element[]) => {
  const holders = holding(all);
  return all.filter((el) => !holders.has(el));
};
const outermost = (all: Element[]) => {
  const among = new Set(all);
  return all.filter((el) => !el.parentElement || !among.has(el.parentElement));
};

/** The elements past the right edge, or else those whose text is. Looking for what broke ("innermost")
    names both: a button past the edge does not hide the long word that also reaches past it. */
function pastEdge(elements: Element[], width: number, which: Which): { el: Element; by: number }[] {
  const past = (of: (el: Element) => number) => elements.filter((el) => of(el) > width + 0.5 && !held(el));
  const boxes = past(rightOf);
  const named = (which === 'outermost' ? outermost : innermost)(boxes).map((el) => ({ el, by: rightOf(el) - width }));
  if (which === 'outermost' && named.length > 0) return named;
  const cuts = (el: Element) => HOLDS.test(styleOf(el).overflowX);
  const around = holding(boxes);
  const own = new Set(boxes);
  const reaching = innermost(past(reachOf).filter((el) => !cuts(el))).filter((el) => !own.has(el) && !around.has(el));
  return [...named, ...reaching.map((el) => ({ el, by: reachOf(el) - width }))];
}

function pageScrolls(elements: Element[], which: Which): Problem[] {
  const root = document.documentElement;
  const width = root.clientWidth;
  if (root.scrollWidth <= width) return [];
  // What is cut off sideways cannot be scrolled to.
  if ([root, document.body].some((el) => /^(hidden|clip)$/.test(styleOf(el).overflowX))) return [];
  const at = (element: Element, message: string): Problem => ({
    check: 'Overflow',
    rule: 'page-scrolls-sideways',
    severity: 'error',
    element,
    message,
    found: `page ${px(root.scrollWidth)} wide in a ${px(width)} window`,
  });
  const named = pastEdge(elements, width, which);
  if (named.length === 0) return [at(document.body, 'The page scrolls sideways.')];
  const side = rtl() ? 'left' : 'right';
  return named.map(({ el, by }) => at(el, `Reaches ${px(by)} past the ${side} edge, so the page scrolls sideways.`));
}

function listScrollsBothWays(el: Element): Problem[] {
  // The style first: it is read anyway, and the scrolled size of every element is not.
  const { overflowX, overflowY } = styleOf(el);
  if (!SCROLLS.test(overflowX) || !SCROLLS.test(overflowY)) return [];
  if (el.scrollHeight <= el.clientHeight + 1 || el.scrollWidth <= el.clientWidth + 1) return [];
  return [
    {
      check: 'Overflow',
      rule: 'scrolls-both-ways',
      severity: 'warning',
      element: el,
      message: `Scrolls down and also sideways: its content is ${px(el.scrollWidth - el.clientWidth)} too wide.`,
      found: `content ${px(el.scrollWidth)} wide in ${px(el.clientWidth)}`,
    },
  ];
}

export function overflow(which: Which = 'outermost'): Problem[] {
  const elements = shownElements();
  return [...pageScrolls(elements, which), ...elements.flatMap(listScrollsBothWays)];
}
