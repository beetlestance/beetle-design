/* Offsets on an element that is not positioned, which do nothing. An element some rule of the page
   positions, under another size, theme or state, is left out: its offsets are for then. */
import type { IdleStyle } from '../styles-protocol.js';
import { STYLE_IDLE_MAX } from '../styles-protocol.js';
import { styleOf } from './measures.js';
import { anchorOf } from './problem.js';

const OFFSETS = ['top', 'right', 'bottom', 'left'] as const;
const POINTED = /:(hover|active|focus(-visible|-within)?)/g;

/** The selectors of every rule that positions something. */
function positioning(rules: CSSRuleList, into: string[]) {
  for (const rule of rules) {
    if (rule instanceof CSSStyleRule) {
      const position = rule.style.position;
      if (position && position !== 'static') into.push(rule.selectorText.replace(POINTED, ''));
    }
    const inner = (rule as { cssRules?: CSSRuleList }).cssRules;
    if (inner?.length) positioning(inner, into);
  }
}

const matchesOne = (el: Element, selector: string) => {
  try {
    return el.matches(selector);
  } catch {
    return false;
  }
};

export function idleOffsets(elements: readonly Element[], screenPath: string): IdleStyle[] {
  let selectors: string[] | undefined;
  const positionedElsewhere = (el: Element) => {
    if (!selectors) {
      selectors = [];
      for (const sheet of document.styleSheets) positioning(sheet.cssRules, selectors);
    }
    return selectors.some((selector) => matchesOne(el, selector));
  };
  const out = new Map<string, IdleStyle>();
  for (const el of elements) {
    const style = styleOf(el);
    if (style.position !== 'static') continue;
    const properties = OFFSETS.filter((side) => style[side] !== 'auto');
    if (properties.length === 0 || positionedElsewhere(el)) continue;
    const key = properties.join(' ');
    const seen = out.get(key);
    if (seen) seen.count += 1;
    else out.set(key, { properties, count: 1, anchor: anchorOf(el, screenPath) ?? undefined });
  }
  return [...out.values()].slice(0, STYLE_IDLE_MAX);
}
