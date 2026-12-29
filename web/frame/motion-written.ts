/* The variables a part's style names where it says how the part moves. */
import { appliesIn, elementOf, pageRules } from './inspect.js';
import type { Written } from './motion-facts.js';

const MOVES = ['transition', 'transition-duration', 'transition-delay', 'transition-timing-function', 'animation'];
const TIMED = [...MOVES, 'animation-duration', 'animation-delay', 'animation-timing-function'];
const STATE = /:(hover|active|focus(-visible|-within)?|disabled)/g;

/** Whether a rule's selector picks the element, in any of its states. */
function picks(el: Element, selector: string): boolean {
  try {
    return el.matches(selector) || appliesIn(el, selector, STATE);
  } catch {
    return false;
  }
}

/** The variables a rule names where it says how something moves. */
function namedIn(rule: CSSStyleRule): string[] {
  const said = TIMED.map((property) => rule.style.getPropertyValue(property)).join(' ');
  return Array.from(said.matchAll(/var\(\s*--([\w-]+)/g), ([, name]) => name as string);
}

export function writtenOn(el: Element, rules: CSSStyleRule[]): Set<string> {
  const names = new Set<string>();
  for (const rule of rules) {
    const found = namedIn(rule);
    if (found.length > 0 && picks(el, rule.selectorText)) for (const name of found) names.add(name);
  }
  return names;
}

const LAYER = /::view-transition-(?:group|image-pair|old|new)\(\s*([^)]*?)\s*\)/g;

/** Whether a rule styles the layers of this name: by the name, `*`, or a class the part gives. */
function styles(selector: string, name: string, classes: string[]): boolean {
  return [...selector.matchAll(LAYER)].some(([, asked = '']) => {
    const [first, ...rest] = asked.split('.');
    return (first === '' || first === '*' || first === name) && rest.every((c) => classes.includes(c));
  });
}

function writtenOnLayers(name: string, el: Element | null, rules: CSSStyleRule[]): string[] {
  const given = el ? getComputedStyle(el).getPropertyValue('view-transition-class') : '';
  const classes = given.split(/\s+/);
  return rules.filter((rule) => styles(rule.selectorText, name, classes)).flatMap(namedIn);
}

/** A move from screen to screen goes by the design's own two variables (transition.ts). */
const PAGE = new Set(['motion-move', 'motion-ease']);

export function writtenIn(screenPath: string): Written {
  let rules: CSSStyleRule[] | undefined;
  return ({ kind, part, name }) => {
    const el = (part && elementOf(screenPath, part)) ?? null;
    const own = el ? writtenOn(el, (rules ??= pageRules())) : new Set<string>();
    const layers = kind === 'page' ? 'root' : name;
    if (!layers) return own;
    const onLayers = writtenOnLayers(layers, el, (rules ??= pageRules()));
    return new Set([...(kind === 'page' ? PAGE : own), ...onLayers]);
  };
}
