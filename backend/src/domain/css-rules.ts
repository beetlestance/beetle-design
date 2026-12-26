/* A design's stylesheets as a list of rules, each with the at-rules around it, and whether a rule's
   selector can match a page that holds a given set of tags, classes, ids and attributes. Enough to
   say which screens a change to the styles may reach: what cannot be read or judged counts as
   reaching every one. Pure. */

/** What no line of a design's styles may do, in `styles/` or in a component's `<style>`: colours are
    tokens, and custom properties live in tokens.json. */
export const styleLineRules: readonly (readonly [RegExp, string])[] = [
  [/#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/, 'names a raw colour; use a token'],
  [/^\s*--[\w-]+\s*:/, 'defines a custom property; tokens live in tokens.json'],
];

export interface Rule {
  /** The at-rules around it, such as `@media (max-width: 1px)`. */
  context: string;
  /** A selector list; an at-rule's own prelude for `@keyframes`, `@font-face` and the like. */
  selector: string;
  body: string;
}

/** What a page can be matched by. */
export interface Vocabulary {
  tags: Set<string>;
  classes: Set<string>;
  ids: Set<string>;
  attributes: Set<string>;
}

const skipString = (text: string, at: number): number => {
  const quote = text[at];
  let i = at + 1;
  while (i < text.length && text[i] !== quote) i += text[i] === '\\' ? 2 : 1;
  return i + 1;
};

/** The text without its comments; strings are left as they are. */
function uncommented(text: string): string {
  let out = '';
  for (let i = 0; i < text.length;) {
    if (text[i] === '"' || text[i] === "'") {
      const end = skipString(text, i);
      out += text.slice(i, end);
      i = end;
    } else if (text.startsWith('/*', i)) {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? text.length : end + 2;
      out += ' ';
    } else out += text[i++];
  }
  return out;
}

const OPENS = '([{';
const CLOSES = ')]}';

/** The first of `stops` outside strings and brackets, from `from`; the text's length if none. */
function outside(text: string, from: number, stops: string): number {
  let depth = 0;
  for (let i = from; i < text.length;) {
    const c = text[i] as string;
    if (c === '"' || c === "'") {
      i = skipString(text, i);
      continue;
    }
    if (depth === 0 && stops.includes(c)) return i;
    if (OPENS.includes(c)) depth += 1;
    else if (CLOSES.includes(c)) depth -= 1;
    i += c === '\\' ? 2 : 1;
  }
  return text.length;
}

interface Block {
  prelude: string;
  /** Undefined for a statement or declaration. */
  body: string | undefined;
}

function blocksOf(text: string): Block[] {
  const out: Block[] = [];
  for (let i = 0; i < text.length;) {
    const stop = outside(text, i, ';{');
    const prelude = text.slice(i, stop).replace(/\s+/g, ' ').trim();
    if (text[stop] === '{') {
      const end = outside(text, stop + 1, '}');
      out.push({ prelude, body: text.slice(stop + 1, end) });
      i = end + 1;
    } else {
      if (prelude) out.push({ prelude, body: undefined });
      i = stop + 1;
    }
  }
  return out;
}

const grouping = /^@(media|supports|container|layer|scope|starting-style|document)\b/i;
const squeeze = (body: string) => body.replace(/\s+/g, ' ').trim();

/** A selector list's parts, split at its top-level commas. */
export function selectorsOf(list: string): string[] {
  const out: string[] = [];
  for (let i = 0; i <= list.length;) {
    const stop = outside(list, i, ',');
    out.push(list.slice(i, stop).trim());
    i = stop + 1;
  }
  return out.filter(Boolean);
}

/** A nested selector with its parent in place. */
function nested(selector: string, parent: string): string {
  if (!parent) return selector;
  const whole = `:is(${parent})`;
  return selectorsOf(selector)
    .map((s) => (s.includes('&') ? s.replaceAll('&', whole) : `${whole} ${s}`))
    .join(', ');
}

function walk(text: string, context: string, parent: string, out: Rule[]): void {
  const declarations: string[] = [];
  const at = out.length;
  for (const { prelude, body } of blocksOf(text)) {
    if (body === undefined) {
      if (prelude.startsWith('@')) out.push({ context, selector: prelude, body: '' });
      else declarations.push(prelude);
    } else if (grouping.test(prelude)) walk(body, `${context} ${prelude}`.trim(), parent, out);
    else if (prelude.startsWith('@')) out.push({ context, selector: prelude, body: squeeze(body) });
    else walk(body, context, nested(prelude, parent), out);
  }
  // A style rule's own declarations come before the rules nested in it.
  if (parent && declarations.length) out.splice(at, 0, { context, selector: parent, body: declarations.join('; ') });
}

export function rulesOf(css: string): Rule[] {
  const out: Rule[] = [];
  walk(uncommented(css), '', '', out);
  return out;
}

/** Pseudo-classes whose argument must itself be able to match. */
const needing = /^(is|where|matches|-webkit-any|-moz-any|has)$/i;

const name = /^(?:[A-Za-z_]|\P{ASCII}|-)(?:[A-Za-z0-9_-]|\P{ASCII})*/u;

/** Whether a page satisfies what a selector asks for. */
export type Matcher = (page: Vocabulary) => boolean;

/** One simple selector read at `at`: where it ends, and what it asks of the page. */
type Step = { end: number; needs?: Matcher } | undefined;

function named(text: string, at: number, has: (page: Vocabulary, found: string) => boolean): Step {
  const found = name.exec(text.slice(at))?.[0];
  return found === undefined ? undefined : { end: at + found.length, needs: (page) => has(page, found) };
}

function attribute(text: string, at: number): Step {
  const end = outside(text, at, ']');
  const found = named(text, at, (page, a) => page.attributes.has(a.toLowerCase()));
  return found && { ...found, end: end + 1 };
}

function pseudo(text: string, at: number): Step {
  const start = text[at] === ':' ? at + 1 : at;
  const found = name.exec(text.slice(start))?.[0];
  if (found === undefined) return undefined;
  const end = start + found.length;
  if (text[end] !== '(') return { end };
  const close = outside(text, end + 1, ')');
  // `:not`, `:nth-child` and their like ask for nothing to be there.
  if (!needing.test(found)) return { end: close + 1 };
  const inner = text.slice(end + 1, close).replace(/(^|,)\s*[>+~]/g, '$1');
  return { end: close + 1, needs: matcherOf(inner) };
}

function simple(text: string, at: number): Step {
  const c = text[at] as string;
  if (' >+~*&'.includes(c)) return { end: at + 1 };
  if (c === '.') return named(text, at + 1, (page, n) => page.classes.has(n));
  if (c === '#') return named(text, at + 1, (page, n) => page.ids.has(n));
  if (c === '[') return attribute(text, at + 1);
  if (c === ':') return pseudo(text, at + 1);
  return named(text, at, (page, n) => page.tags.has(n.toLowerCase()));
}

const always: Matcher = () => true;

/** What one selector asks for, up to where it can no longer be read: the rest is not judged. */
function complexMatcher(selector: string): Matcher {
  // Escapes and namespaces are not judged.
  if (/[\\|]/.test(selector.replace(/\[[^\]]*\]/g, '[x]'))) return always;
  const needs: Matcher[] = [];
  for (let at = 0; at < selector.length;) {
    const step = simple(selector, at);
    if (!step) break;
    if (step.needs) needs.push(step.needs);
    at = step.end;
  }
  return (page) => needs.every((n) => n(page));
}

/** A selector list read once, to be held against many pages. */
export function matcherOf(list: string): Matcher {
  const each = selectorsOf(list).map(complexMatcher);
  return (page) => each.some((matches) => matches(page));
}

/** Whether a selector list can match an element of the page; yes when it cannot be judged. */
export const canMatch = (list: string, page: Vocabulary): boolean => matcherOf(list)(page);
