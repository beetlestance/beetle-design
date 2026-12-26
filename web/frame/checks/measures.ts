/* What the checks measure of a page. Within one look (`once`) the page does not change, so each
   element is measured once and every check reads the same numbers; nothing is kept past it. */

type Kept = Map<string, Map<Element, unknown>>;

let kepts: Kept | undefined;

/** Runs one look's checks. `run` must not change the page, and must not wait for anything. */
export function once<T>(run: () => T): T {
  if (kepts) return run();
  kepts = new Map();
  try {
    return run();
  } finally {
    kepts = undefined;
  }
}

/** `make`'s answer for an element, made once in a look; outside one, made each time. */
export function kept<T>(what: string, el: Element, make: () => T): T {
  if (!kepts) return make();
  let of = kepts.get(what);
  if (!of) kepts.set(what, (of = new Map()));
  if (!of.has(el)) of.set(el, make());
  return of.get(el) as T;
}

export const rectOf = (el: Element): DOMRect => kept('rect', el, () => el.getBoundingClientRect());

export const styleOf = (el: Element): CSSStyleDeclaration => kept('style', el, () => getComputedStyle(el));
