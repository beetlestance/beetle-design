/* A component's own `<style>` as the file an app takes (docs/system/designs.md#the-files-an-app-takes):
   the rules the frame would keep (web/frame/scoped.ts), each narrowed to the elements the app marks as
   the component's. No browser is here to parse CSS, so this reads it itself and refuses whatever it
   cannot be sure a browser would read the same way: a rule read otherwise could reach the whole app.

   Format 1. These bytes are what a repository's copy is checked against: never change them, here or
   in scoped-selector.ts. A change is a new format, beside this one. Pure. */
import { narrowed, selectorParts, topLevel } from './scoped-selector.js';

/** A rule with a block, else a declaration or a statement. */
interface Node {
  prelude: string;
  items?: Node[];
}

class Unsafe extends Error {}

const DEEPEST = 16;
/** What a component's file may weigh: narrowing repeats a name at every selector. */
const LARGEST = 512 * 1024;

const closers: Readonly<Record<string, string>> = { '(': ')', '[': ']' };
const NAME = /[\p{L}\p{N}_-]/u;
const SPACE = /[ \t\n\r\f]/;

interface Scan {
  text: string;
  at: number;
  /** What has been read of the rule or declaration under way. */
  chunk: string;
  brackets: string[];
  /** The blocks open, the sheet itself first. */
  open: Node[][];
}

/** A space between two words, none elsewhere: a comment separates words, and nothing else. */
function comment(s: Scan) {
  const end = s.text.indexOf('*/', s.at + 2);
  if (end < 0) throw new Unsafe('leaves a comment open');
  if (NAME.test(s.chunk.at(-1) ?? '') && NAME.test(s.text[end + 2] ?? '')) s.chunk += ' ';
  s.at = end + 2;
}

function string(s: Scan) {
  const quote = s.text[s.at];
  let i = s.at + 1;
  for (; s.text[i] !== quote; i += s.text[i] === '\\' ? 2 : 1)
    if (i >= s.text.length || '\n\r\f'.includes(s.text[i] as string)) throw new Unsafe('leaves a string open');
  s.chunk += s.text.slice(s.at, i + 1);
  s.at = i + 1;
}

function escape(s: Scan) {
  const next = s.text[s.at + 1];
  if (next === undefined || '\n\r\f'.includes(next)) throw new Unsafe('has a backslash that escapes nothing');
  // A function name written with escapes could be `url` unseen.
  if (/^\\[0-9a-zA-Z_-]{1,6}[ \t\n]?[\w-]*\(/.test(s.text.slice(s.at, s.at + 40)))
    throw new Unsafe('writes a function’s name with escapes');
  s.chunk += s.text.slice(s.at, s.at + 2);
  s.at += 2;
}

const local = (address: string) => /^(data:|#)/i.test(address.trim());

/** `url(…)` is read by the browser in a way of its own; only an address inside the page is taken,
    since the frame loads nothing from outside and the app would. */
function url(s: Scan) {
  const rest = s.text.slice(s.at + 1);
  const quoted = /^[ \t\n\r\f]*(["'])/.exec(rest)?.[1];
  if (quoted) {
    const from = rest.indexOf(quoted) + 1;
    if (!local(rest.slice(from, from + 16))) throw new Unsafe('loads something from outside the file with url()');
    s.brackets.push(')');
    s.chunk += '(';
    s.at += 1;
    return;
  }
  const end = rest.indexOf(')');
  const address = rest.slice(0, end);
  if (end < 0 || /["'({}[\]\\]|\/\*/.test(address)) throw new Unsafe('has a url() that cannot be read');
  if (!local(address)) throw new Unsafe('loads something from outside the file with url()');
  s.chunk += `(${address})`;
  s.at += end + 2;
}

function bracket(s: Scan, c: string) {
  if (c === '(' && /(^|[^\p{L}\p{N}_-])url$/iu.test(s.chunk)) return url(s);
  if (c === '(' && /image-set$/i.test(s.chunk)) throw new Unsafe('uses image-set(), which may load from outside');
  const closer = closers[c];
  if (closer) s.brackets.push(closer);
  else if (s.brackets.pop() !== c) throw new Unsafe('closes a bracket it did not open');
  s.chunk += c;
  s.at += 1;
}

const taken = (s: Scan) => {
  const found = s.chunk.trim();
  s.chunk = '';
  return found;
};

function brace(s: Scan, c: string) {
  if (s.brackets.length) throw new Unsafe(`has ${c} inside brackets`);
  const prelude = taken(s);
  const items = s.open.at(-1) as Node[];
  if (c === '{') {
    if (!prelude) throw new Unsafe('has a block without a selector');
    if (s.open.length > DEEPEST) throw new Unsafe(`nests rules more than ${DEEPEST} deep`);
    const node: Node = { prelude, items: [] };
    items.push(node);
    s.open.push(node.items as Node[]);
  } else {
    if (s.open.length === 1) throw new Unsafe('closes a block it did not open');
    if (prelude) items.push({ prelude });
    s.open.pop();
  }
  s.at += 1;
}

/** An empty one is kept: between rules a browser reads it as the start of the next, and drops that. */
function semicolon(s: Scan) {
  if (s.brackets.length) s.chunk += ';';
  else (s.open.at(-1) as Node[]).push({ prelude: taken(s) });
  s.at += 1;
}

/** What a character starts, when it is more than a character of a word. */
const readers: Readonly<Record<string, (s: Scan, c: string) => void>> = {
  '"': string,
  "'": string,
  '\\': escape,
  '(': bracket,
  ')': bracket,
  '[': bracket,
  ']': bracket,
  '{': brace,
  '}': brace,
  ';': semicolon,
};

function plain(s: Scan, c: string) {
  if (s.text.startsWith('<!--', s.at) || s.text.startsWith('-->', s.at))
    throw new Unsafe('has an HTML comment mark outside a string');
  if (!SPACE.test(c)) s.chunk += c;
  else if (s.chunk && !s.chunk.endsWith(' ')) s.chunk += ' ';
  s.at += 1;
}

function step(s: Scan) {
  const c = s.text[s.at] as string;
  if (s.text.startsWith('/*', s.at)) comment(s);
  else (readers[c] ?? plain)(s, c);
}

function read(css: string): Node[] {
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000b\u000e-\u001f\u007f]/.test(css)) throw new Unsafe('holds a control character');
  const sheet: Node[] = [];
  const s: Scan = { text: css, at: 0, chunk: '', brackets: [], open: [sheet] };
  while (s.at < s.text.length) step(s);
  if (s.brackets.length || s.open.length > 1) throw new Unsafe('leaves a bracket or a block open');
  if (s.chunk.trim()) throw new Unsafe('ends with text outside a rule');
  return sheet;
}

/** Groups that only say when their rules apply; every other at-rule is left out, as in the frame. */
const GROUP = /^@(media|supports|container|starting-style)(?![\w-])/i;

/** A theme is `data-theme` in an app, as tokens.css writes it, and `data-skin` in the frame. */
function themed(selector: string): string {
  let [out, from] = ['', 0];
  // `[` itself is not at the top level, so attribute names are found outside strings by hand.
  for (const found of selector.matchAll(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\[\s*data-skin(?![\w-])/g)) {
    if (!found[0].startsWith('[')) continue;
    out += `${selector.slice(from, found.index)}[data-theme`;
    from = found.index + found[0].length;
  }
  return out + selector.slice(from);
}

/** An empty part, or one that ends in a combinator, is no selector; narrowed, it would be one. */
function selector(prelude: string, only: string): string {
  const parts = selectorParts(prelude).map((part) => part.trim());
  const last = (part: string) => [...topLevel(part)].at(-1);
  const hanging = (part: string) => {
    const found = last(part);
    return found !== undefined && '>+~|'.includes(found[0]) && found[1] === part.length - 1;
  };
  if (parts.some((part) => !part || hanging(part))) throw new Unsafe(`has a selector that cannot be read: ${prelude}`);
  return narrowed(themed(prelude), only);
}

interface Writing {
  only: string;
  lines: string[];
  size: number;
}

function line(w: Writing, depth: number, text: string) {
  const written = `${'  '.repeat(depth)}${text}\n`;
  w.size += written.length;
  if (w.size > LARGEST) throw new Unsafe('makes a file larger than 512 KiB');
  w.lines.push(written);
}

interface Where {
  depth: number;
  /** Inside a style rule, where declarations are. */
  styled: boolean;
}

function writeLeaf(w: Writing, prelude: string, { depth, styled }: Where) {
  // A statement such as `@import` is left out.
  if (prelude.startsWith('@')) return;
  if (styled) {
    if (prelude) line(w, depth, `${prelude};`);
  } else throw new Unsafe(prelude ? `has “${prelude.slice(0, 40)}” outside a rule` : 'has a ; outside a rule');
}

/** A group or a style rule with what it holds; answers how many style rules that was. */
function writeBlock(w: Writing, { prelude, items }: Required<Node>, { depth, styled }: Where): number {
  const group = prelude.startsWith('@');
  if (group && !GROUP.test(prelude)) return 0;
  const [start, before] = [w.lines.length, w.size];
  line(w, depth, `${group ? prelude : selector(prelude, w.only)} {`);
  const found = write(w, items, { depth: depth + 1, styled: styled || !group });
  // A group with nothing left in it says nothing.
  if (group && !found && !styled) {
    w.lines.length = start;
    w.size = before;
    return 0;
  }
  line(w, depth, '}');
  return group ? found : found + 1;
}

/** Answers how many style rules were written. */
function write(w: Writing, nodes: readonly Node[], where: Where): number {
  let rules = 0;
  for (const { prelude, items } of nodes)
    if (items) rules += writeBlock(w, { prelude, items }, where);
    else writeLeaf(w, prelude, where);
  return rules;
}

export type ComponentCss =
  /** No text when the style holds no rule that would apply. */
  { ok: true; text?: string } | { ok: false; message: string };

/** Format 1 of a component's file. `name` is the component's, which a design's paths limit to
    `[a-z0-9-]`; `css` is the text of its own `<style>`. */
export function appComponentCss(name: string, css: string): ComponentCss {
  const w: Writing = { only: `:where([data-bd="${name}"])`, lines: [], size: 0 };
  try {
    if (css.length > LARGEST) throw new Unsafe('is larger than 512 KiB');
    if (!write(w, read(css), { depth: 0, styled: false })) return { ok: true };
  } catch (error) {
    if (error instanceof Unsafe) return { ok: false, message: error.message };
    throw error;
  }
  const first = `/* Component "${name}" from Beetle Design, format 1. Written by \`beetle-design sync\`: do not edit. */\n`;
  return { ok: true, text: first + w.lines.join('') };
}
