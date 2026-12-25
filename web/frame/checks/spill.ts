/* Text past the box a reader sees around it (a background, or a border): the box did not grow with
   it. Where something cuts or scrolls the text instead, Clipping's other rule speaks. */
import { rectOf, styleOf } from './measures.js';
import { shownElements, type Problem } from './problem.js';
import { lifted, linesOf, sizeOf, type Box } from './visible.js';

/** Less than this is a rounding, or the edge of a letter. */
const SLACK = 2;
const CLEAR = /^transparent$|^rgba\(.*, 0\)$|\/ 0\)$/;
const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const;

/** Painted or bordered. A line on one side alone is a separator, not a box. */
export function isDrawn(style: CSSStyleDeclaration): boolean {
  if (/^(inline|contents)$/.test(style.display)) return false;
  const edges = SIDES.filter(
    (side) => parseFloat(style[`border${side}Width`]) > 0 && !CLEAR.test(style[`border${side}Color`]),
  );
  return edges.length > 1 || !CLEAR.test(style.backgroundColor);
}

/** What paints the page itself, as tall as the window: text further down is not out of it. */
function isPage(el: Element): boolean {
  const { width, height } = rectOf(el);
  return width >= document.documentElement.clientWidth - 1 && height >= window.innerHeight - 1;
}

/** The nearest box drawn around the text; none when it is lifted out of it, cut or scrolled first. */
function boxAround(el: Element): Element | undefined {
  for (let at: Element | null = el; at && at !== document.body; at = at.parentElement) {
    const style = styleOf(at);
    if (style.overflowX !== 'visible' || style.overflowY !== 'visible') return undefined;
    if (isDrawn(style)) return isPage(at) ? undefined : at;
    if (lifted(at)) return undefined;
  }
  return undefined;
}

const past = (line: Box, box: Box) =>
  Math.max(line.right - box.right, box.left - line.left, line.bottom - box.bottom, box.top - line.top);

export function spill(): Problem[] {
  return shownElements().flatMap((element): Problem[] => {
    const lines = linesOf(element);
    const around = lines.length > 0 ? boxAround(element) : undefined;
    if (!around) return [];
    const box = rectOf(around);
    const by = Math.max(...lines.map((line) => past(line, box)));
    if (by <= SLACK) return [];
    const { width, height } = sizeOf(box);
    return [
      {
        check: 'Clipping',
        rule: 'text-spills-out',
        severity: 'error',
        element,
        message: `The text spills out of ${around === element ? 'its box' : 'the box around it'}.`,
        found: `${Math.round(by)} px past a box of ${Math.round(width)} × ${Math.round(height)} px`,
      },
    ];
  });
}
