/* The parts of a design's styles that can apply to a page: a rule naming a class or an id that the
   page does not have cannot. Whatever is not plainly that is kept, so that a change to it is
   noticed. */

/** Every class and id a page's markup has. */
export interface Names {
  classes: ReadonlySet<string>;
  ids: ReadonlySet<string>;
}

/** One selector of a list; what is in brackets or parentheses asks for nothing by itself. */
function canMatch(selector: string, { classes, ids }: Names): boolean {
  let bare = selector.replace(/\[[^\]]*\]/g, '');
  for (let before = ''; before !== bare;) [before, bare] = [bare, bare.replace(/\([^()]*\)/g, '')];
  // An escaped name is not read here.
  if (bare.includes('\\')) return true;
  return [...bare.matchAll(/([.#])(-?[_a-zA-Z\u00a0-\uffff][-\w\u00a0-\uffff]*)/g)].every(([, sign, name = '']) =>
    (sign === '.' ? classes : ids).has(name),
  );
}

/** Commas inside parentheses or brackets do not end a selector. */
const listOf = (selectors: string) => selectors.split(/,(?![^()[\]]*[)\]])/);

function applying(rules: CSSRuleList, names: Names): string[] {
  return [...rules].flatMap((rule) => {
    if (rule instanceof CSSStyleRule) {
      const nested = 'cssRules' in rule && (rule.cssRules as CSSRuleList).length > 0;
      return nested || listOf(rule.selectorText).some((s) => canMatch(s, names)) ? [rule.cssText] : [];
    }
    if (rule instanceof CSSGroupingRule) {
      const inner = applying(rule.cssRules, names);
      return inner.length > 0 ? [rule.cssText.slice(0, rule.cssText.indexOf('{')), ...inner, '}'] : [];
    }
    return [rule.cssText];
  });
}

const parsed = new Map<string, CSSStyleSheet>();

export function stylesFor(css: string, names: Names): string {
  let sheet = parsed.get(css);
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    parsed.clear();
    parsed.set(css, sheet);
  }
  return applying(sheet.cssRules, names).join('\n');
}

/** Comments, strings, escapes and unquoted addresses, in which braces and semicolons end nothing,
    and the characters that do. */
const TOKEN =
  /\/\*[\s\S]*?(?:\*\/|$)|"(?:[^"\\\n\r\f]|\\[\s\S])*"?|'(?:[^'\\\n\r\f]|\\[\s\S])*'?|(?<![-\w\\])url\(\s*(?![\s"'])(?:[^)\\]|\\[\s\S])*\)?|\\[\s\S]|[{}()[\];]/gi;
const CLOSES: Record<string, string> = { '{': '}', '(': ')', '[': ']' };

/** One rule as written: all of it, or what is before its block, the block and what closes it. */
interface Written {
  text: string;
  block?: { prelude: string; inner: string; end: string };
}

const BLANK = /\/\*[\s\S]*?(?:\*\/|$)/g;
const isAtRule = (text: string) => text.replace(BLANK, '').trimStart().startsWith('@');

/** Follows a bracket; true when it closed the last one open. */
function nest(open: string[], token: string): boolean {
  const closer = CLOSES[token];
  if (closer) open.push(closer);
  if (token !== open.at(-1)) return false;
  open.pop();
  return open.length === 0;
}

/** Where one rule lies in its sheet; `brace` is -1 for one with no block. */
interface Span {
  start: number;
  brace: number;
  close: number;
  end: number;
}

function ruleOf(css: string, { start, brace, close, end }: Span): Written {
  const text = css.slice(start, end);
  if (brace < 0) return { text };
  return {
    text,
    block: { prelude: css.slice(start, brace), inner: css.slice(brace + 1, close), end: css.slice(close, end) },
  };
}

/** The top rules of a style sheet, as written; together they are the whole of it. */
function* written(css: string): Generator<Written> {
  const open: string[] = [];
  let [start, brace] = [0, -1];
  const cut = (end: number, close: number) => {
    const rule = ruleOf(css, { start, brace, close, end });
    [start, brace] = [end, -1];
    return rule;
  };
  for (const { 0: token, index } of css.matchAll(TOKEN)) {
    const top = open.length === 0;
    const closed = nest(open, token);
    if (top && token === '{') brace = index;
    // A rule ends with its block, or an at-rule with its `;`.
    const statement = top && token === ';' && isAtRule(css.slice(start, index));
    if ((closed && brace >= 0) || statement) yield cut(index + 1, index);
  }
  if (start < css.length) yield cut(css.length, css.length);
}

/** A rule's selectors when it is one that only they can bring into play; else undefined. */
function selectorsIn({ prelude, inner }: NonNullable<Written['block']>): string[] | undefined {
  const bare = prelude.replace(TOKEN, (token) => (/^["'/]/.test(token) ? ' ' : token));
  // A nested rule can reach further than its parent; a stray `;` or `}` is for the browser to judge.
  return /^\s*@|[;}]/.test(bare) || inner.includes('{') ? undefined : listOf(bare);
}

/** A group's rules are looked at one by one; the group stays, as a layer's place in the order does. */
const GROUP = /^\s*@(media|supports|container|layer)\b/i;

type Kept = string | { selectors: string[]; text: string } | { head: string; rules: Kept[]; end: string };

export function sorted(css: string): Kept[] {
  return Array.from(written(css), ({ text, block }): Kept => {
    if (!block) return text;
    if (GROUP.test(block.prelude.replace(BLANK, '')))
      return { head: `${block.prelude}{`, rules: sorted(block.inner), end: block.end };
    const selectors = selectorsIn(block);
    return selectors ? { selectors, text } : text;
  });
}

const joined = (rules: Kept[], names: Names): string =>
  rules
    .map((rule) => {
      if (typeof rule === 'string') return rule;
      if ('head' in rule) return `${rule.head}${joined(rule.rules, names)}${rule.end}`;
      return rule.selectors.some((s) => canMatch(s, names)) ? rule.text : '';
    })
    .join('');

let last: { css: string; rules: Kept[] } | undefined;

export const needsRules = (css: string) => last?.css !== css;
export function primeRules(css: string, rules: Kept[]) {
  if (needsRules(css)) last = { css, rules };
}

/** The style sheet without the rules that cannot apply, the rest exactly as written, for a page that
    is drawn with it (`stylesFor` rewrites each rule, which can lose a shorthand holding `var()`). */
export function rulesFor(css: string, names: Names): string {
  if (last?.css !== css) last = { css, rules: sorted(css) };
  return joined(last.rules, names);
}
