/* What stands right beside one element with no space left between them. Said only when trying
   content, and only when the page as designed leaves some: many things touch on purpose. */
import { rectOf, styleOf } from './measures.js';
import { shownElements, type Problem } from './problem.js';
import { isDrawn } from './spill.js';
import { across, branch, commonOf, down, layered, textNodes } from './visible.js';

const CONTROL = 'button, a[href], input, select, textarea, [role="switch"], [role="checkbox"]';

const isThing = (el: Element) => el.matches(CONTROL) || textNodes(el).length > 0 || isDrawn(styleOf(el));

/** The element and what holds it: a title that grows moves the edge of the group it is in. */
function holders(el: Element): Element[] {
  const out: Element[] = [];
  for (let at: Element | null = el; at && at !== document.body; at = at.parentElement) out.push(at);
  return out;
}

/** One of the two is in a bar, dialog or other layer that the other is not in: their boxes can meet
    on screen without the two being side by side. The changed element itself may be positioned (a
    count on a button): it still has neighbours. */
function apart(at: Element, other: Element, subject: Element): boolean {
  const top = commonOf(at, other);
  return branch(other, top).some(layered) || branch(at, top).some((el) => el !== subject && layered(el));
}

/** The space between two things side by side; undefined for two that are not. */
function gapOf(a: Element, b: Element): number | undefined {
  const [mine, other] = [rectOf(a), rectOf(b)];
  // Further over each other is Overlap's to say.
  return down(mine, other) < 4 || across(mine, other) > 3 ? undefined : -across(mine, other);
}

export function beside(subject: Element): Problem[] {
  const around = holders(subject);
  const things = shownElements().filter(
    (el) => el.hasAttribute('data-id') && !el.contains(subject) && !subject.contains(el) && isThing(el),
  );
  return things.flatMap((element): Problem[] => {
    const gaps = around
      .filter((at) => !at.contains(element) && !apart(at, element, subject))
      .flatMap((at) => gapOf(at, element) ?? []);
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
