/* The content keys a screen's markup and components bind, each with the list whose rows it is in,
   the state that shows it and the elements it is in: what a state opens is looked at with it open.
   Keys are read as the frame reads them: under the `data` of the uses around them, and what fills a
   slot where it is written (frame/render.ts). */
import { otherKind } from '../componentUses.js';
import { attributesOf } from '../../../../frame/attrs.js';
import { statesNamed } from '@beetle-design/contracts/address';
import { textKeyOf } from '@beetle-design/contracts/attributes';
import type { Anchor } from '../../../../frame/protocol.js';
import { under } from '../drawn.js';
import { parseComponent, parseMarkup } from '../markup.js';
import type { Design, ScreenDef, StateDef } from '../model.js';
import { templateOf } from '../page.js';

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

const keysOf = (el: Element) =>
  attributesOf(el).flatMap((a) =>
    /^data-(k|v|bind-.+)$/.test(a.name) ? [a.value] : (textKeyOf(a.name, a.value) ?? []),
  );

/** Where markup is written: its file, the `data` around it, and the list whose rows it is in. */
interface Writing {
  file: string;
  /** What comes before an element's id in its address (address.ts): '' in the screen, `m1/` in a
      use, null under a use without an id. */
  use: string | null;
  chain: string[];
  row: { list: string; chain: string[] } | null;
  /** What the use of this component gives its slots. */
  given: Map<string, { slot: Element; from: Writing }>;
  /** The `kind` of the use that placed the component written in, null when it gives none; undefined
      in the screen itself. */
  kind?: string | null | undefined;
}

interface Place extends Writing {
  state: StateDef;
  depth: number;
  at: Anchor[];
}

const within = (outer: readonly string[], chain: readonly string[]) => outer.every((step, i) => chain[i] === step);

/** The address of an element with this id, written here. */
function anchorAt({ file, use }: Writing, screenPath: string, id: string): Anchor {
  if (use === null || use === '') return { file, id };
  return { file: screenPath, id: `${use}${id}` };
}

/** The state an element is looked at in: the one that opens it, else, when `data-when` leaves out
    the one so far, the first it names. */
function stateAt(el: Element, address: string | undefined, screen: ScreenDef, at: StateDef): StateDef {
  const id = el.getAttribute('data-id');
  const opened = screen.states.find((s) => s.open !== null && (s.open === address || s.open === id));
  const named = statesNamed(el.getAttribute('data-when') ?? '');
  const state = opened ?? at;
  if (!named || named.includes(state.id)) return state;
  return screen.states.find((s) => named.includes(s.id)) ?? state;
}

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
  const plain = screen.states.find((s) => s.open === null) ?? (screen.states[0] as StateDef);
  const screenPath = `screens/${screen.id}.html`;
  const out: Bound[] = [];
  const place = (use: Element, at: Place) => {
    const name = use.getAttribute('name') ?? '';
    const html = Object.hasOwn(design.components, name) ? design.components[name] : undefined;
    if (html === undefined || at.depth >= 8) return;
    const data = use.getAttribute('data');
    const chain = data === null ? at.chain : [...at.chain, data];
    const id = use.getAttribute('data-id');
    const address = at.use === null || id === null ? null : `${at.use}${id}`;
    // A state may open the use itself: everything its component draws.
    const state = screen.states.find((s) => address !== null && s.open === address) ?? at.state;
    const path = address === null ? null : `${address}/`;
    const kind = use.getAttribute('kind');
    const inside = { file: `components/${name}.html`, use: path, chain, state, kind, depth: at.depth + 1 };
    walk(templateOf(parseComponent(html)), { ...at, ...inside, given: slotsOf(use, at) });
  };
  /** A slot's place in a component: what the use gives it, else its own content. */
  const slot = (el: Element, at: Place) => {
    const found = at.given.get(el.getAttribute('name') ?? '');
    if (!found) return walk(el, at);
    const { file, use, chain, given, kind } = found.from;
    // A list around the slot is around what fills it, unless that is written outside its `data`.
    const row = at.row && within(at.row.chain, chain) ? at.row : found.from.row;
    return walk(found.slot, { ...at, file, use, chain, given, kind, row });
  };
  const enter = (el: Element, at: Place): void => {
    if (otherKind(el, at)) return;
    if (el.localName === 'bd-use') return place(el, at);
    if (el.localName === 'bd-slot') return slot(el, at);
    const id = el.getAttribute('data-id');
    const anchor = id === null ? undefined : anchorAt(at, screenPath, id);
    const here = {
      ...at,
      state: stateAt(el, anchor?.id, screen, at.state),
      at: anchor ? [anchor, ...at.at] : at.at,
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
  const start = { use: '', chain: [], row: null, given: new Map(), depth: 0, at: [] };
  if (html !== undefined) walk(templateOf(parseMarkup(html)), { ...start, state: plain, file: screenPath });
  return out;
}
