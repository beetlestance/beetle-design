/* What one state of a screen puts on the page, as far as the files alone say: its words, the values
   and names it binds, its pictures and controls, with components in place and the elements of other
   states left out. Wrappers, classes and element ids are not in it, so markup moved into another
   screen's file reads the same. What a style rule hides is still in it. It only narrows which states a moved one could be; whether two are
   drawn the same is the browser's to find (docs/system/designs.md#states-that-moved). */
import { contentOf, folderStates, pageOf } from '@beetle-design/contracts/folders';
import { statesNamed } from '@beetle-design/contracts/address';
import { ATTR_PREFIX, usedBy, KIND_ATTR, PROP_PREFIX } from '@beetle-design/contracts/attributes';
import type { Element } from './design-html.js';
import { drawnIn } from './handoff-parts.js';
import type { Version } from './screen-differs.js';

const deepest = 8;
const mostSaid = 20_000;
/** A list's rows are read this far; the drawing reads them all. */
const mostRows = 50;

interface At {
  /** The `data` around the element, and the list item it is in. */
  base: readonly string[];
  item?: unknown;
  /** The use that placed this component, and what it gives the slots. */
  use?: Element | undefined;
  /** The properties that use takes from content, each with where it reads. */
  fed?: ReadonlyMap<string, { key: string; from: At }>;
  given: ReadonlyMap<string, { elements: Element[]; from: At }>;
  depth: number;
}

const get = (o: unknown, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>(
      (at, k) => (at && typeof at === 'object' && Object.hasOwn(at, k) ? Reflect.get(at, k) : undefined),
      o,
    );

interface Reading {
  version: Version;
  state: string;
  fixture: unknown;
  schema: unknown;
  said: string[];
}

function valueOf({ fixture, schema }: Reading, key: string, at: At): unknown {
  const own = at.item === undefined ? undefined : get(at.item, key);
  if (own !== undefined) return own;
  const full = [...at.base, key].join('.');
  return get(fixture, full) ?? get(schema, `properties.${full.replaceAll('.', '.properties.')}.default`);
}

/** Not on the page in this state. */
function absent(reading: Reading, el: Element, at: At): boolean {
  if (el.tag === 'template' || el.tag === 'style' || el.attrs.has('hidden')) return true;
  const when = el.attrs.get('data-when');
  if (when === undefined) return false;
  const states = statesNamed(when);
  if (states) return !states.includes(reading.state);
  const list = valueOf(reading, when.replace(/^empty:/, ''), { ...at, item: undefined });
  return Array.isArray(list) && list.length > 0;
}

function say(reading: Reading, kind: string, value: unknown) {
  for (const word of String(value ?? '').split(/\s+/))
    if (word && reading.said.length < mostSaid) reading.said.push(`${kind}${word}`);
}

const READ = ['alt', 'placeholder', 'value', 'aria-label', 'title', 'src', 'type'];

/** What a `data-attr-*` comes to: content, or what the use says or takes from content. */
function filled(reading: Reading, value: string, at: At): unknown {
  if (!value.startsWith(PROP_PREFIX)) return valueOf(reading, value, at);
  const prop = value.slice(PROP_PREFIX.length);
  const fed = at.fed?.get(prop);
  return fed ? valueOf(reading, fed.key, fed.from) : at.use?.attrs.get(prop);
}

/** The properties a use takes from content, also those handed on from the use around it. */
function fedBy(use: Element, at: At) {
  return new Map(
    [...use.attrs].flatMap(([name, value]): [string, { key: string; from: At }][] => {
      if (!name.startsWith(ATTR_PREFIX)) return [];
      const handed = value.startsWith(PROP_PREFIX);
      const fed = handed ? at.fed?.get(value.slice(PROP_PREFIX.length)) : { key: value, from: at };
      return fed ? [[name.slice(ATTR_PREFIX.length), fed]] : [];
    }),
  );
}

function attributes(reading: Reading, el: Element, at: At) {
  for (const [name, value] of el.attrs) {
    if (READ.includes(name)) say(reading, `${name}:`, value);
    else if (name === 'data-v') say(reading, 'value:', valueOf(reading, value, at));
    else if (name.startsWith(ATTR_PREFIX)) {
      say(reading, `${name.slice(ATTR_PREFIX.length)}:`, filled(reading, value, at));
    } else if (name.startsWith('data-mark-') && statesNamed(value)?.includes(reading.state))
      say(reading, 'mark:', name.slice('data-mark-'.length));
  }
}

/** What a use gives, by the slot each thing says. */
function slotsOf(use: Element, from: At) {
  const given = new Map<string, { elements: Element[]; from: At }>();
  for (const child of use.children) {
    const name = child.attrs.get('slot');
    if (name === undefined) continue;
    const found = given.get(name);
    if (found) found.elements.push(child);
    else given.set(name, { elements: [child], from });
  }
  return given;
}

function place(reading: Reading, use: Element, at: At) {
  const { files, memo } = reading.version;
  const text = files.get(`components/${usedBy(use.tag)}.html`);
  if (text === undefined || at.depth >= deepest) return;
  const root = memo.elements(text).find((e) => e.tag === 'template')?.children[0];
  if (!root) return;
  const data = use.attrs.get('data');
  const base = data === undefined ? at.base : [...at.base, data];
  const item = data === undefined || at.item === undefined ? at.item : get(at.item, data);
  visit(reading, root, { base, item, use, fed: fedBy(use, at), given: slotsOf(use, at), depth: at.depth + 1 });
}

function rows(reading: Reading, list: Element, key: string, at: At) {
  // A list in a row reads the row's own items.
  const items = valueOf(reading, key, at);
  for (const item of Array.isArray(items) ? items.slice(0, mostRows) : [])
    for (const child of list.children) visit(reading, child, { ...at, item });
}

/** What the use gives the slot, else the slot's own content. */
function slot(reading: Reading, el: Element, at: At) {
  const found = el.attrs.has('name') ? at.given.get(el.attrs.get('name') ?? '') : undefined;
  if (!found) {
    say(reading, '', el.text);
    for (const child of el.children) visit(reading, child, at);
    return;
  }
  for (const child of found.elements) visit(reading, child, found.from);
}

/** What the element itself says. */
function own(reading: Reading, el: Element, at: At) {
  attributes(reading, el, at);
  // A list's own element keeps its rows.
  const key = el.attrs.has('data-each') ? undefined : el.attrs.get('data-text');
  say(reading, '', key === undefined ? el.text : valueOf(reading, key, at));
  if (CONTROLS.includes(el.tag)) say(reading, 'control:', el.tag);
}

const CONTROLS = ['input', 'textarea', 'select'];

function visit(reading: Reading, el: Element, at: At): void {
  if (reading.said.length >= mostSaid || absent(reading, el, at)) return;
  if (at.use && !drawnIn(el, at.use)) return;
  if (usedBy(el.tag) !== undefined) return place(reading, el, at);
  if (el.tag === 'slot') return slot(reading, el, at);
  own(reading, el, at);
  if (el.tag === 'svg') return say(reading, 'svg:', drawingIn(el, at.use));
  const each = el.attrs.get('data-each');
  if (each !== undefined) return rows(reading, el, each, at);
  for (const child of el.children) visit(reading, child, at);
}

/** A drawing's shapes, without the ids its elements were given. */
function drawingIn(svg: Element, use: Element | undefined): string {
  const inside = (el: Element): string => {
    const attrs = [...el.attrs].filter(([name]) => !['data-id', 'class', KIND_ATTR].includes(name));
    const drawn = use ? el.children.filter((child) => drawnIn(child, use)) : el.children;
    return `${el.tag}(${attrs.join()})${drawn.map(inside).join('')}`;
  };
  return inside(svg).replace(/\s+/g, '_').slice(0, 2000);
}

interface Opened {
  /** The words of the screen in the state, in each content profile, in no order. */
  words: [profile: string, said: string[]][];
  /** What is particular to the element the state opens: the style rules that name it and what it
      holds. Empty where there is nothing of either. */
  opened: string;
}

/** The elements of the screen, its components' too, that carry this `data-id`. */
function targets(version: Version, sources: readonly string[], id: string): Element[] {
  return sources.flatMap((text) => version.memo.elements(text).filter((el) => el.id === id));
}

export interface StateEntry {
  screen: string;
  state: string;
  open: string | undefined;
  profiles: readonly string[];
}

export function saidBy(version: Version, { screen, state, open, profiles }: StateEntry, sources: string[]): Opened {
  const { files, memo } = version;
  const json = (path: string) => memo.json(files.get(path) ?? 'null').value;
  const data = folderStates(files, screen)?.find((s) => s.id === state)?.data ?? [];
  const reading = (profile: string): Reading => ({
    version,
    state,
    fixture: contentOf(files, { screen, profile, data }, json),
    schema: json('content.schema.json'),
    said: [],
  });
  const top: At = { base: [], given: new Map(), depth: 0 };
  const page = pageOf(files, screen, state) ?? files.get(`screens/${screen}.html`) ?? '';
  const roots = memo.elements(page).filter((el) => !el.parent);
  const words = profiles.map((profile): Opened['words'][number] => {
    const one = reading(profile);
    for (const el of roots) visit(one, el, top);
    return [profile, one.said];
  });
  if (open === undefined) return { words, opened: '' };
  const held = reading(profiles[0] ?? '');
  for (const el of targets(version, sources, open)) visit(held, el, top);
  const named = new RegExp(`\\[data-id=(["']?)${open.replace(/[^\w-]/g, '')}\\1\\]`);
  const rules = version
    .sheet()
    .filter(({ rule }) => named.test(rule.selector))
    .map(({ rule }) => `${rule.context}{${rule.body.replace(/\s+/g, '')}}`);
  const particular = rules.length + held.said.length > 0;
  return { words, opened: particular ? JSON.stringify([rules.sort(), held.said.sort()]) : '' };
}
