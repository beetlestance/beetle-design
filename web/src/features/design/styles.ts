/* The parts of a design's styles that can apply to a page: a rule naming a class or an id that the
   page does not have cannot. Whatever is not plainly that is kept, so that a change to it is
   noticed. */

/** Every class and id a page's markup has. */
export interface Names {
  classes: Pick<ReadonlySet<string>, 'has'>;
  ids: Pick<ReadonlySet<string>, 'has'>;
}

/** What a selector asks of a page's markup, read once for all pages; what is in brackets or
    parentheses asks for nothing by itself. */
interface Asked {
  classes: string[];
  ids: string[];
}

function askedBy(selector: string): Asked {
  let bare = selector.replace(/\[[^\]]*\]/g, '');
  for (let before = ''; before !== bare;) [before, bare] = [bare, bare.replace(/\([^()]*\)/g, '')];
  const asked: Asked = { classes: [], ids: [] };
  // An escaped name is not read here.
  if (bare.includes('\\')) return asked;
  for (const [, sign, name = ''] of bare.matchAll(/([.#])(-?[_a-zA-Z\u00a0-\uffff][-\w\u00a0-\uffff]*)/g))
    asked[sign === '.' ? 'classes' : 'ids'].push(name);
  return asked;
}

const canMatch = (asked: Asked, { classes, ids }: Names) =>
  asked.classes.every((name) => classes.has(name)) && asked.ids.every((name) => ids.has(name));

/** Commas inside parentheses or brackets do not end a selector. */
const listOf = (selectors: string) => selectors.split(/,(?![^()[\]]*[)\]])/);

/** Comments, strings, escapes and unquoted addresses, in which braces and semicolons end nothing,
    and the characters that do. */
const TOKEN =
  /\/\*[\s\S]*?(?:\*\/|$)|"(?:[^"\\\n\r\f]|\\[\s\S])*"?|'(?:[^'\\\n\r\f]|\\[\s\S])*'?|(?<![-\w\\])url\(\s*(?![\s"'])(?:[^)\\]|\\[\s\S])*\)?|\\[\s\S]|[{}()[\];]/gi;
const CLOSES: Record<string, string> = { '{': '}', '(': ')', '[': ']' };

/** One rule as written: all of it, or what is before its block, the block and what closes it. */
export interface Written {
  text: string;
  block?: { prelude: string; inner: string; end: string };
}

export const BLANK = /\/\*[\s\S]*?(?:\*\/|$)/g;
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
export function* written(css: string): Generator<Written> {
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
export const GROUP = /^\s*@(media|supports|container|layer)\b/i;

/** A piece of a sheet as written; with selectors, for the pages one of them can match. */
export interface Piece {
  text: string;
  selectors?: Asked[];
}

type Kept = Piece | { head: Piece; rules: Kept[]; end: Piece };

export function sorted(css: string): Kept[] {
  return Array.from(written(css), ({ text, block }): Kept => {
    if (!block) return { text };
    if (GROUP.test(block.prelude.replace(BLANK, '')))
      return { head: { text: `${block.prelude}{` }, rules: sorted(block.inner), end: { text: block.end } };
    const selectors = selectorsIn(block)?.map(askedBy);
    return selectors ? { selectors, text } : { text };
  });
}

const applying = (rules: Kept[], names: Names): Piece[] =>
  rules.flatMap((rule) => {
    if ('head' in rule) return [rule.head, ...applying(rule.rules, names), rule.end];
    return !rule.selectors || rule.selectors.some((s) => canMatch(s, names)) ? [rule] : [];
  });

// A comparison goes back and forth between the sheets of two versions.
let recent: { css: string; rules: Kept[] }[] = [];

function rulesOf(css: string): Kept[] {
  const known = recent.find((sheet) => sheet.css === css) ?? { css, rules: sorted(css) };
  if (recent[0] !== known) recent = [known, ...recent.filter((sheet) => sheet !== known)].slice(0, 2);
  return known.rules;
}

/** The rules that can apply, in order: the same objects for every page of a sheet. */
export const piecesFor = (css: string, names: Names): Piece[] => applying(rulesOf(css), names);

/** The style sheet without the rules that cannot apply, the rest exactly as written, for a page that
    is drawn with it. Keep the original text so the worker and viewer agree across CSS engines. */
export const rulesFor = (css: string, names: Names): string =>
  piecesFor(css, names)
    .map(({ text }) => text)
    .join('');
