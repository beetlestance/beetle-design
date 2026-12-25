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
  /** The content keys it binds, each with the list whose rows it is in. */
  bound: { list: string | null; key: string }[];
  /** Why no state of it can be drawn. */
  problem?: string;
}

const deepest = 8;
const mostPlaced = 2000;

/** What binds content: the runtime's `data-k`, `data-v`, `data-bind-*` and `data-each`. */
const binds = /^data-(k|v|each|bind-.+)$/;

interface At {
  list: string | null;
  depth: number;
}

function readerOf(files: Files) {
  const parts: Parts = { components: new Set(), ids: new Set(), bound: [] };
  let placed = 0;

  const place = (use: Element, at: At): void => {
    const name = use.attrs.get('name') ?? '';
    const path = `components/${name}.html`;
    const text = files.get(path);
    placed += 1;
    if (text === undefined) {
      parts.problem ??= `component "${name}" not found`;
      return;
    }
    parts.components.add(path);
    if (at.depth >= deepest || placed > mostPlaced) {
      parts.problem ??= `components nest more than ${deepest} deep, or there are more than ${mostPlaced}`;
      return;
    }
    const root = elementsOf(text).find((e) => e.tag === 'template')?.children[0];
    if (root) visit(root, { ...at, depth: at.depth + 1 });
    else parts.problem ??= `${path} has no <template> with an element`;
  };

  const visit = (el: Element, at: At): void => {
    if (el.tag === 'bd-use') return place(el, at);
    if (el.tag === 'template') return undefined;
    if (el.id !== undefined && at.list === null) parts.ids.add(el.id);
    for (const [name, key] of el.attrs)
      if (binds.test(name)) parts.bound.push({ list: name === 'data-each' ? null : at.list, key });
    const inside = { ...at, list: el.attrs.get('data-each') ?? at.list };
    for (const child of el.children) visit(child, inside);
    return undefined;
  };

  return { parts, visit };
}

export function partsOf(files: Files, screen: string): Parts {
  const { parts, visit } = readerOf(files);
  for (const el of elementsOf(files.get(`screens/${screen}.html`) ?? ''))
    if (!el.parent) visit(el, { list: null, depth: 0 });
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
