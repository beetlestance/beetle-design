/* One use drawn by itself. Where it stands it reads a list's row, the `data` around it and what the
   enclosing component says and gives its slots; here each is resolved as the frame would
   (frame/render.ts): slot content becomes what it says, and a row becomes content of its own. */
import { drawnForKind, isBooleanAttribute, KIND_ATTR, usedBy } from '@beetle-design/contracts/attributes';
import type { LoadPayload } from '../../../frame/protocol.js';
import { fillFromUse, setFilled, setVars } from '../../../frame/fill.js';
import { contentOf, DesignError, reasonOf } from '../../../frame/render.js';
import { ATTR_PREFIX, PROP_PREFIX, VARS_ATTR } from '@beetle-design/contracts/attributes';
import { within, type Context, type Sample } from './componentUses.js';
import { parseComponent, parseMarkup } from './markup.js';
import type { Design } from './model.js';

/** Rows of a slot's list written out; more would not be seen. */
const MOST_ROWS = 20;

export interface Resolved {
  markup: string;
  /** Content this use alone reads, and its schema, by the name it reads it under. */
  content: Record<string, unknown>;
  schema: Record<string, unknown>;
}

interface Resolving {
  p: LoadPayload;
  out: Resolved;
  /** The kind being drawn, to name its rows. */
  k: number;
  rows: number;
}

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** The content with the row's item laid over it where the list's surroundings read. */
function laid(content: unknown, path: string[], item: unknown): Record<string, unknown> {
  const [step, ...rest] = path;
  if (step === undefined) return { ...record(content), ...record(item) };
  return { ...record(content), [step]: laid(record(content)[step], rest, item) };
}

/** The `data` a use reads under: as written around it, and in a row under a name of its own, whose
    content is the design's with that row's item in place. */
function dataOf(r: Resolving, chain: string[], { list }: Context): string {
  if (!list || !within(list.chain, chain)) return chain.join('.');
  const name = `bdr${r.k}-${r.rows}`;
  r.rows += 1;
  const path = list.chain.flatMap((step) => step.split('.'));
  r.out.content[name] = laid(r.p.fixture, path, list.item);
  r.out.schema[name] = r.p.schema;
  return [name, ...chain].join('.');
}

/** What an element reads where it stands, as `data-text` and its like name it. */
function valueAt(r: Resolving, key: string, { chain, list }: Context): unknown {
  const inRow = list && within(list.chain, chain);
  const own = inRow
    ? chain
        .slice(list.chain.length)
        .flatMap((step) => step.split('.'))
        .reduce<unknown>((at, step) => record(at)[step], list.item)
    : undefined;
  return contentOf(r.p, key, { scope: own, base: chain.join('.') });
}

function needed(r: Resolving, key: string, at: Context): unknown {
  const value = valueAt(r, key, at);
  if (value === undefined)
    throw new DesignError(`content key "${[...at.chain, key].join('.')}" is not in content.schema.json`);
  return value;
}

/** What one content attribute comes to on the copy; false for any other attribute. */
function bind(r: Resolving, copy: Element, name: string, at: Context): boolean {
  const key = copy.getAttribute(name) ?? '';
  if (name === 'data-text') copy.textContent = String(needed(r, key, at));
  else if (name === 'data-v') copy.setAttribute('value', String(valueAt(r, key, at) ?? ''));
  else if (name.startsWith('data-bind-'))
    copy.setAttribute(`data-${name.slice('data-bind-'.length)}`, String(Boolean(valueAt(r, key, at))));
  else if (name === VARS_ATTR) setVars(copy as HTMLElement, needed(r, key, at));
  else if (name === 'data-when') return whenEmpty(r, copy, key, at);
  else if (name.startsWith(ATTR_PREFIX) && !key.startsWith(PROP_PREFIX)) setFilled(copy, name, needed(r, key, at));
  else return false;
  return true;
}

function whenEmpty(r: Resolving, copy: Element, condition: string, at: Context): boolean {
  if (!condition.startsWith('empty:')) return false;
  const items = valueAt(r, condition.slice('empty:'.length), { ...at, list: null });
  if (Array.isArray(items) && items.length > 0) copy.setAttribute('hidden', '');
  return true;
}

/** Writes on the copy what its content attributes say, and takes them off. */
function bound(r: Resolving, copy: Element, at: Context) {
  for (const name of copy.getAttributeNames()) if (bind(r, copy, name, at)) copy.removeAttribute(name);
}

/** What a use takes from content, written on it as plain properties: here it reads no row. */
function said(r: Resolving, use: Element, at: Context) {
  for (const name of use.getAttributeNames()) {
    const key = use.getAttribute(name) ?? '';
    if (!name.startsWith(ATTR_PREFIX) || key.startsWith(PROP_PREFIX)) continue;
    const value = needed(r, key, at);
    use.removeAttribute(name);
    const prop = name.slice(ATTR_PREFIX.length);
    // As the frame has it: no value, no flag.
    if (value !== null && !(isBooleanAttribute(prop) && (value === false || value === '')))
      use.setAttribute(prop, String(value));
  }
}

/** A use inside a slot's content: its `data` in full, and its own slots resolved. */
function nested(r: Resolving, node: Element, copy: Element, at: Context) {
  said(r, copy, at);
  const data = node.getAttribute('data');
  const chain = data === null ? at.chain : [...at.chain, data];
  const full = dataOf(r, chain, at);
  if (full) copy.setAttribute('data', full);
  give(r, node, copy, at);
}

/** What a use gives its slots, resolved, on the copy of it. */
function give(r: Resolving, use: Element, copy: Element, at: Context) {
  for (const child of use.children) if (child.hasAttribute('slot')) copy.append(...written(r, child, at));
}

/** A list in a slot's content, written out row by row. */
function rows(r: Resolving, node: Element, copy: Element, at: Context) {
  const key = copy.getAttribute('data-each') ?? '';
  copy.removeAttribute('data-each');
  bound(r, copy, at);
  // A list in a row reads the row's own items.
  const items = valueAt(r, key, at);
  for (const item of Array.isArray(items) ? items.slice(0, MOST_ROWS) : []) {
    const row = { ...at, list: { chain: at.chain, item } };
    copy.append(...childrenOf(r, node, row));
  }
}

const childrenOf = (r: Resolving, el: Element, at: Context): Node[] =>
  [...el.childNodes].flatMap((child) => written(r, child, at));

/** A slot in what a slot is given is filled from further out. One that says `slot` itself, and one
    without a name, hold what goes into another. */
function passedOn(r: Resolving, place: Element, at: Context): Node[] {
  const name = place.getAttribute('name');
  const given = name === null ? undefined : at.given.get(name);
  const nodes = given ? given.nodes.flatMap((node) => unslotted(r, node, given.from)) : childrenOf(r, place, at);
  const onto = place.getAttribute('slot');
  if (onto === null) return nodes;
  const wrapper = place.ownerDocument.createElement('slot');
  wrapper.setAttribute('slot', onto);
  wrapper.append(...nodes);
  return [wrapper];
}

/** What was given to a slot, no longer saying which. */
function unslotted(r: Resolving, node: Element, at: Context): Node[] {
  const nodes = written(r, node, at);
  for (const one of nodes) if (one.nodeType === 1) (one as Element).removeAttribute('slot');
  return nodes;
}

/** An element of a slot's content with what it says in place. */
function element(r: Resolving, el: Element, at: Context): Element {
  const copy = el.cloneNode(false) as Element;
  // The component's own ids name what is pressed; what a slot is given is another file's.
  copy.removeAttribute('data-id');
  if (at.depth > 0) copy.removeAttribute(KIND_ATTR);
  if (at.depth > 0) fillFromUse(copy, { getAttribute: (prop: string) => at.props.get(prop) ?? null } as Element);
  if (usedBy(copy.localName) !== undefined) nested(r, el, copy, at);
  else if (copy.hasAttribute('data-each')) rows(r, el, copy, at);
  else {
    bound(r, copy, at);
    if (!el.hasAttribute('data-text')) copy.append(...childrenOf(r, el, at));
  }
  return copy;
}

/** What a node of a slot's content comes to. */
function written(r: Resolving, node: Node, at: Context): Node[] {
  if (node.nodeType !== 1) return [node.cloneNode(true)];
  const el = node as Element;
  // Written in a component's template, so for the kind of the use that placed it.
  if (at.depth > 0 && !drawnForKind(el.getAttribute(KIND_ATTR), at.props.get('kind'))) return [];
  return el.localName === 'slot' ? passedOn(r, el, at) : [element(r, el, at)];
}

/** Markup is parsed with its styles under other names (markup.ts); the frame reads it as written. */
const asWritten = (html: string) => html.replace(/\sdata-style=/g, ' style=').replace(/<(\/?)bd-style/g, '<$1style');

/** The use as kind `k` of the page. Throws the reason where something cannot be resolved. */
function resolve(p: LoadPayload, name: string, sample: Sample, k: number): Resolved {
  const r: Resolving = { p, out: { markup: '', content: {}, schema: {} }, k, rows: 0 };
  const use = sample.use.ownerDocument.createElement(`ui-${name}`);
  use.setAttribute('data-id', `bdk${k}`);
  const data = dataOf(r, sample.chain, sample.at);
  if (data) use.setAttribute('data', data);
  for (const [prop, value] of sample.props) use.setAttribute(prop, value);
  for (const { name: attribute, value } of sample.use.attributes)
    if (attribute.startsWith(ATTR_PREFIX) && !value.startsWith(PROP_PREFIX)) use.setAttribute(attribute, value);
  said(r, use, sample.at);
  give(r, sample.use, use, sample.at);
  r.out.markup = asWritten(use.outerHTML);
  return r.out;
}

/** The content's schema with more names to read under. */
export const withSchema = (schema: unknown, more: Record<string, unknown>) => ({
  ...record(schema),
  properties: { ...record(record(schema)['properties']), ...more },
});

/** What a page of a design's components reads, to try it with before it is shown. */
export const trialOf = (design: Design, fixture: Record<string, unknown>): LoadPayload => ({
  key: 0,
  skin: design.file.skins[0]?.id ?? '',
  tokens: design.tokens,
  css: '',
  schema: design.schema,
  components: design.components,
  screen: '',
  screenPath: 'screens/bd component.html',
  fixture,
  open: null,
  run: false,
  pin: false,
});

/** Why this markup would not draw; null when it would. */
export const whyNot = (trial: LoadPayload, html: string): string | null =>
  reasonOf(trial, parseMarkup(html), parseComponent);

/** A kind drawn from the first of its uses that draws by itself; else why the first one does not. */
export function firstDrawable(
  trial: LoadPayload,
  name: string,
  samples: Sample[],
  k: number,
): { sample: Sample; drawn: Resolved } | { reason: string } {
  let reason: string | undefined;
  for (const sample of samples) {
    try {
      const drawn = resolve(trial, name, sample, k);
      const fixture = { ...record(trial.fixture), ...drawn.content };
      const why = whyNot({ ...trial, fixture, schema: withSchema(trial.schema, drawn.schema) }, drawn.markup);
      if (why === null) return { sample, drawn };
      reason ??= why;
    } catch (error) {
      if (!(error instanceof DesignError)) throw error;
      reason ??= error.message;
    }
  }
  return { reason: reason ?? 'Nothing uses it' };
}
