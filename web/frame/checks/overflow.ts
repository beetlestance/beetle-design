/* What does not fit sideways: the page itself, or a list that should only scroll down. */
import { shownElements, type Problem } from './problem.js';

const SCROLLS = /^(auto|scroll)$/;
const HOLDS = /^(auto|scroll|hidden|clip)$/;

/** Inside something that scrolls or cuts sideways, an element cannot widen the page. */
function held(el: Element): boolean {
  for (let at = el.parentElement; at && at !== document.body; at = at.parentElement)
    if (HOLDS.test(getComputedStyle(at).overflowX)) return true;
  return false;
}

const px = (n: number) => `${Math.round(n)} px`;

/** Which of the elements past the edge are named: where the page breaks out, or what is pushed out. */
export type Which = 'outermost' | 'innermost';

function pageScrolls(elements: Element[], which: Which): Problem[] {
  const root = document.documentElement;
  const width = root.clientWidth;
  if (root.scrollWidth <= width) return [];
  // What is cut off sideways cannot be scrolled to.
  if ([root, document.body].some((el) => /^(hidden|clip)$/.test(getComputedStyle(el).overflowX))) return [];
  const wide = elements.filter((el) => el.getBoundingClientRect().right + window.scrollX > width + 1 && !held(el));
  const named =
    which === 'outermost'
      ? wide.filter((el) => !el.parentElement || !wide.includes(el.parentElement))
      : wide.filter((el) => !wide.some((other) => other !== el && el.contains(other)));
  const found = `page ${px(root.scrollWidth)} wide in a ${px(width)} window`;
  const at = (element: Element, message: string): Problem => ({
    check: 'Overflow',
    rule: 'page-scrolls-sideways',
    severity: 'error',
    element,
    message,
    found,
  });
  if (named.length === 0) return [at(document.body, 'The page scrolls sideways.')];
  return named.map((el) => {
    const past = px(el.getBoundingClientRect().right + window.scrollX - width);
    return at(el, `Reaches ${past} past the right edge, so the page scrolls sideways.`);
  });
}

function listScrollsBothWays(el: Element): Problem[] {
  if (el.scrollHeight <= el.clientHeight + 1 || el.scrollWidth <= el.clientWidth + 1) return [];
  const { overflowX, overflowY } = getComputedStyle(el);
  if (!SCROLLS.test(overflowX) || !SCROLLS.test(overflowY)) return [];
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
