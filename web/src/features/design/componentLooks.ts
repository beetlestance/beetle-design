/* Whether an element draws a look of its own: a control, a heading, a row or cell, a style written
   on it, or a class that the styles give a colour, font, border, shadow or padding. One that only
   lays things out does not. */

/** Elements that look like something without any class. */
const TAGS: ReadonlySet<string> = new Set(
  'button a input select textarea table tr td th li h1 h2 h3 h4 h5 h6'.split(' '),
);
/** What makes a box of an element, such as a link drawn as a button. */
const BOXED = /^(background(-color|-image)?|border(-(top|right|bottom|left))?(-(color|width|style))?|box-shadow)$/;

const VISUAL =
  /^(color|background(-color|-image)?|font(-family|-size|-weight|-style)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-(color|width|style))?|border(-[a-z]+)*-radius|box-shadow|padding(-[a-z]+)*|text-shadow|text-decoration|text-transform)$/;
/** A value that only takes a look away. */
const NOTHING = /^(none|transparent|inherit|initial|unset|revert|0(px)?( 0(px)?)*)( !important)?$/;

function declarations(rule: CSSStyleRule): [string, string][] {
  return rule.style.cssText.split(';').flatMap((part): [string, string][] => {
    const colon = part.indexOf(':');
    return colon < 0 ? [] : [[part.slice(0, colon).trim(), part.slice(colon + 1).trim()]];
  });
}

const draws = (all: [string, string][], property = VISUAL) =>
  all.some(([name, value]) => property.test(name) && !NOTHING.test(value));

/** Said to screen readers only, so it has no look. */
const unseen = (all: [string, string][]) =>
  all.some(([name]) => name === 'clip' || name === 'clip-path') &&
  all.some(([name, value]) => name === 'position' && value === 'absolute');

/** The states a pointer or the keyboard brings, and the boxes drawn beside an element. */
const PASSING = /::[\w-]+(\([^)]*\))?|:(hover|focus-visible|focus-within|focus|active|before|after)(?![-\w])/g;

/** A selector list's selectors, and of one selector its last compound, the element it styles. */
const listOf = (selectors: string) => selectors.split(/,(?![^()[\]]*(?:\([^()]*\))?[^()[\]]*[)\]])/);

function subjectOf(selector: string): string {
  let depth = 0;
  let from = 0;
  for (let i = 0; i < selector.length; i += 1) {
    const c = selector[i] as string;
    if (c === '(' || c === '[') depth += 1;
    else if (c === ')' || c === ']') depth -= 1;
    else if (depth === 0 && ' >+~'.includes(c)) from = i + 1;
  }
  return selector.slice(from);
}

function classesOf(selector: string): string[] {
  let subject = subjectOf(selector).replace(/\[[^\]]*\]/g, '');
  for (let before = ''; before !== subject;)
    [before, subject] = [subject, subject.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '')];
  return [...subject.matchAll(/\.(-?[_a-zA-Z][-\w]*)/g)].map(([, name = '']) => name);
}

export interface Rules {
  /** By class, the selectors that give an element with it a look, and a box. */
  drawn: Map<string, string[]>;
  boxed: Map<string, string[]>;
  unseen: Set<string>;
}

function add(by: Map<string, string[]>, selectors: string) {
  for (const selector of listOf(selectors).map((s) => s.replace(PASSING, '').trim()))
    for (const name of classesOf(selector)) {
      const list = by.get(name);
      if (list) list.push(selector);
      else by.set(name, [selector]);
    }
}

function readRule(rules: Rules, rule: CSSStyleRule, outer: string) {
  const said = outer ? rule.selectorText.replaceAll('&', `:is(${outer})`) : rule.selectorText;
  const all = declarations(rule);
  if (unseen(all)) for (const s of listOf(said)) for (const name of classesOf(s)) rules.unseen.add(name);
  else if (draws(all)) add(rules.drawn, said);
  if (draws(all, BOXED)) add(rules.boxed, said);
  if (rule.cssRules?.length) read(rules, rule.cssRules, said);
}

function read(rules: Rules, list: CSSRuleList, outer: string) {
  for (const rule of list)
    if (rule instanceof CSSStyleRule) readRule(rules, rule, outer);
    else if (rule instanceof CSSGroupingRule) read(rules, rule.cssRules, outer);
}

export function rulesOf(css: string): Rules {
  const rules: Rules = { drawn: new Map(), boxed: new Map(), unseen: new Set() };
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  read(rules, sheet.cssRules, '');
  return rules;
}

function matches(el: Element, selector: string): boolean {
  try {
    return el.matches(selector);
  } catch {
    // Left unreadable by taking a state out of it.
    return false;
  }
}

/** A `style` attribute, renamed when read (markup.ts). Custom properties alone only size or place. */
const written = (el: Element, property?: RegExp) =>
  draws(
    (el.getAttribute('data-style') ?? '').split(';').map((part) => {
      const [name = '', ...value] = part.split(':');
      return [name.trim(), value.join(':').trim()];
    }),
    property,
  );

const byClass = (el: Element, by: Map<string, string[]>): boolean =>
  [...el.classList].some((name) => by.get(name)?.some((s) => matches(el, s)));

/** Drawn as a box: by its classes or its own `style`. */
export const isBoxed = (el: Element, rules: Rules) => written(el, BOXED) || byClass(el, rules.boxed);

/** False for an element that only lays out, holds words or is not seen. */
export function hasLook(el: Element, rules: Rules): boolean {
  if (el.localName === 'bd-use' || el.localName === 'bd-slot') return false;
  if ([...el.classList].some((name) => rules.unseen.has(name))) return false;
  return TAGS.has(el.localName) || written(el) || byClass(el, rules.drawn);
}
