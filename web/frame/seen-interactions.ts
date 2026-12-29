/* The rules of the page's stylesheets as far as `boxes` learns from them (seen.ts), and selector lists
   taken apart. */

import type { Boxes } from './seen-boxes.js';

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

export const splitSelectors = (list: string) => split(list, ',');
function read(rules: CSSRuleList, nested: boolean, boxes: Boxes) {
  for (const rule of rules) {
    if (rule instanceof CSSMediaRule && !window.matchMedia(rule.conditionText).matches) continue;
    boxes.rule(rule, nested);
    boxes.generated.rule(rule, nested, splitSelectors);
    if (rule instanceof CSSStyleRule) read(rule.cssRules, true, boxes);
    else if ('cssRules' in rule) read((rule as CSSGroupingRule).cssRules, nested, boxes);
  }
}

/** Only what `boxes` learns from the rules (seen.ts). */
export function readBoxes(boxes: Boxes) {
  for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) read(sheet.cssRules, false, boxes);
}
