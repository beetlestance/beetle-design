/* What the page's styles look for with `:has()`: the only way a style outside a hidden part reads
   what is inside it, short of `:empty`. */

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

/** A selector list's selectors: its commas outside brackets and quotes. */
const listed = (list: string) =>
  list.match(/(?:\\.|"[^"]*"|'[^']*'|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)|[^,()"'\\])+/g) ?? [];

/** An element can be asked whether it matches it. */
function asks(selector: string): boolean {
  try {
    document.body.matches(selector);
    return true;
  } catch {
    return false;
  }
}

/** The selectors inside each `:has()`, without the combinator they start with. */
export class HasSelectors {
  private readonly selectors = new Set<string>();

  rule(rule: CSSRule) {
    if (!(rule instanceof CSSStyleRule)) return;
    const text = rule.selectorText;
    for (const { index } of text.matchAll(/:has\(/g))
      for (const one of listed(inside(text, index + ':has('.length)))
        this.selectors.add(one.trim().replace(/^[>+~]\s*/, ''));
  }

  readable() {
    return [...this.selectors].filter(asks);
  }
}
