/* The content keys a screen's markup and components bind, each with the list whose rows it is in,
   the state that shows it and the elements it is in: what a state opens is looked at with it open.
   Keys are read as the frame reads them: under the `data` of the uses around them, and what fills a
   slot where it is written (frame/render.ts). */
import type { Anchor } from '../../../../frame/protocol.js';
import { under } from '../drawn.js';
import { parseMarkup } from '../markup.js';
import type { Design, ScreenDef, StateDef } from '../model.js';

export interface Bound {
  /** The key: as a row names it in a list's rows, else the whole key. */
  key: string;
  /** The whole key, which a row falls back to. */
  full: string;
  /** The `data-each` it sits in, as a whole key. */
  list: string | null;
  state: StateDef;
  /** The elements with an id around the binding, the nearest first. */
  at: Anchor[];
}

const parse = (html: string): ParentNode => {
  const page = parseMarkup(html);
  return page.querySelector('template')?.content ?? page.body;
};

const keysOf = (el: Element) =>
  [...el.attributes].filter((a) => /^data-(k|v|bind-.+)$/.test(a.name)).map((a) => a.value);

/** Where markup is written: its file, the `data` around it, and the list whose rows it is in. */
interface Writing {
  file: string;
  chain: string[];
  row: { list: string; chain: string[] } | null;
  /** What the use of this component gives its slots. */
  given: Map<string, { slot: Element; from: Writing }>;
}

interface Place extends Writing {
  state: StateDef;
  depth: number;
  at: Anchor[];
}

/** The states of a screen: the plain one, and which element each other one opens. */
function statesOf(screen: ScreenDef) {
  const plain = screen.states.find((s) => s.open === null) ?? (screen.states[0] as StateDef);
  return { plain, opening: new Map(screen.states.flatMap((s) => (s.open === null ? [] : [[s.open, s] as const]))) };
}

const within = (outer: readonly string[], chain: readonly string[]) => outer.every((step, i) => chain[i] === step);

/** A key bound here: a row's own, or one outside any list. */
function bindingOf({ row, chain }: Place, key: string): Pick<Bound, 'key' | 'full' | 'list'> {
  const full = under(chain, key);
  if (!row || !within(row.chain, chain)) return { key: full, full, list: null };
  return { key: under(chain.slice(row.chain.length), key), full, list: row.list };
}

const slotsOf = (use: Element, from: Writing) =>
  new Map(
    [...use.children]
      .filter((c) => c.localName === 'bd-slot')
      .map((slot) => [slot.getAttribute('name') ?? '', { slot, from }]),
  );

/** Every binding in the order it is met; a list bound twice is met twice. */
export function boundOn(design: Design, screen: ScreenDef): Bound[] {
  const { plain, opening } = statesOf(screen);
  const out: Bound[] = [];
  const place = (use: Element, at: Place) => {
    const name = use.getAttribute('name') ?? '';
    const html = Object.hasOwn(design.components, name) ? design.components[name] : undefined;
    if (html === undefined || at.depth >= 8) return;
    const data = use.getAttribute('data');
    const chain = data === null ? at.chain : [...at.chain, data];
    const inside = { file: `components/${name}.html`, chain, depth: at.depth + 1, given: slotsOf(use, at) };
    walk(parse(html), { ...at, ...inside });
  };
  /** A slot's place in a component: what the use gives it, else its own content. */
  const slot = (el: Element, at: Place) => {
    const found = at.given.get(el.getAttribute('name') ?? '');
    if (!found) return walk(el, at);
    const { file, chain, given } = found.from;
    // A list around the slot is around what fills it, unless that is written outside its `data`.
    const row = at.row && within(at.row.chain, chain) ? at.row : found.from.row;
    return walk(found.slot, { ...at, file, chain, given, row });
  };
  const enter = (el: Element, at: Place): void => {
    if (el.localName === 'bd-use') return place(el, at);
    if (el.localName === 'bd-slot') return slot(el, at);
    const id = el.getAttribute('data-id');
    const here = {
      ...at,
      state: opening.get(id ?? '') ?? at.state,
      at: id === null ? at.at : [{ file: at.file, id }, ...at.at],
    };
    const each = el.getAttribute('data-each');
    for (const key of keysOf(el)) out.push({ ...bindingOf(here, key), state: here.state, at: here.at });
    if (each === null) return walk(el, here);
    const list = under(here.chain, each);
    out.push({ key: list, full: list, list: null, state: here.state, at: here.at });
    return walk(el, { ...here, row: { list, chain: here.chain } });
  };
  const walk = (parent: ParentNode, at: Place) => {
    for (const el of parent.children) enter(el, at);
  };
  const html = design.html[screen.id];
  const start = { chain: [], row: null, given: new Map(), depth: 0, at: [] };
  if (html !== undefined) walk(parse(html), { ...start, state: plain, file: `screens/${screen.id}.html` });
  return out;
}
