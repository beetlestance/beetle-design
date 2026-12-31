/* Tries CSS on the drawn page: it must remove the problem and bring nothing new. The page is put
   back exactly, its scroll too. */
import { lookKey } from '../protocol.js';
import { has, lookOver, type Seen } from '../checks/look.js';
import { once } from '../checks/measures.js';
import { textNodes } from '../checks/visible.js';
import type { Declaration } from './causes.js';
import type { Selector } from './selector.js';

export interface CssRule {
  selector: Selector;
  declarations: Declaration[];
}

const block = (selector: string, declarations: Declaration[]) =>
  `${selector} {\n${declarations.map(([p, v]) => `  ${p}: ${v};`).join('\n')}\n}`;

export const cssOf = (rules: CssRule[]) => rules.map((r) => block(r.selector.said, r.declarations)).join('\n');

const FROZEN = '*, *::before, *::after { transition: none !important }';

/** Every scroll position: a layout that changes may move them. */
function scrolls(): () => void {
  const at = [...document.querySelectorAll('*')]
    .filter((el) => el.scrollTop !== 0 || el.scrollLeft !== 0)
    .map((el) => ({ el, top: el.scrollTop, left: el.scrollLeft }));
  const { scrollX, scrollY } = window;
  return () => {
    window.scrollTo(scrollX, scrollY);
    for (const { el, top, left } of at) Object.assign(el, { scrollTop: top, scrollLeft: left });
  };
}

/** A column so narrow that words stand a letter or two to a line is no mend. */
const crushed = (selector: string) =>
  [...document.querySelectorAll(selector)]
    .flatMap((el) => [el, ...el.querySelectorAll('*')])
    .some((el) => {
      const letters = textNodes(el).reduce((n, t) => n + t.data.trim().length, 0);
      if (letters <= 8) return false;
      const { width, height } = el.getBoundingClientRect();
      return height > 0 && width < 3 * parseFloat(getComputedStyle(el).fontSize);
    });

/** Most tries leave the problem where it was, so that is asked first, and alone. */
const mends = (wanted: Seen, before: ReadonlyMap<string, Seen>, screenPath: string): boolean =>
  once(
    () =>
      !has(wanted.rule, lookKey(wanted), screenPath) &&
      lookOver(screenPath).every((f) => (before.get(lookKey(f))?.count ?? 0) >= f.count),
  );

/** `before` is what the page has now, by `lookKey`. */
export function works(rules: CssRule[], wanted: Seen, before: ReadonlyMap<string, Seen>, screenPath: string): boolean {
  const restore = scrolls();
  const style = document.createElement('style');
  const css = rules.map((r) => block(r.selector.applied, r.declarations)).join('\n');
  style.textContent = FROZEN;
  document.head.append(style);
  // Last of all, after the components' own styles, so that at equal weight it wins.
  const tried = new CSSStyleSheet();
  tried.replaceSync(css);
  const own = [...document.adoptedStyleSheets];
  document.adoptedStyleSheets = [...own, tried];
  try {
    return mends(wanted, before, screenPath) && !rules.some((r) => crushed(r.selector.applied));
  } finally {
    // The page's own transitions come back only after its own sizes have.
    document.adoptedStyleSheets = own;
    void document.body.offsetHeight;
    style.remove();
    restore();
  }
}
