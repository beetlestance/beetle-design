/* What one screen of a design is made of: the components it places, also through others, and which
   of its states cannot be drawn. It follows the live frame (web/frame/render.ts) without content: a
   component that is missing, or a state that opens an element the page does not have. */
import type { DesignStates } from '@beetle-design/contracts';
import {
  ATTR_PREFIX,
  drawnForKind,
  emptyRemoves,
  KIND_ATTR,
  PRESS_ATTR,
  PROP_PREFIX,
  textKeyOf,
  usedBy,
  VARS_ATTR,
} from '@beetle-design/contracts/attributes';
import { flatOf, isContentFor } from '@beetle-design/contracts/folders';
import { elementsOf, type Element } from './design-html.js';

export type Files = ReadonlyMap<string, string>;

export interface Parts {
  /** The paths of the components it places. */
  components: Set<string>;
  /** By component path, the `kind`s its uses give; '' for a use that gives none. */
  kinds: Map<string, Set<string>>;
  /** What a state may open: `data-id`s and addresses. Elements in a list's rows have none: each row
      numbers its own. */
  ids: Set<string>;
  /** By address, the element in the file that writes it: an element a component draws is `use/id`,
      and a use's own address names its component's outermost element. */
  addresses: Map<string, { file: string; id: string }>;
  /** The content keys it binds, each with the list whose rows it is in. A row's key is as the row
      names it; `full` is the whole key it falls back to, when `data` makes that another one. */
  bound: { list: string | null; key: string; full?: string }[];
  /** The objects `data` and `data-vars` read from, as whole keys, and where each is read. */
  data: { path: string; read: Read; file: string; line: number; vars?: true }[];
  /** What a use's property says was pressed, as it gives it. */
  presses: { file: string; line: number; value: string }[];
  /** The content that says what was pressed, or `maxlength`: checked against every value it has. */
  fed: { file: string; line: number; name: string; read: Read }[];
  /** A list inside a list inside a list, which is not drawn. */
  deep?: { file: string; line: number };
  /** Why no state of it can be drawn. */
  problem?: string;
}

/** As web/frame/expand.ts, which draws one level of nesting at a time and counts each by itself. */
const deepest = 8;

/** A list whose rows markup is in: its key as written and the `data` around it. */
export interface RowsOf {
  /** As fields are named: `comments`, and `comments.history` for a list in its rows. */
  list: string;
  key: string;
  chain: string[];
}

/** One key of the content as it is read: under `chain`, in the rows of these lists. */
export interface Read {
  key: string;
  chain: string[];
  rows: readonly RowsOf[];
}

/** What binds content: the runtime's `data-text`, `data-v`, `data-bind-*` and `data-each`, and a
    `data-attr-*` that people read. */
const binds = (name: string, value: string) =>
  /^data-(text|v|each|bind-.+)$/.test(name) || textKeyOf(name, value) !== undefined;

/** Where markup is read, as web/frame/render.ts reads it. */
export interface At {
  file: string;
  /** The `data` of the uses around it. */
  chain: string[];
  /** The lists whose rows it is in, the outermost first. */
  rows: readonly RowsOf[];
  depth: number;
  /** What comes before an element's id in its address: '' for the screen's own, `m1/` in a use;
      null under a use without an id, whose elements have none. */
  use: string | null;
  /** The uses whose component's outermost element comes next. */
  stands: string[];
  /** What the use of this component gives its slots. */
  given: Map<string, { elements: Element[]; from: At }>;
  /** The use that placed this component, and the file it is written in. */
  placedBy?: { use: Element; file: string };
  /** The properties that use takes from content, each with where it reads. */
  fed?: ReadonlyMap<string, Fed>;
}

interface Fed {
  key: string;
  from: At;
}

const within = (outer: readonly string[], chain: readonly string[]) => outer.every((step, i) => chain[i] === step);

function bindingOf({ rows, chain }: At, key: string): Parts['bound'][number] {
  const full = [...chain, key].join('.');
  const row = rows.at(-1);
  if (!row || !within(row.chain, chain)) return { list: null, key: full };
  const own = [...chain.slice(row.chain.length), key].join('.');
  return { list: row.list, key: own, ...(own !== full && { full }) };
}

/** What `data` on a use reads, for the checks. */
function dataAt(use: Element, at: At, data: string): Parts['data'][number] {
  const path = [...at.chain, data].join('.');
  return { path, read: { key: data, chain: at.chain, rows: at.rows }, file: at.file, line: use.line };
}

/** An attribute as the frame has it once its component is placed: one that reads a property the use
    takes from content reads that key, where the use is written. */
function placedAttribute(name: string, value: string, at: At): { name: string; value: string; at: At } {
  const press = name === PRESS_ATTR;
  const reads = (press || name.startsWith(ATTR_PREFIX)) && value.startsWith(PROP_PREFIX);
  const fed = reads ? at.fed?.get(value.slice(PROP_PREFIX.length)) : undefined;
  if (!fed) return { name, value, at };
  return { name: press ? `${ATTR_PREFIX}${name}` : name, value: fed.key, at: fed.from };
}

/** The properties a use takes from content, also those handed on from the use around it. */
function fedBy(use: Element, at: At): Map<string, Fed> {
  const fed = new Map<string, Fed>();
  for (const [name, value] of use.attrs) {
    if (!name.startsWith(ATTR_PREFIX)) continue;
    const from = value.startsWith(PROP_PREFIX)
      ? at.fed?.get(value.slice(PROP_PREFIX.length))
      : { key: value, from: at };
    if (from) fed.set(name.slice(ATTR_PREFIX.length), from);
  }
  return fed;
}

/** A press of a component that its use says, written there as it is. */
function pressed(parts: Parts, el: Element, { placedBy, fed }: At) {
  const written = el.attrs.get(PRESS_ATTR);
  if (!placedBy || !written?.startsWith(PROP_PREFIX)) return;
  const prop = written.slice(PROP_PREFIX.length);
  const value = fed?.has(prop) ? undefined : placedBy.use.attrs.get(prop);
  if (value !== undefined) parts.presses.push({ file: placedBy.file, line: placedBy.use.line, value });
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

/** The addresses an element answers to; a list's copies share theirs. */
function addressed(parts: Parts, el: Element, { file, use, stands, rows }: At) {
  if (el.id === undefined) return;
  const own = use === null ? [] : [`${use}${el.id}`];
  for (const name of [...stands, ...own]) parts.addresses.set(name, { file, id: el.id });
  if (rows.length === 0) for (const name of [el.id, ...stands, ...own]) parts.ids.add(name);
}

/** Whether a component's element is drawn for this use; the template's own element always is. */
export const drawnIn = (el: Element, use: Element): boolean =>
  el.parent?.tag === 'template' || drawnForKind(el.attrs.get(KIND_ATTR), use.attrs.get('kind'));

const inTemplate = (el: Element): boolean =>
  el.parent !== undefined && (el.parent.tag === 'template' || inTemplate(el.parent));

/** A component's file as uses of these kinds draw it: without what is only for others, so that a
    change there is none to a screen that does not draw it. */
export function drawnText(text: string, kinds: ReadonlySet<string> | undefined, parse = elementsOf): string {
  if (!kinds || !text.includes(KIND_ATTR)) return text;
  const left = parse(text).filter((el) => {
    const only = el.attrs.get(KIND_ATTR);
    if (only === undefined || el.parent?.tag === 'template' || !inTemplate(el)) return false;
    return ![...kinds].some((kind) => drawnForKind(only, kind));
  });
  let out = '';
  let from = 0;
  for (const el of left.sort((a, b) => a.start - b.start)) {
    // One inside another that is left out has gone with it.
    if (el.start < from) continue;
    out += text.slice(from, el.start);
    from = el.end;
  }
  return out + text.slice(from);
}

/** Where the rows of a `data-each` element are read. */
function rowsIn(parts: Parts, el: Element, key: string, at: At): At {
  const last = at.rows.at(-1);
  if (at.rows.length > 1) parts.deep ??= { file: at.file, line: el.line };
  const under = last && within(last.chain, at.chain) ? [last.list, ...at.chain.slice(last.chain.length)] : at.chain;
  const list = [...under, key].join('.');
  return { ...at, rows: [...at.rows, { list, key, chain: at.chain }] };
}

/** One attribute of an element: the key it binds, and the content a press takes from it. */
function noteAttribute(parts: Parts, el: Element, written: [string, string], at: At) {
  const { name, value, at: from } = placedAttribute(...written, at);
  if (binds(name, value)) parts.bound.push(bindingOf(from, value));
  if (name === VARS_ATTR) parts.data.push({ ...dataAt(el, at, value), vars: true });
  const target = name.slice(ATTR_PREFIX.length);
  // On a use it is a property, read where the component puts it.
  if (usedBy(el.tag) !== undefined || !name.startsWith(ATTR_PREFIX) || !emptyRemoves(target)) return;
  if (value.startsWith(PROP_PREFIX)) return;
  const read = { key: value, chain: from.chain, rows: from.rows };
  parts.fed.push({ file: at.file, line: el.line, name: target, read });
}

/** What an element binds; answers where what is inside it is read. */
function note(parts: Parts, el: Element, at: At): At {
  addressed(parts, el, at);
  pressed(parts, el, at);
  for (const written of el.attrs) noteAttribute(parts, el, written, at);
  const inside = { ...at, stands: [] as string[] };
  const each = el.attrs.get('data-each');
  return each === undefined ? inside : rowsIn(parts, el, each, inside);
}

/** Keeps which `kind`s the uses of a component give it. */
function usedAs(parts: Parts, path: string, use: Element) {
  parts.kinds.set(path, (parts.kinds.get(path) ?? new Set()).add(use.attrs.get('kind') ?? ''));
}

/** What one drawing of a screen leaves out, and hears of each element it draws. */
export interface Walk {
  /** Whether the element, and what is in it, is drawn. */
  drawn: (el: Element, at: At) => boolean;
  element: (el: Element, at: At) => void;
  /** Whether the list the element is, whose rows `at` is in, has any. */
  rows: (at: At) => boolean;
}

function readerOf(files: Files, parse: (text: string) => Element[], walk?: Walk) {
  const parts: Parts = {
    components: new Set(),
    kinds: new Map(),
    ids: new Set(),
    addresses: new Map(),
    bound: [],
    data: [],
    presses: [],
    fed: [],
  };
  const parsed = new Map<string, Element[]>();
  const elementsIn = (path: string, text: string) => {
    const known = parsed.get(path) ?? parse(text);
    parsed.set(path, known);
    return known;
  };

  /** The template's element of a component that is placed; undefined, and why, when it cannot be. */
  const rootOf = (name: string, depth: number): Element | undefined => {
    const path = `components/${name}.html`;
    const text = files.get(path);
    if (text === undefined) {
      parts.problem ??= `component "${name}" not found`;
      return undefined;
    }
    parts.components.add(path);
    if (depth >= deepest) {
      parts.problem ??= `components nest more than ${deepest} deep`;
      return undefined;
    }
    const root = elementsIn(path, text).find((e) => e.tag === 'template')?.children[0];
    if (!root) parts.problem ??= `${path} has no <template> with an element`;
    return root;
  };

  const place = (use: Element, name: string, at: At): void => {
    const root = rootOf(name, at.depth);
    const data = use.attrs.get('data');
    if (data !== undefined) parts.data.push(dataAt(use, at, data));
    if (!root) return;
    const chain = data === undefined ? at.chain : [...at.chain, data];
    const file = `components/${name}.html`;
    usedAs(parts, file, use);
    const address = at.use === null || use.id === undefined ? null : `${at.use}${use.id}`;
    const inside = address === null ? null : `${address}/`;
    const stands = address === null ? at.stands : [...at.stands, address];
    const placedBy = { use, file: at.file };
    const given = slotsOf(use, at);
    const fed = fedBy(use, at);
    visit(root, { ...at, file, chain, depth: at.depth + 1, use: inside, stands, given, placedBy, fed });
  };

  /** A slot: what the use gives it, else its own content; a list around it stays, within its `data`.
      One without a name only holds what goes into another. */
  const slot = (el: Element, at: At): void => {
    const found = el.attrs.has('name') ? at.given.get(el.attrs.get('name') ?? '') : undefined;
    if (!found) return el.children.forEach((child) => visit(child, at));
    const row = at.rows.at(-1);
    const rows = row && within(row.chain, found.from.chain) ? at.rows : found.from.rows;
    return found.elements.forEach((child) => visit(child, { ...found.from, stands: [], rows }));
  };

  const element = (el: Element, at: At): void => {
    const inside = note(parts, el, at);
    walk?.element(el, at);
    if (walk && el.attrs.has('data-each') && !walk.rows(inside)) return;
    for (const child of el.children) visit(child, inside);
  };

  const visit = (el: Element, at: At): void => {
    if (at.placedBy && !drawnIn(el, at.placedBy.use)) return undefined;
    const name = usedBy(el.tag);
    if (name !== undefined) return place(el, name, at);
    if (el.tag === 'slot') return slot(el, at);
    if (el.tag === 'template' || (walk && !walk.drawn(el, at))) return undefined;
    return element(el, at);
  };
  return { parts, visit };
}

/** `parse` may answer from what it has read before; its elements are not changed here. */
export function partsOf(written: Files, screen: string, parse = elementsOf): Parts {
  const files = flatOf(written);
  return readMarkup(files, screen, { markup: files.get(`screens/${screen}.html`) ?? '', parse });
}

/** The same of any markup of the screen, such as one state's page, in a design already read as flat. */
export function readMarkup(
  files: Files,
  screen: string,
  { markup, parse, walk }: { markup: string; parse: (text: string) => Element[]; walk?: Walk },
): Parts {
  const file = `screens/${screen}.html`;
  const { parts, visit } = readerOf(files, parse, walk);
  for (const el of parse(markup))
    if (!el.parent) visit(el, { file, chain: [], rows: [], depth: 0, use: '', stands: [], given: new Map() });
  return parts;
}

/** Why a state cannot be drawn; undefined when nothing says so. */
export function whyNotLoading(parts: Parts, opens: string | undefined): string | undefined {
  if (parts.problem !== undefined) return parts.problem;
  return opens === undefined || parts.ids.has(opens) ? undefined : `no element with data-id "${opens}"`;
}

/** How many screens place a component, also through others. */
export const screensPlacing = (files: Files, component: string): number =>
  [...flatOf(files).keys()]
    .flatMap((path) => /^screens\/(.+)\.html$/.exec(path)?.[1] ?? [])
    .filter((screen) => partsOf(files, screen).components.has(component)).length;

/** A screen's entry of states.json as far as it says how the screen is drawn: its `group` only says
    where the screen is listed, so it changes nothing and lapses no approval. */
export function drawnEntry(entry: unknown): unknown {
  if (typeof entry !== 'object' || entry === null || !('group' in entry)) return entry;
  return Object.fromEntries(Object.entries(entry).filter(([key]) => key !== 'group'));
}

const stateEntry = (files: Files, screen: string) =>
  JSON.stringify(drawnEntry((JSON.parse(files.get('states.json') ?? 'null') as DesignStates | null)?.screens[screen]));

/** What every screen is drawn with: any change to one of these may change any screen. */
const isShared = (path: string) =>
  ['design.json', 'tokens.json', 'content.schema.json'].includes(path) || /^(styles|fixtures)\//.test(path);

/** The files that differ for a screen between two versions of a design: its own, the components
    `parts` names, what every screen shares, and `states.json` when its own entry does. */
export function changedFor(
  screen: string,
  before: Files,
  now: Files,
  { components, kinds }: Pick<Parts, 'components' | 'kinds'>,
): string[] {
  const uses = (path: string) =>
    (isShared(path) && isContentFor(path, screen)) || path === `screens/${screen}.html` || components.has(path);
  const paths = [...new Set([...before.keys(), ...now.keys()])].filter(uses);
  const drawn = (files: Files, path: string) => {
    const text = files.get(path);
    return text === undefined ? text : drawnText(text, kinds.get(path));
  };
  const changed = paths.filter((path) => drawn(before, path) !== drawn(now, path));
  if (stateEntry(before, screen) !== stateEntry(now, screen)) changed.push('states.json');
  return changed.sort();
}
