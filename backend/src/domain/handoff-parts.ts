/* What one screen of a design is made of: the components it places, also through others, and which
   of its states cannot be drawn. It follows the live frame (web/frame/render.ts) without content: a
   component that is missing, or a state that opens an element the page does not have. */
import type { DesignStates } from '@beetle-design/contracts';
import { drawnForKind, KIND_ATTR, PROP_PREFIX, textKeyOf } from '@beetle-design/contracts/attributes';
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
  /** The objects `data` reads from, as whole keys; in a list's rows also as the row names them. */
  data: { path: string; row: { list: string; path: string } | null; file: string; line: number }[];
  /** The `data-go` and `data-move` that read a property of a use, as it gives them. */
  links: { file: string; line: number; name: string; value: string }[];
  /** Why no state of it can be drawn. */
  problem?: string;
}

const deepest = 8;
const mostPlaced = 2000;

/** What binds content: the runtime's `data-k`, `data-v`, `data-bind-*` and `data-each`, and a
    `data-attr-*` that people read. */
const binds = (name: string, value: string) =>
  /^data-(k|v|each|bind-.+)$/.test(name) || textKeyOf(name, value) !== undefined;

/** Where markup is read, as web/frame/render.ts reads it. */
interface At {
  file: string;
  /** The `data` of the uses around it. */
  chain: string[];
  /** The list whose rows it is in, and the `data` around that list. */
  row: { list: string; chain: string[] } | null;
  depth: number;
  /** What comes before an element's id in its address: '' for the screen's own, `m1/` in a use;
      null under a use without an id, whose elements have none. */
  use: string | null;
  /** The uses whose component's outermost element comes next. */
  stands: string[];
  /** What the use of this component gives its slots. */
  given: Map<string, { slot: Element; from: At }>;
  /** The use that placed this component, and the file it is written in. */
  placedBy?: { use: Element; file: string };
}

const within = (outer: readonly string[], chain: readonly string[]) => outer.every((step, i) => chain[i] === step);

function bindingOf({ row, chain }: At, key: string): Parts['bound'][number] {
  const full = [...chain, key].join('.');
  if (!row || !within(row.chain, chain)) return { list: null, key: full };
  const own = [...chain.slice(row.chain.length), key].join('.');
  return { list: row.list, key: own, ...(own !== full && { full }) };
}

/** What `data` on a use reads, for the checks. */
function dataAt(use: Element, at: At, data: string): Parts['data'][number] {
  const chain = [...at.chain, data];
  const row = at.row && within(at.row.chain, chain) ? at.row : null;
  return {
    path: chain.join('.'),
    row: row && { list: row.list, path: chain.slice(row.chain.length).join('.') },
    file: at.file,
    line: use.line,
  };
}

/** A link of a component that its use fills. */
function linked(parts: Parts, el: Element, { placedBy }: At) {
  for (const name of ['data-go', 'data-move']) {
    const written = el.attrs.get(name);
    if (!placedBy || !written?.startsWith(PROP_PREFIX)) continue;
    const value = placedBy.use.attrs.get(written.slice(PROP_PREFIX.length));
    if (value !== undefined) parts.links.push({ file: placedBy.file, line: placedBy.use.line, name, value });
  }
}

const slotsOf = (use: Element, from: At) =>
  new Map(
    use.children.filter((c) => c.tag === 'bd-slot').map((slot) => [slot.attrs.get('name') ?? '', { slot, from }]),
  );

/** The addresses an element answers to; a list's copies share theirs. */
function addressed(parts: Parts, el: Element, { file, use, stands, row }: At) {
  if (el.id === undefined) return;
  const own = use === null ? [] : [`${use}${el.id}`];
  for (const name of [...stands, ...own]) parts.addresses.set(name, { file, id: el.id });
  if (row === null) for (const name of [el.id, ...stands, ...own]) parts.ids.add(name);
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

/** What an element binds; answers where what is inside it is read. */
function note(parts: Parts, el: Element, at: At): At {
  addressed(parts, el, at);
  linked(parts, el, at);
  let inside = { ...at, stands: [] as string[] };
  for (const [name, key] of el.attrs) {
    if (!binds(name, key)) continue;
    if (name !== 'data-each') parts.bound.push(bindingOf(at, key));
    else {
      const list = [...at.chain, key].join('.');
      parts.bound.push({ list: null, key: list });
      inside = { ...inside, row: { list, chain: at.chain } };
    }
  }
  return inside;
}

/** Keeps which `kind`s the uses of a component give it. */
function usedAs(parts: Parts, path: string, use: Element) {
  parts.kinds.set(path, (parts.kinds.get(path) ?? new Set()).add(use.attrs.get('kind') ?? ''));
}

function readerOf(files: Files, parse: (text: string) => Element[]) {
  const parts: Parts = {
    components: new Set(),
    kinds: new Map(),
    ids: new Set(),
    addresses: new Map(),
    bound: [],
    data: [],
    links: [],
  };
  let placed = 0;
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
    placed += 1;
    if (text === undefined) {
      parts.problem ??= `component "${name}" not found`;
      return undefined;
    }
    parts.components.add(path);
    if (depth >= deepest || placed > mostPlaced) {
      parts.problem ??= `components nest more than ${deepest} deep, or there are more than ${mostPlaced}`;
      return undefined;
    }
    const root = elementsIn(path, text).find((e) => e.tag === 'template')?.children[0];
    if (!root) parts.problem ??= `${path} has no <template> with an element`;
    return root;
  };

  const place = (use: Element, at: At): void => {
    const name = use.attrs.get('name') ?? '';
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
    visit(root, { ...at, file, chain, depth: at.depth + 1, use: inside, stands, given: slotsOf(use, at), placedBy });
  };

  /** A slot: what the use gives it, else its own content; a list around it stays, within its `data`. */
  const slot = (el: Element, at: At): void => {
    const found = at.given.get(el.attrs.get('name') ?? '');
    if (!found) return el.children.forEach((child) => visit(child, at));
    const row = at.row && within(at.row.chain, found.from.chain) ? at.row : found.from.row;
    return found.slot.children.forEach((child) => visit(child, { ...found.from, stands: [], row }));
  };

  const visit = (el: Element, at: At): void => {
    if (at.placedBy && !drawnIn(el, at.placedBy.use)) return undefined;
    if (el.tag === 'bd-use') return place(el, at);
    if (el.tag === 'bd-slot') return slot(el, at);
    if (el.tag === 'template') return undefined;
    const inside = note(parts, el, at);
    for (const child of el.children) visit(child, inside);
    return undefined;
  };

  return { parts, visit };
}

/** `parse` may answer from what it has read before; its elements are not changed here. */
export function partsOf(files: Files, screen: string, parse = elementsOf): Parts {
  const { parts, visit } = readerOf(files, parse);
  const file = `screens/${screen}.html`;
  for (const el of parse(files.get(file) ?? ''))
    if (!el.parent) visit(el, { file, chain: [], row: null, depth: 0, use: '', stands: [], given: new Map() });
  return parts;
}

/** Why a state cannot be drawn; undefined when nothing says so. */
export function whyNotLoading(parts: Parts, opens: string | undefined): string | undefined {
  if (parts.problem !== undefined) return parts.problem;
  return opens === undefined || parts.ids.has(opens) ? undefined : `no element with data-id "${opens}"`;
}

/** How many screens place a component, also through others. */
export const screensPlacing = (files: Files, component: string): number =>
  [...files.keys()]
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
  const uses = (path: string) => isShared(path) || path === `screens/${screen}.html` || components.has(path);
  const paths = [...new Set([...before.keys(), ...now.keys()])].filter(uses);
  const drawn = (files: Files, path: string) => {
    const text = files.get(path);
    return text === undefined ? text : drawnText(text, kinds.get(path));
  };
  const changed = paths.filter((path) => drawn(before, path) !== drawn(now, path));
  if (stateEntry(before, screen) !== stateEntry(now, screen)) changed.push('states.json');
  return changed.sort();
}
