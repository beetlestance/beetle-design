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

/** A class that names this part and no other, else its id, else a class it shares. */
export function selectorOf(el: Element): Selector | undefined {
  const classes = [...el.classList].map((c) => `.${CSS.escape(c)}`);
  const own = classes.find((c) => namesOnly(c, el));
  if (own) return same(own);
  const id = baseId(el);
  if (id) return byId(id);
  if (classes[0]) return same(classes[0]);
  const holder = el.parentElement?.classList[0];
  return holder ? same(`.${CSS.escape(holder)} > ${el.tagName.toLowerCase()}`) : undefined;
}
