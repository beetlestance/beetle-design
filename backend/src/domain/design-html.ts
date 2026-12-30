/* A design's markup by element (D2 step 3): every element that can be pointed at carries a short
   `data-id`, unique in its file, so an operation, a comment or a change can name one element. Edits splice the
   source text at the positions the parser reports, so the rest of a file keeps its formatting.
   Pure: text in, text out. */
import { isScriptUrl } from '@beetle-design/contracts/attributes';
import { UNPOINTED_TAGS } from '@beetle-design/contracts/attributes';
import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';
import { isEventHandler } from './event-handlers.js';

type Node = DefaultTreeAdapterMap['childNode'] | DefaultTreeAdapterMap['documentFragment'];
type ParsedElement = DefaultTreeAdapterMap['element'];

/** One element of a file, with where its text lies. */
export interface Element {
  id: string | undefined;
  tag: string;
  attrs: Map<string, string>;
  parent: Element | undefined;
  children: Element[];
  /** Literal text directly inside it, trimmed. */
  text: string;
  start: number;
  end: number;
  /** The end of the start tag; the content starts here. */
  openEnd: number;
  /** The start of the end tag; equal to `end` for a void element. */
  closeStart: number;
  /** Whether the source has its end tag. */
  closed: boolean;
  line: number;
  /** Each attribute's name, start and end, one after the other (attrSpan): a map for each element
      would be a third of what a parsed file holds. */
  spans: readonly (string | number)[];
}

export const idPattern = /^[A-Za-z0-9_-]{1,64}$/;

/* The parser builds a value a character at a time, and V8 keeps every step of that until the string
   is read as a whole. */
function flat(value: string): string {
  value.charCodeAt(0);
  return value;
}

/** Where the attribute's text lies; undefined when the element has none of that name. */
function attrSpan({ spans }: Element, name: string): [number, number] | undefined {
  const at = spans.indexOf(name);
  return at < 0 ? undefined : [spans[at + 1] as number, spans[at + 2] as number];
}

function toElement(node: ParsedElement, parent: Element | undefined): Element | undefined {
  const at = node.sourceCodeLocation;
  if (!at?.startTag) return undefined; // implied by the parser, not in the source
  const attrs = new Map(node.attrs.map((a) => [a.name, flat(a.value)]));
  const spans = Object.entries(at.attrs ?? {}).flatMap(([name, span]) => [name, span.startOffset, span.endOffset]);
  const kids =
    node.nodeName === 'template' ? (node as DefaultTreeAdapterMap['template']).content.childNodes : node.childNodes;
  const text = kids
    .filter((k) => k.nodeName === '#text')
    .map((k) => (k as DefaultTreeAdapterMap['textNode']).value)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    id: attrs.get('data-id'),
    tag: node.tagName,
    attrs,
    parent,
    children: [],
    text,
    start: at.startOffset,
    end: at.endOffset,
    openEnd: at.startTag.endOffset,
    closeStart: at.endTag?.startOffset ?? at.endOffset,
    closed: at.endTag !== undefined,
    line: at.startLine,
    spans,
  };
}

export class MarkupError extends Error {}

const maxDepth = 200;
const kidsOf = (node: Node) => [
  ...('childNodes' in node ? node.childNodes : []),
  ...(node.nodeName === 'template' ? (node as DefaultTreeAdapterMap['template']).content.childNodes : []),
];

/** Every element of a file in document order. Iterative, so deep nesting cannot overflow the
    stack; deeper than 200 is refused. */
export function elementsOf(text: string): Element[] {
  const root = parseFragment(text, { sourceCodeLocationInfo: true });
  const out: Element[] = [];
  const stack: [Node, Element | undefined, number][] = kidsOf(root)
    .reverse()
    .map((n) => [n as Node, undefined, 0]);
  for (let item = stack.pop(); item; item = stack.pop()) {
    const [node, parent, depth] = item;
    if (depth > maxDepth) throw new MarkupError(`nests elements more than ${maxDepth} deep`);
    let next = parent;
    if ('tagName' in node) {
      const el = toElement(node, parent);
      if (el) {
        out.push(el);
        parent?.children.push(el);
        next = el;
      }
    }
    for (const kid of kidsOf(node).reverse()) stack.push([kid as Node, next, depth + 1]);
  }
  return out;
}

const voids = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'track',
  'wbr',
]);

/** Why the parser's tree does not match the source one to one (an end tag left out, elements
    misnested, an element the parser copied or moved); edits splice by position, so such
    markup is refused. */
function placeProblem(el: Element): string | undefined {
  if (!el.closed && !voids.has(el.tag)) return 'has no end tag';
  const p = el.parent;
  if (p && (el.start < p.openEnd || el.end > p.closeStart)) return `is misnested in <${p.tag}>`;
  const prev = p?.children[p.children.indexOf(el) - 1];
  if (prev && prev.end > el.start) return `overlaps <${prev.tag}>`;
  return undefined;
}

export function shapeProblem(elements: readonly Element[]): string | undefined {
  const starts = new Set<number>();
  for (const el of elements) {
    const problem = starts.has(el.start) ? 'is misnested' : placeProblem(el);
    if (problem) return `line ${el.line}: <${el.tag}> ${problem}`;
    starts.add(el.start);
  }
  return undefined;
}

/** `elementsOf` that keeps what it read, so that one text is parsed once: the texts read last, `most`
    characters of them. The elements are shared, so not to be changed. */
export function rememberingParse(most = 1024 * 1024): typeof elementsOf {
  const known = new Map<string, Element[]>();
  let held = 0;
  return (text) => {
    const found = known.get(text);
    const elements = found ?? elementsOf(text);
    // Put last again: the first is the one let go.
    if (found) known.delete(text);
    else held += text.length;
    known.set(text, elements);
    for (const old of known.keys()) {
      if (held <= most || old === text) break;
      known.delete(old);
      held -= old.length;
    }
    return elements;
  };
}

/** The elements of well-shaped markup; refuses any other. `parse` may answer from what it has read. */
export function wellShaped(text: string, parse = elementsOf): Element[] {
  const elements = parse(text);
  const problem = shapeProblem(elements);
  if (problem) throw new MarkupError(problem);
  return elements;
}

function find(text: string, id: string, parse = elementsOf): Element {
  const el = wellShaped(text, parse).find((e) => e.id === id);
  if (!el) throw new MarkupError(`has no element ${id}`);
  return el;
}

const escapeAttr = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** Where a new attribute goes: before the start tag's closing `>` or `/>`. */
function attrInsertAt(text: string, el: Element): number {
  let at = el.openEnd - 1;
  // A `/` ending an unquoted attribute value (`href=/x/`) belongs to the value.
  const lastAttrEnd = Math.max(el.start, ...el.spans.filter((_, i) => i % 3 === 2).map(Number));
  if (text[at - 1] === '/' && lastAttrEnd < at) at -= 1;
  while (at > el.start && /\s/.test(text[at - 1] ?? '')) at -= 1;
  return at;
}

/** Sets or removes one attribute. */
export function setAttribute(text: string, id: string, name: string, value: string | null, parse = elementsOf): string {
  if (name === 'data-id') throw new MarkupError('cannot change data-id');
  const el = find(text, id, parse);
  const span = attrSpan(el, name);
  if (span) {
    if (value === null) {
      let from = span[0];
      while (from > el.start && /\s/.test(text[from - 1] ?? '')) from -= 1;
      return text.slice(0, from) + text.slice(span[1]);
    }
    return `${text.slice(0, span[0])}${name}="${escapeAttr(value)}"${text.slice(span[1])}`;
  }
  if (value === null) return text;
  const at = attrInsertAt(text, el);
  return `${text.slice(0, at)} ${name}="${escapeAttr(value)}"${text.slice(at)}`;
}

export type Where = 'before' | 'after' | 'start' | 'end';

function offsetFor(el: Element, at: Where): number {
  if (el.closeStart === el.end && (at === 'start' || at === 'end'))
    throw new MarkupError(`element ${el.id ?? el.tag} cannot hold children`);
  return { before: el.start, after: el.end, start: el.openEnd, end: el.closeStart }[at];
}

/** Inserts markup next to or inside an element. */
export function insert(text: string, target: string, at: Where, html: string, parse = elementsOf): string {
  if (!wellShaped(html, parse).length) throw new MarkupError('the markup to insert has no element');
  const offset = offsetFor(find(text, target, parse), at);
  return text.slice(0, offset) + html + text.slice(offset);
}

/** Removes an element and, when it stood alone on its line, the line. */
export function remove(text: string, id: string, parse = elementsOf): string {
  const el = find(text, id, parse);
  let from = el.start;
  let to = el.end;
  const lineStart = text.lastIndexOf('\n', from - 1) + 1;
  const lineEnd = text.indexOf('\n', to);
  if (!text.slice(lineStart, from).trim() && !text.slice(to, lineEnd === -1 ? text.length : lineEnd).trim()) {
    from = lineStart;
    to = lineEnd === -1 ? text.length : lineEnd + 1;
  }
  return text.slice(0, from) + text.slice(to);
}

/** Moves an element with its children next to or inside another. */
export function move(text: string, id: string, target: string, at: Where, parse = elementsOf): string {
  const el = find(text, id, parse);
  const markup = text.slice(el.start, el.end);
  const other = find(text, target, parse);
  if (other.start >= el.start && other.end <= el.end) throw new MarkupError(`cannot move ${id} into itself`);
  return insert(remove(text, id, parse), target, at, markup, parse);
}

/** One element's markup with its children. */
export function markupOf(text: string, id: string): { line: number; markup: string } {
  const el = find(text, id);
  return { line: el.line, markup: text.slice(el.start, el.end) };
}

/** The `<script>` that holds a sample's content: data, which nothing runs. */
const isSampleData = (el: Element) =>
  el.tag === 'script' &&
  !el.parent &&
  el.attrs.get('type') === 'application/json' &&
  el.attrs.has('data-sample') &&
  [...el.attrs.keys()].every((name) => name === 'type' || name === 'data-sample');

const inSample = (el: Element): boolean =>
  el.attrs.has('data-sample') || (el.parent !== undefined && inSample(el.parent));

/** Gives every element that can be pointed at and has no `data-id` a short one, unique in the file and none of `beside`;
    answers the text and the ids it gave, in document order. */
export function ensureIds(
  text: string,
  random: () => number,
  beside: readonly string[] = [],
  parse = elementsOf,
): { text: string; given: string[] } {
  const elements = wellShaped(text, parse);
  const taken = new Set([...beside, ...elements.flatMap((e) => (e.id ? [e.id] : []))]);
  // A component's <template> is a wrapper, not an element of the design, and nor is its sample.
  const missing = elements.filter(
    (e) => e.tag !== 'template' && !UNPOINTED_TAGS.has(e.tag) && !inSample(e) && (!e.id || !idPattern.test(e.id)),
  );
  if (!missing.length) return { text, given: [] };
  const fresh = () => {
    for (let size = 3; ; size++)
      for (let tries = 0; tries < 20; tries++) {
        const id = Math.floor(random() * 16 ** size)
          .toString(16)
          .padStart(size, '0');
        if (!taken.has(id)) {
          taken.add(id);
          return id;
        }
      }
  };
  const given = missing.map(() => fresh());
  // Splice from the end of the text, so earlier offsets stay true.
  const order = missing.map((el, i) => ({ el, id: given[i] as string })).sort((a, b) => b.el.start - a.el.start);
  let out = text;
  for (const { el, id } of order) {
    const span = attrSpan(el, 'data-id');
    if (span) out = `${out.slice(0, span[0])}data-id="${id}"${out.slice(span[1])}`;
    else {
      const at = attrInsertAt(out, el);
      out = `${out.slice(0, at)} data-id="${id}"${out.slice(at)}`;
    }
  }
  return { text: out, given };
}

const unsafeTags = new Set([
  'script',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'link',
  'meta',
  'base',
  'form',
]);
function elementProblem(el: Element): string | undefined {
  if (unsafeTags.has(el.tag) && !isSampleData(el)) return `<${el.tag}>`;
  for (const [name, value] of el.attrs) {
    if (isEventHandler(name)) return `the ${name} handler on <${el.tag}>`;
    if (isScriptUrl(value)) return `a script URL in ${name} on <${el.tag}>`;
  }
  return undefined;
}

/** Every rule a markup file breaks, from its parsed elements: shape, repeated ids, scripts,
    handlers, frames and script URLs (designs carry no scripts). */
export function markupProblems(text: string, parse = elementsOf): { line?: number; message: string }[] {
  let elements: Element[];
  try {
    elements = parse(text);
  } catch (e) {
    if (e instanceof MarkupError) return [{ message: e.message }];
    throw e;
  }
  const out: { line?: number; message: string }[] = [];
  const shape = shapeProblem(elements);
  if (shape) out.push({ message: shape });
  const seen = new Set<string>();
  for (const el of elements) {
    if (el.id && seen.has(el.id)) out.push({ line: el.line, message: `repeats element id ${el.id}` });
    if (el.id) seen.add(el.id);
    const unsafe = elementProblem(el);
    if (unsafe) out.push({ line: el.line, message: `has ${unsafe}; designs carry no scripts` });
  }
  return out.slice(0, 20);
}

/** An element's own shape, for comparing versions: tag, attributes, own text and its children's ids. */
export const signatureOf = (el: Element): string =>
  JSON.stringify([el.tag, [...el.attrs].sort(), el.text, el.children.map((c) => c.id ?? c.tag)]);
