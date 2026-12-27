/* A component's own `<style>`, for its own elements only: not those of the components it places,
   nor what is given to its slots, which are stamped with their own files (expand.ts). The browser
   parses the sheet apart from the page, every selector is narrowed to that stamp, what cannot be
   narrowed is deleted, and only then is the sheet attached. No text of a design is joined into CSS,
   so nothing in one can end the narrowing. The frame's policy holds for it as for any style. */
import { FILE } from './expand.js';
import { componentBody } from './parsed.js';

const QUOTE = /["']/;

const afterString = (text: string, at: number) => {
  let i = at + 1;
  while (i < text.length && text[i] !== text[at]) i += text[i] === '\\' ? 2 : 1;
  return i;
};

/** Each character of a selector list that is outside brackets, strings and escapes. */
function* topLevel(list: string): Generator<[string, number]> {
  let depth = 0;
  for (let i = 0; i < list.length; i += 1) {
    const c = list[i] as string;
    if (c === '\\') i += 1;
    else if (QUOTE.test(c)) i = afterString(list, i);
    else if (c === '(' || c === '[') depth += 1;
    else if (c === ')' || c === ']') depth -= 1;
    else if (depth === 0) yield [c, i];
  }
}

/** A selector list's parts, and in each where its last compound's pseudo-element starts, else its
    end: the narrowing goes there. */
function cuts(list: string): { from: number; at: number; to: number }[] {
  const out: { from: number; at: number; to: number }[] = [];
  let [from, pseudo] = [0, -1];
  const cut = (to: number) => {
    out.push({ from, at: pseudo < 0 ? to : pseudo, to });
    [from, pseudo] = [to + 1, -1];
  };
  for (const [c, i] of topLevel(list))
    if (c === ',') cut(i);
    else if (' >+~'.includes(c)) pseudo = -1;
    else if (pseudo < 0 && list.startsWith('::', i)) pseudo = i;
  cut(list.length);
  return out;
}

/** `:where` adds no weight, so a component's rule weighs what it would in `styles/`. */
const narrowed = (list: string, only: string) =>
  cuts(list)
    .map(({ from, at, to }) => `${list.slice(from, at)}${only}${list.slice(at, to)}`.trim())
    .join(', ');

/** Groups that only say when their rules apply. */
const GROUPS = ['CSSMediaRule', 'CSSSupportsRule', 'CSSContainerRule', 'CSSStartingStyleRule'];

interface Holder {
  cssRules: CSSRuleList;
  deleteRule: (index: number) => void;
}

function narrow(holder: Holder, only: string) {
  for (let i = holder.cssRules.length - 1; i >= 0; i -= 1) {
    const rule = holder.cssRules[i] as CSSRule;
    const kind = rule.constructor.name;
    // Declarations after a nested rule belong to the rule around them, narrowed already.
    if (kind === 'CSSNestedDeclarations') continue;
    if (rule instanceof CSSStyleRule) {
      const was = rule.selectorText;
      rule.selectorText = narrowed(was, only);
      // A selector the browser would not take is left as it was, and would reach the whole page.
      if (rule.selectorText === was) holder.deleteRule(i);
      else if (rule.cssRules?.length) narrow(rule, only);
    } else if (GROUPS.includes(kind)) narrow(rule as CSSGroupingRule, only);
    else holder.deleteRule(i);
  }
}

/** The text of the `<style>` elements beside a component's template. */
export const componentCss = (parsed: Element): string =>
  [...parsed.querySelectorAll(':scope > style')].map((s) => s.textContent).join('\n');

const made = new Map<string, { source: string; sheet: CSSStyleSheet | null }>();

function scopedSheet(name: string, source: string): CSSStyleSheet | null {
  const css = /<style/i.test(source) ? componentCss(componentBody(source)) : '';
  if (!css.trim()) return null;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  narrow(sheet, `:where([${FILE}="${CSS.escape(`components/${name}.html`)}"])`);
  return sheet;
}

/** At most one sheet for each component of this page. */
function sheetOf(name: string, source: string) {
  const known = made.get(name);
  if (known?.source === source) return known.sheet;
  const sheet = scopedSheet(name, source);
  made.set(name, { source, sheet });
  return sheet;
}

// Each immutable dictionary lives as long as its slot in the worker frame.
const versions = new WeakMap<Record<string, string>, CSSStyleSheet[]>();

function sheetsFor(components: Record<string, string>) {
  for (const name of made.keys()) if (!Object.hasOwn(components, name)) made.delete(name);
  return Object.keys(components)
    .sort()
    .flatMap((name) => sheetOf(name, components[name] ?? '') ?? []);
}

/** Attaches the styles of these components, after the design's shared styles, in name order. */
export function adoptStyles(components: Record<string, string>, reuse: boolean) {
  const next = versions.get(components) ?? sheetsFor(components);
  if (reuse) versions.set(components, next);
  const now = document.adoptedStyleSheets;
  if (next.length !== now.length || next.some((sheet, i) => now[i] !== sheet)) document.adoptedStyleSheets = next;
}

function styleSheet(): HTMLStyleElement {
  const existing = document.getElementById('bd-css');
  if (existing) return existing as HTMLStyleElement;
  const style = document.createElement('style');
  style.id = 'bd-css';
  document.head.append(style);
  return style;
}

/** Styles that are the same as before are left alone, so they are not parsed again. */
export function setStyles(css: string) {
  const style = styleSheet();
  if (style.textContent !== css) style.textContent = css;
}
