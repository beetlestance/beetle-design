/* Which token a style really writes for a property of an element. The rules narrow it to the
   variables that can reach the element; the browser answers: a variable is changed for a moment, and
   the style writes it for the property if the property follows. So a value is never named after a
   token only because the two are equal. */
import { aliasOf } from '@beetle-design/contracts/tokens-css';
import type { LoadPayload } from './protocol.js';

const STATE = /:(hover|active|focus(-visible|-within)?|disabled)/g;
const USED = /var\(\s*--([\w-]+)/g;

/** The variables a text of CSS reads, without their dashes. */
export const namedIn = (css: string): string[] => Array.from(css.matchAll(USED), ([, name]) => name as string);

/** At rest, or in one of its states. */
function picks(el: Element, selector: string): boolean {
  try {
    return el.matches(selector) || (selector.search(STATE) >= 0 && el.matches(selector.replace(STATE, '')));
  } catch {
    return false;
  }
}

/** Every variable read by the element, or by one around it, whose value may be handed down. */
function reaching(rules: CSSStyleRule[]) {
  const reading = rules.filter((rule) => rule.style.cssText.includes('var('));
  const known = new WeakMap<Element, Set<string>>();
  const of = (el: Element): Set<string> => {
    let names = known.get(el);
    if (names) return names;
    names = new Set(el.parentElement ? of(el.parentElement) : []);
    for (const rule of reading)
      if (picks(el, rule.selectorText)) for (const name of namedIn(rule.style.cssText)) names.add(name);
    for (const name of namedIn(el.getAttribute('style') ?? '')) names.add(name);
    known.set(el, names);
    return names;
  };
  return of;
}

/** A value of the property's own sort that no design has. */
function otherThan(property: string, now: string): string {
  if (property.endsWith('color')) return 'rgb(1, 2, 253)';
  if (property === 'font-family') return 'bd-probe';
  if (property === 'font-weight') return '973';
  if (property === 'box-shadow') return '977px 977px rgb(1, 2, 253)';
  // A line height is a number or a length, as its token is.
  return property === 'line-height' && /^\s*-?[\d.]+\s*$/.test(now) ? '37' : '977px';
}

const STILL = '*, *::before, *::after { transition: none !important }';

/** Whether the property follows the variable. The element's font size and colour are held while it is
    asked, so that nothing counted from them (a line height of 1, `currentColor`) follows with them. */
function follows(el: HTMLElement | SVGElement, property: string, name: string): boolean {
  const root = document.documentElement;
  const variable = `--${name}`;
  const read = () => getComputedStyle(el).getPropertyValue(property);
  const was = el.getAttribute('style');
  const own = [root.style.getPropertyValue(variable), root.style.getPropertyPriority(variable)] as const;
  const still = document.createElement('style');
  still.textContent = STILL;
  const style = getComputedStyle(el);
  const held = ['font-size', 'color'].filter((p) => p !== property).map((p) => [p, style.getPropertyValue(p)] as const);
  document.head.append(still);
  for (const [p, value] of held) el.style.setProperty(p, value, 'important');
  const before = read();
  root.style.setProperty(variable, otherThan(property, getComputedStyle(root).getPropertyValue(variable)), 'important');
  const after = read();
  root.style.setProperty(variable, ...own);
  if (was === null) el.removeAttribute('style');
  else el.setAttribute('style', was);
  // Worked out again before transitions are let go, so that none starts.
  read();
  still.remove();
  return after !== before;
}

/** The tokens each token points at, through every pointer. */
function pointers({ tokens, skin }: LoadPayload): Map<string, Set<string>> {
  const set = { ...tokens.all, ...tokens.skins[skin] };
  const dashed = (name: string) => name.replaceAll('.', '-');
  return new Map(
    Object.keys(set).map((name) => {
      const to = new Set<string>();
      for (let at = aliasOf(set[name] as string); at && !to.has(dashed(at)); at = aliasOf(set[at] ?? ''))
        to.add(dashed(at));
      return [dashed(name), to];
    }),
  );
}

/** Of the tokens that give the value, the one the style writes for the property: the one written,
    not one it points at. Undefined when it writes none. */
export type Writer = (el: Element, property: string, names: readonly string[]) => string | undefined;

export function writer(payload: LoadPayload, rules: CSSStyleRule[]): Writer {
  const reached = reaching(rules);
  const to = pointers(payload);
  return (el, property, names) => {
    if (!(el instanceof HTMLElement || el instanceof SVGElement) || names.length === 0) return undefined;
    const near = reached(el);
    const written = names.filter((name) => near.has(name) && follows(el, property, name));
    return written.find((name) => !written.some((other) => to.get(other)?.has(name)));
  };
}
