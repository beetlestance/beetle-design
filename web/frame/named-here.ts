/* The variables the design's style names on an element, so that a value several tokens give is
   called by the one written there: `button.radius` rather than `radius.pill`. */

const STATE = /:(hover|active|focus(-visible|-within)?|disabled)/g;
const USED = /var\(\s*--([\w-]+)/g;
/** A token's own declaration names the next one, which is not the element saying it. */
const DECLARED = /--[\w-]+\s*:[^;]*;?/g;

/** At rest, or in one of its states. */
function picks(el: Element, selector: string): boolean {
  try {
    return el.matches(selector) || (selector.search(STATE) >= 0 && el.matches(selector.replace(STATE, '')));
  } catch {
    return false;
  }
}

/** The names, without their dashes. */
export function namedOn(el: Element, rules: CSSStyleRule[]): Set<string> {
  const names = new Set<string>();
  for (const rule of rules) {
    const said = rule.style.cssText.replace(DECLARED, '');
    if (!said.includes('var(') || !picks(el, rule.selectorText)) continue;
    for (const [, name] of said.matchAll(USED)) names.add(name as string);
  }
  return names;
}

/** The same for what is handed down, such as the font: the element's names, then those of each one
    around it, the nearest first. */
export function namedUp(el: Element, rules: CSSStyleRule[]): Set<string> {
  const names = new Set<string>();
  for (let at: Element | null = el; at; at = at.parentElement) for (const name of namedOn(at, rules)) names.add(name);
  return names;
}
