/* How an element answers a pointer and the keyboard. Computed style says only how it looks at rest,
   so the rules for hover, focus and press that reach each element are read too, as declarations:
   what they are called and how they select do not count. */

const STATE = /:(hover|focus-visible|focus-within|focus|active)\b/g;
const PSEUDO = /::[a-z-]+(\([^)]*\))?/gi;
const VARIABLE = /var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?))?\)/g;

interface Answering {
  /** The selector with its states taken out: whom the rule can reach. */
  selector: string;
  /** Which states and pseudo-element it was for. */
  states: string;
  style: CSSStyleDeclaration;
}

/** Nested rules name the one around them with `&`. */
const under = (selector: string, parent: string) =>
  parent && selector.includes('&') ? selector.replaceAll('&', `:is(${parent})`) : selector;

function read(rules: CSSRuleList, parent: string, out: Answering[]) {
  for (const rule of rules) {
    if (rule instanceof CSSMediaRule && !window.matchMedia(rule.conditionText).matches) continue;
    if (rule instanceof CSSStyleRule) {
      const selector = under(rule.selectorText, parent);
      const states = [...selector.matchAll(STATE), ...selector.matchAll(PSEUDO)].map((m) => m[0]);
      if (states.some((s) => !s.startsWith('::')))
        out.push({
          selector: selector.replace(PSEUDO, '').replace(STATE, ':is(*)'),
          states: states.join(''),
          style: rule.style,
        });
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

const declarations = ({ style, states }: Answering, computed: CSSStyleDeclaration) =>
  `${states} ${[...style]
    .filter((name) => !name.startsWith('--'))
    .sort()
    .map((name) => `${name}:${resolved(style.getPropertyValue(name), computed)}`)
    .join(';')}`;

const matches = (el: Element, selector: string) => {
  try {
    return el.matches(selector);
  } catch {
    return false;
  }
};

export type Interactions = (el: Element) => string[];

/** Reads the page's rules once; answers, for an element, those that answer a hand. */
export function interactionStyles(): Interactions {
  const rules: Answering[] = [];
  for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) read(sheet.cssRules, '', rules);
  return (el) => {
    const found = rules.filter((rule) => matches(el, rule.selector));
    if (found.length === 0) return [];
    const computed = getComputedStyle(el);
    return found.map((rule) => declarations(rule, computed)).sort();
  };
}
