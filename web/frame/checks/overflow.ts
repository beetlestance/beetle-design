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

function pageScrolls(elements: Element[]): Problem[] {
  const root = document.documentElement;
  const width = root.clientWidth;
  if (root.scrollWidth <= width) return [];
  // What is cut off sideways cannot be scrolled to.
  if ([root, document.body].some((el) => /^(hidden|clip)$/.test(getComputedStyle(el).overflowX))) return [];
  const wide = elements.filter((el) => el.getBoundingClientRect().right + window.scrollX > width + 1 && !held(el));
  // The outermost ones: where the page breaks out, not everything stretched inside it.
  const outer = wide.filter((el) => !el.parentElement || !wide.includes(el.parentElement));
  const found = `page ${px(root.scrollWidth)} wide in a ${px(width)} window`;
  const at = (element: Element, message: string): Problem => ({
    check: 'Overflow',
    rule: 'page-scrolls-sideways',
    severity: 'error',
    element,
    message,
    found,
  });
  if (outer.length === 0) return [at(document.body, 'The page scrolls sideways.')];
  return outer.map((el) => {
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

export function overflow(): Problem[] {
  const elements = shownElements();
  return [...pageScrolls(elements), ...elements.flatMap(listScrollsBothWays)];
}
