/* How an element answers a pointer and the keyboard. Computed style says only how it looks at rest,
   so the rules for hover, focus and press that reach each element are read too, as declarations:
   what they are called and how they select do not count. */

import type { Boxes } from './seen-boxes.js';

const STATE = /:(hover|focus-visible|focus-within|focus|active)\b/g;
const PSEUDO = /::[a-z-]+(\([^)]*\))?/gi;
const VARIABLE = /var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?))?\)/g;

/** What can hold the focus itself. */
const FOCUSABLE =
  'a[href], area[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [tabindex], [contenteditable]';

interface Answering {
  /** One selector with its states taken out: whom the rule can reach. */
  selector: string;
  required: string | undefined;
  /** It answers only while the element itself has the focus: nothing to one that cannot have it. */
  focused: boolean;
  /** Which states and pseudo-element it was for. */
  states: string;
  /** Its declarations as written: a shorthand that reads a token has no longhands to be read. */
  written: string[];
}

/** The parts of a list at its top level: not inside brackets or quotes. */
function split(text: string, at: ',' | ';'): string[] {
  // Escapes, strings and bracketed parts are taken whole, so that a comma in one does not split.
  const taken = text.replace(/\\.|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, (found) => '_'.repeat(found.length));
  const parts: string[] = [];
  let [depth, from] = [0, 0];
  for (const { 0: c, index } of taken.matchAll(/[()[\],;]/g)) {
    if (c === '(' || c === '[') depth += 1;
    else if (c === ')' || c === ']') depth -= 1;
    else if (c === at && depth === 0) {
      parts.push(text.slice(from, index));
      from = index + 1;
    }
  }
  return [...parts, text.slice(from)].map((part) => part.trim()).filter(Boolean);
}

/** The part of a selector after its last combinator: what it says of the element itself. */
function lastCompound(selector: string): string {
  let [depth, from] = [0, 0];
  for (const { 0: c, index } of selector.matchAll(/\\.|[()[\]\s>+~]/g)) {
    if (c === '(' || c === '[') depth += 1;
    else if (c === ')' || c === ']') depth -= 1;
    else if (depth === 0 && c.length === 1) from = index + 1;
  }
  return selector.slice(from);
}

/** Nested rules name the one around them with `&`. */
const under = (selector: string, parent: string) =>
  parent && selector.includes('&') ? selector.replaceAll('&', `:is(${parent})`) : selector;

type Reach = Pick<Answering, 'selector' | 'required' | 'focused' | 'states'>;

/** Whether a selector asks for the focus, and nothing else, of the very element it reaches. A design's
    bare `:focus-visible` rule reaches every element, wrappers too, and only those that take the
    focus ever show it. */
function onlyFocused(selector: string): boolean {
  const own = lastCompound(selector);
  const asked = [...selector.matchAll(STATE)].map((m) => m[1]);
  if (asked.length === 0 || /:(has|not)\(/.test(own)) return false;
  return asked.every((s) => s === 'focus' || s === 'focus-visible') && [...own.matchAll(STATE)].length === asked.length;
}

// Only index an explicit class on the subject. Keep document queries for
// escaped syntax, scope-sensitive selectors and ambiguous selector lists.
function requiredClass(selector: string): string | undefined {
  if (/[\\&]|:scope|\/\*|[^\x20-\x7e]/i.test(selector)) return;
  const plain = selector.replace(/"[^"]*"|'[^']*'/g, '""');
  if (split(plain, ',').length !== 1) return;
  return /^(?:[a-z][\w-]*)?\.([a-z_][\w-]*)(?=$|[.#:[])/i.exec(lastCompound(plain))?.[1];
}

/* A selector list says the same every time, and the pages of a design share most of them. */
const taken = new Map<string, Reach[]>();
let retained = 0;

/** Each selector of a rule by itself, so that how selectors are grouped does not count. */
function reachOf(list: string): Reach[] {
  let found = taken.get(list);
  if (!found) {
    found = split(list, ',').flatMap((one) => {
      const states = [...one.matchAll(STATE), ...one.matchAll(PSEUDO)].map((m) => m[0]);
      if (states.every((s) => s.startsWith('::'))) return [];
      const selector = one.replace(PSEUDO, '').replace(STATE, ':is(*)');
      return [
        {
          selector,
          required: requiredClass(selector),
          focused: onlyFocused(one),
          states: [...new Set(states)].sort().join(''),
        },
      ];
    });
    const bytes =
      128 +
      list.length * 2 +
      found.reduce((n, r) => n + 128 + 2 * (r.selector.length + r.states.length + (r.required?.length ?? 0)), 0);
    if (retained + bytes > 256 * 1024) {
      taken.clear();
      retained = 0;
    }
    if (bytes <= 256 * 1024) {
      taken.set(list, found);
      retained += bytes;
    }
  }
  return found;
}

export const splitSelectors = (list: string) => split(list, ',');
function read(rules: CSSRuleList, parent: string, out: Answering[] | null, boxes: Boxes) {
  for (const rule of rules) {
    if (rule instanceof CSSMediaRule && !window.matchMedia(rule.conditionText).matches) continue;
    boxes.rule(rule, Boolean(parent));
    boxes.generated.rule(rule, Boolean(parent), splitSelectors);
    if (rule instanceof CSSStyleRule) {
      const selector = under(rule.selectorText, parent);
      const reach = out ? reachOf(selector) : [];
      if (reach.length > 0) {
        const written = split(rule.style.cssText, ';').filter((declared) => !declared.startsWith('--'));
        for (const one of reach) out?.push({ ...one, written });
      }
      read(rule.cssRules, selector, out, boxes);
    } else if ('cssRules' in rule) read((rule as CSSGroupingRule).cssRules, parent, out, boxes);
  }
}

/** Only what `boxes` learns from the rules (seen.ts). */
export function readBoxes(boxes: Boxes) {
  for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) read(sheet.cssRules, '', null, boxes);
}

/** A declaration's value with the tokens it reads in place. */
function resolved(value: string, style: CSSStyleDeclaration, depth = 0): string {
  if (depth > 5 || !value.includes('var(')) return value;
  const next = value.replace(VARIABLE, (_, name: string, other: string | undefined) => {
    const found = style.getPropertyValue(name).trim();
    return found || (other ?? '').trim();
  });
  return resolved(next, style, depth + 1);
}

/** A rule's declarations for an element, one by one, so that how they are spread over rules does
    not count. */
const declarations = ({ written, states }: Answering, computed: CSSStyleDeclaration) =>
  written.map((declared) => `${states} ${resolved(declared, computed)}`);

/** The elements a selector reaches; none for one the browser cannot ask by. */
function reached(selector: string): Iterable<Element> {
  try {
    return document.querySelectorAll(selector);
  } catch {
    return [];
  }
}

export type Interactions = (el: Element, computed: CSSStyleDeclaration) => string[];

function add<K>(map: Map<K, Answering[]>, key: K, rule: Answering) {
  const list = map.get(key);
  if (list) list.push(rule);
  else map.set(key, [rule]);
}

// An invalid selector is ignored, just as in reached().
function matches(el: Element, rule: Answering) {
  try {
    return el.matches(rule.selector);
  } catch {
    return false;
  }
}

/** Match class candidates during the fingerprint walk, only on boxes that
    contribute to it. The browser still evaluates the entire selector. */
export function interactionStyles(boxes: Boxes): Interactions {
  const rules: Answering[] = [];
  for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) read(sheet.cssRules, '', rules, boxes);
  const universal: Answering[] = [];
  const byClass = new Map<string, Answering[]>();
  const byElement = new Map<Element, Answering[]>();
  const queries = new Map<string, Iterable<Element>>();
  for (const rule of rules) {
    if (rule.selector === ':is(*)') {
      universal.push(rule);
      continue;
    }
    if (rule.required && document.compatMode === 'CSS1Compat') {
      add(byClass, rule.required, rule);
      continue;
    }
    const elements = queries.get(rule.selector) ?? reached(rule.selector);
    queries.set(rule.selector, elements);
    for (const el of elements) add(byElement, el, rule);
  }
  return (el, computed) => {
    const found = universal.concat(byElement.get(el) ?? []);
    for (const name of el.classList) {
      const candidates = byClass.get(name);
      if (candidates) for (const rule of candidates) if (matches(el, rule)) found.push(rule);
    }
    if (!found.length) return [];
    const focusable = el.matches(FOCUSABLE);
    const values = found.flatMap((rule) => (rule.focused && !focusable ? [] : declarations(rule, computed)));
    return [...new Set(values)].sort();
  };
}
