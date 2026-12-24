/* What stands right beside one element with no space left between them. Said only when trying
   content, and only when the page as designed leaves some: many things touch on purpose. */
import { shownElements, type Problem } from './problem.js';
import { isDrawn } from './spill.js';
import { across, down, textNodes } from './visible.js';

const CONTROL = 'button, a[href], input, select, textarea, [role="switch"], [role="checkbox"]';

const isThing = (el: Element) => el.matches(CONTROL) || textNodes(el).length > 0 || isDrawn(getComputedStyle(el));

/** The element and what holds it: a title that grows moves the edge of the group it is in. */
function holders(el: Element): Element[] {
  const out: Element[] = [];
  for (let at: Element | null = el; at && at !== document.body; at = at.parentElement) out.push(at);
  return out;
}

/** The space between two things side by side; undefined for two that are not. */
function gapOf(a: Element, b: Element): number | undefined {
  const [mine, other] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
  // Further over each other is Overlap's to say.
  return down(mine, other) < 4 || across(mine, other) > 3 ? undefined : -across(mine, other);
}

export function beside(subject: Element): Problem[] {
  const around = holders(subject);
  const things = shownElements().filter(
    (el) =>
      el.hasAttribute('data-id') &&
      !el.contains(subject) &&
      !subject.contains(el) &&
      !/^(absolute|fixed)$/.test(getComputedStyle(el).position) &&
      isThing(el),
  );
  return things.flatMap((element): Problem[] => {
    const gaps = around.filter((at) => !at.contains(element)).flatMap((at) => gapOf(at, element) ?? []);
    const gap = Math.min(...gaps);
    if (gap >= 1) return [];
    return [
      {
        check: 'Overlap',
        rule: 'touches-neighbour',
        severity: 'warning',
        element,
        message: 'No space is left beside it.',
        found: `${Math.max(0, Math.round(gap))} px between them`,
      },
    ];
  });
}
