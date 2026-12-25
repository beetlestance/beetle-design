/* The selector a fix is written with: one someone can find in the design. */

/** A list's copies are drawn with `id.0`, `id.1`; the design has `id`. */
const baseId = (el: Element) => el.getAttribute('data-id')?.split('.')[0];

export interface Selector {
  /** As shown. */
  said: string;
  /** As applied to the drawn page, where a list's copies have their own ids. */
  applied: string;
}

const same = (said: string): Selector => ({ said, applied: said });

const byId = (id: string): Selector => ({
  said: `[data-id="${id}"]`,
  applied: `[data-id="${CSS.escape(id)}"], [data-id^="${CSS.escape(id)}."]`,
});

const kind = (at: Element) => baseId(at) ?? at.tagName;

/** Whether everything a selector matches is this part, or a copy of it. */
export const namesOnly = (selector: string, el: Element) =>
  [...document.querySelectorAll(selector)].every((at) => kind(at) === kind(el));

/** How far up a class is looked for to tell a part from others like it. */
const HOLDERS = 3;

const classesOf = (el: Element) => [...el.classList].map((c) => `.${CSS.escape(c)}`);

/** A selector of the design's classes that matches this part and no other: one of its own, all of
    them together, or one of a holder's before them. */
function byClass(el: Element): string | undefined {
  const classes = classesOf(el);
  const own = [...classes, ...(classes.length > 1 ? [classes.join('')] : [])].find((c) => namesOnly(c, el));
  if (own) return own;
  const inner = classes.join('') || el.tagName.toLowerCase();
  let holder = el.parentElement;
  for (let up = 0; holder && up < HOLDERS; up += 1, holder = holder.parentElement) {
    const joint = up === 0 ? ' > ' : ' ';
    const found = classesOf(holder)
      .map((c) => `${c}${joint}${inner}`)
      .find((s) => namesOnly(s, el));
    if (found) return found;
  }
  return undefined;
}

/** The design's classes when they pick out this part, else its id, else a class it shares. */
export function selectorOf(el: Element): Selector | undefined {
  const named = byClass(el);
  if (named) return same(named);
  const id = baseId(el);
  if (id) return byId(id);
  const [first] = classesOf(el);
  if (first) return same(first);
  const holder = el.parentElement && classesOf(el.parentElement)[0];
  return holder ? same(`${holder} > ${el.tagName.toLowerCase()}`) : undefined;
}
