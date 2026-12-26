/* How an element answers a pointer and the keyboard. Computed style says only how it looks at rest,
   so the rules for hover, focus and press that reach each element are read too, as declarations:
   what they are called and how they select do not count. */

const STATE = /:(hover|focus-visible|focus-within|focus|active)\b/g;
const PSEUDO = /::[a-z-]+(\([^)]*\))?/gi;
const VARIABLE = /var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?))?\)/g;

/** What can hold the focus itself. */
const FOCUSABLE =
  'a[href], area[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [tabindex], [contenteditable]';

interface Answering {
  /** One selector with its states taken out: whom the rule can reach. */
  selector: string;
  /** It answers only while the element itself has the focus: nothing to one that cannot have it. */
  focused: boolean;
  /** Which states and pseudo-element it was for. */
  states: string;
  /** Its declarations as written: a shorthand that reads a token has no longhands to be read. */
  written: string;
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

type Reach = Pick<Answering, 'selector' | 'focused' | 'states'>;

/** Whether a selector asks for the focus, and nothing else, of the very element it reaches. A design's
    bare `:focus-visible` rule reaches every element, wrappers too, and only those that take the
    focus ever show it. */
function onlyFocused(selector: string): boolean {
  const own = lastCompound(selector);
  const asked = [...selector.matchAll(STATE)].map((m) => m[1]);
  if (asked.length === 0 || /:(has|not)\(/.test(own)) return false;
  return asked.every((s) => s === 'focus' || s === 'focus-visible') && [...own.matchAll(STATE)].length === asked.length;
}

/* A selector list says the same every time, and the pages of a design share most of them. */
const taken = new Map<string, Reach[]>();

/** Each selector of a rule by itself, so that how selectors are grouped does not count. */
function reachOf(list: string): Reach[] {
  let found = taken.get(list);
  if (!found) {
    found = split(list, ',').flatMap((one) => {
      const states = [...one.matchAll(STATE), ...one.matchAll(PSEUDO)].map((m) => m[0]);
      if (states.every((s) => s.startsWith('::'))) return [];
      const selector = one.replace(PSEUDO, '').replace(STATE, ':is(*)');
      return [{ selector, focused: onlyFocused(one), states: [...new Set(states)].sort().join('') }];
    });
    taken.set(list, found);
  }
  return found;
}

function read(rules: CSSRuleList, parent: string, out: Answering[]) {
  for (const rule of rules) {
    if (rule instanceof CSSMediaRule && !window.matchMedia(rule.conditionText).matches) continue;
    if (rule instanceof CSSStyleRule) {
      const selector = under(rule.selectorText, parent);
      const reach = reachOf(selector);
      if (reach.length > 0) out.push(...reach.map((one) => ({ ...one, written: rule.style.cssText })));
      read(rule.cssRules, selector, out);
    } else if ('cssRules' in rule) read((rule as CSSGroupingRule).cssRules, parent, out);
  }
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
  split(written, ';')
    .filter((declared) => !declared.startsWith('--'))
    .map((declared) => `${states} ${resolved(declared, computed)}`);

/** The elements a selector reaches; none for one the browser cannot ask by. */
function reached(selector: string): Iterable<Element> {
  try {
    return document.querySelectorAll(selector);
  } catch {
    return [];
  }
}

export type Interactions = (el: Element) => string[];

/** Reads the page's rules once; answers, for an element, those that answer a hand. */
export function interactionStyles(): Interactions {
  const rules: Answering[] = [];
  for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) read(sheet.cssRules, '', rules);
  const by = new Map<Element, Answering[]>();
  for (const rule of rules)
    for (const el of reached(rule.selector)) {
      if (rule.focused && !el.matches(FOCUSABLE)) continue;
      const found = by.get(el);
      if (found) found.push(rule);
      else by.set(el, [rule]);
    }
  return (el) => {
    const found = by.get(el);
    if (!found) return [];
    const computed = getComputedStyle(el);
    return [...new Set(found.flatMap((rule) => declarations(rule, computed)))].sort();
  };
}
