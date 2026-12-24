/* What stands right beside one element with no space left between them. Said only when trying
   content, and only when the page as designed leaves some: many things touch on purpose. */
import { shownElements, type Problem } from './problem.js';
import { isDrawn } from './spill.js';
import { across, down, textNodes } from './visible.js';

const CONTROL = 'button, a[href], input, select, textarea, [role="switch"], [role="checkbox"]';

const isThing = (el: Element) => el.matches(CONTROL) || textNodes(el).length > 0 || isDrawn(getComputedStyle(el));

export function beside(subject: Element): Problem[] {
  const mine = subject.getBoundingClientRect();
  return shownElements().flatMap((element): Problem[] => {
    if (!element.hasAttribute('data-id') || element.contains(subject) || subject.contains(element)) return [];
    if (/^(absolute|fixed)$/.test(getComputedStyle(element).position) || !isThing(element)) return [];
    const box = element.getBoundingClientRect();
    const gap = -across(mine, box);
    // Further over each other is Overlap's to say.
    if (down(mine, box) < 4 || gap >= 1 || gap < -3) return [];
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
