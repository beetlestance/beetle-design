/* What one screen of a design is made of: the components it places, also through others, and which
   of its states cannot be drawn. It follows the live frame (web/frame/render.ts) without content: a
   component that is missing, or a state that opens an element the page does not have. */
import type { DesignStates } from '@beetle-design/contracts';
import { elementsOf, type Element } from './design-html.js';

export type Files = ReadonlyMap<string, string>;

export interface Parts {
  /** The paths of the components it places. */
  components: Set<string>;
  /** The `data-id`s a state may open. Elements in a list's rows have none: each row numbers its own. */
  ids: Set<string>;
  /** The content keys it binds, each with the list whose rows it is in. A row's key is as the row
      names it; `full` is the whole key it falls back to, when `data` makes that another one. */
  bound: { list: string | null; key: string; full?: string }[];
  /** The objects `data` reads from, as whole keys; in a list's rows also as the row names them. */
  data: { path: string; row: { list: string; path: string } | null; file: string; line: number }[];
  /** Why no state of it can be drawn. */
  problem?: string;
}

const deepest = 8;
const mostPlaced = 2000;

/** What binds content: the runtime's `data-k`, `data-v`, `data-bind-*` and `data-each`. */
const binds = /^data-(k|v|each|bind-.+)$/;

/** Where markup is read, as web/frame/render.ts reads it. */
interface At {
  file: string;
  /** The `data` of the uses around it. */
  chain: string[];
  /** The list whose rows it is in, and the `data` around that list. */
  row: { list: string; chain: string[] } | null;
  depth: number;
  /** What the use of this component gives its slots. */
  given: Map<string, { slot: Element; from: At }>;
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

const slotsOf = (use: Element, from: At) =>
  new Map(
    use.children.filter((c) => c.tag === 'bd-slot').map((slot) => [slot.attrs.get('name') ?? '', { slot, from }]),
  );

function readerOf(files: Files) {
  const parts: Parts = { components: new Set(), ids: new Set(), bound: [], data: [] };
  let placed = 0;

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
    const root = elementsOf(text).find((e) => e.tag === 'template')?.children[0];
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
    visit(root, { ...at, file, chain, depth: at.depth + 1, given: slotsOf(use, at) });
  };

  /** A slot's place in a component: what the use gives it, else its own content. */
  const slot = (el: Element, at: At): void => {
    const found = at.given.get(el.attrs.get('name') ?? '');
    if (!found) return el.children.forEach((child) => visit(child, at));
    // A list around the slot is around what fills it, unless that is written outside its `data`.
    const row = at.row && within(at.row.chain, found.from.chain) ? at.row : found.from.row;
    return found.slot.children.forEach((child) => visit(child, { ...found.from, row }));
  };

  /** What an element binds; answers where what is inside it is read. */
  const note = (el: Element, at: At): At => {
    if (el.id !== undefined && at.row === null) parts.ids.add(el.id);
    let inside = at;
    for (const [name, key] of el.attrs) {
      if (!binds.test(name)) continue;
      if (name !== 'data-each') parts.bound.push(bindingOf(at, key));
      else {
        const list = [...at.chain, key].join('.');
        parts.bound.push({ list: null, key: list });
        inside = { ...at, row: { list, chain: at.chain } };
      }
    }
    return inside;
  };

  const visit = (el: Element, at: At): void => {
    if (el.tag === 'bd-use') return place(el, at);
    if (el.tag === 'bd-slot') return slot(el, at);
    if (el.tag === 'template') return undefined;
    const inside = note(el, at);
    for (const child of el.children) visit(child, inside);
    return undefined;
  };

  return { parts, visit };
}

export function partsOf(files: Files, screen: string): Parts {
  const { parts, visit } = readerOf(files);
  const file = `screens/${screen}.html`;
  for (const el of elementsOf(files.get(file) ?? ''))
    if (!el.parent) visit(el, { file, chain: [], row: null, depth: 0, given: new Map() });
  return parts;
}

/** Why a state cannot be drawn; undefined when nothing says so. */
export function whyNotLoading(parts: Parts, opens: string | undefined): string | undefined {
  if (parts.problem !== undefined) return parts.problem;
  return opens === undefined || parts.ids.has(opens) ? undefined : `no element with data-id "${opens}"`;
}

const stateEntry = (files: Files, screen: string) =>
  JSON.stringify((JSON.parse(files.get('states.json') ?? 'null') as DesignStates | null)?.screens[screen]);

/** What every screen is drawn with: any change to one of these may change any screen. */
const isShared = (path: string) =>
  ['design.json', 'tokens.json', 'content.schema.json'].includes(path) || /^(styles|fixtures)\//.test(path);

/** The files that differ for a screen between two versions of a design: its own, the components
    `parts` names, what every screen shares, and `states.json` when its own entry does. */
export function changedFor(
  screen: string,
  before: Files,
  now: Files,
  { components }: Pick<Parts, 'components'>,
): string[] {
  const uses = (path: string) => isShared(path) || path === `screens/${screen}.html` || components.has(path);
  const paths = [...new Set([...before.keys(), ...now.keys()])].filter(uses);
  const changed = paths.filter((path) => before.get(path) !== now.get(path));
  if (stateEntry(before, screen) !== stateEntry(now, screen)) changed.push('states.json');
  return changed.sort();
}
