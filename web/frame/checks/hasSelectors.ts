/* What the page's styles look for with `:has()`: the only way a style outside a hidden part reads
   what is inside it, short of `:empty`. */

import { splitSelectors } from '../seen-interactions.js';

/** The text up to the bracket that closes one already open. */
export function inside(text: string, from: number): string {
  let depth = 1;
  let quote = '';
  for (let i = from; i < text.length; i += 1) {
    const c = text.charAt(i);
    if (c === '\\') i += 1;
    else if (quote) quote = c === quote ? '' : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth += 1;
    else if (c === ')' && (depth -= 1) === 0) return text.slice(from, i);
  }
  return '';
}

/** An element can be asked whether it matches it. */
function asks(selector: string): boolean {
  try {
    document.body.matches(selector);
    return true;
  } catch {
    return false;
  }
}

// Stylesheets used by the worker can outlive a drawing. Reuse only parsed
// selector text, never matched elements or accessibility results.
const parsed = new WeakMap<CSSStyleRule, { text: string; parts: string[] }>();

function relatives(rule: CSSStyleRule) {
  const text = rule.selectorText;
  if (!text.includes(':has(')) return [];
  const saved = parsed.get(rule);
  if (saved?.text === text) return saved.parts;
  const parts = [...text.matchAll(/:has\(/g)].flatMap(({ index }) => splitSelectors(inside(text, index + 5)));
  parsed.set(rule, { text, parts });
  return parts;
}

// Hidden roots stay in the page. A direct child can affect the root, but a
// deeper match can only affect a parent already inside the hidden subtree.
// A simple sibling match cannot reach inside a hidden root at all.
export class HasSelectors {
  private readonly selectors = new Set<string>();
  private readonly descendants = new Set<string>();
  private readonly direct = new Set<string>();

  rule(rule: CSSRule) {
    if (!(rule instanceof CSSStyleRule)) return;
    for (const relative of relatives(rule)) this.add(relative);
  }

  private add(relative: string) {
    // For a simple descendant, one match inside a hidden root preserves
    // :has() for that root and every ancestor. Keep complex matches intact.
    if (/^[a-zA-Z][\w-]*$/.test(relative) && this.descendants.size < 32) {
      this.descendants.add(relative);
      return;
    }
    const selector = relative.replace(/^[>+~]\s*/, '');
    const sibling = /^[+~]/.test(relative);
    if (sibling && /^\.?[\w-]+$/.test(selector)) return;
    // A sibling's direct child can matter only when the sibling is the
    // hidden root itself. Keep matching children of every such root.
    const child = sibling && /^\.?[\w-]+\s*>\s*(\.?[\w-]+)$/.exec(selector);
    if (child) this.direct.add(child[1]!);
    else if (relative.startsWith('>') && !/[>+~\s]/.test(selector.replace(/,\s*/g, ','))) this.direct.add(selector);
    else this.selectors.add(selector);
  }

  matches(hidden: Set<Element>) {
    const selectors = [...this.selectors].filter(asks);
    const found = selectors.length ? [...document.body.querySelectorAll(selectors.join(', '))] : [];
    for (const root of hidden)
      for (const tag of this.descendants) {
        const match = root.querySelector(tag);
        if (match) found.push(match);
      }
    const direct = [...this.direct].filter(asks).join(', ');
    if (direct) {
      for (const root of hidden) for (const child of root.children) if (child.matches(direct)) found.push(child);
    }
    return found;
  }
}
