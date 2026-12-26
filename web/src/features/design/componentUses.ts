/* What a design's own screens use of each component: where, how often, and in which kinds, read from
   the markup as the frame expands it (frame/expand.ts). Worked out once for a version and profile,
   after the page has drawn. */
import { useEffect, useState } from 'react';
import { ATTR_PREFIX, PROP_PREFIX } from '@beetle-design/contracts/attributes';
import { parseComponent, parseMarkup } from './markup.js';
import type { Design } from './model.js';

/** One use, as much of it as drawing it again takes. */
export interface Sample {
  screen: string;
  /** Its address on that screen; null under a use without a `data-id`. */
  address: string | null;
  /** What it says to the component. */
  props: [string, string][];
  /** What it gives the slots, without ids. */
  slots: string;
  /** The `data` it reads under; in a list's row, the part inside the row. */
  data: string[];
  /** The list's item it is in. */
  row: { item: unknown } | null;
}

export interface Kind {
  /** What tells it apart, such as "kind=quiet"; empty for a plain one. */
  variant: string;
  uses: number;
  sample: Sample;
}

export interface UsedOn {
  screen: string;
  times: number;
  addresses: Set<string>;
}

export interface ComponentUses {
  total: number;
  screens: UsedOn[];
  /** The most used first. */
  kinds: Kind[];
}

export type ComponentIndex = ReadonlyMap<string, ComponentUses>;

const DEEPEST = 8;
const MOST_PLACED = 2000;

interface Context {
  screen: string;
  chain: string[];
  list: { chain: string[]; item: unknown } | null;
  times: number;
  /** What comes before an element's id in its address; null under a use without one. */
  address: string | null;
  /** What the enclosing use says. */
  props: ReadonlyMap<string, string>;
  given: Map<string, { slot: Element; from: Context }>;
  depth: number;
}

const get = (from: unknown, path: readonly string[]): unknown =>
  path
    .join('.')
    .split('.')
    .reduce<unknown>(
      (at, k) => (at && typeof at === 'object' && Object.hasOwn(at, k) ? Reflect.get(at, k) : undefined),
      from,
    );

const within = (outer: readonly string[], chain: readonly string[]) => outer.every((step, i) => chain[i] === step);

/** The properties the styles select on: by name, whether by presence, and the values named. */
type Selected = Map<string, { present: boolean; values: Set<string> }>;

const SELECTOR = /\[\s*data-prop-([\w-]+)\s*(?:[~|^$*]?=\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]+)))?[^\]]*\]/g;

function selectedIn(design: Design): Selected {
  const out: Selected = new Map();
  for (const text of [design.css, ...Object.values(design.components)])
    for (const [, name = '', double, single, bare] of text.matchAll(SELECTOR)) {
      const found = out.get(name) ?? { present: false, values: new Set<string>() };
      out.set(name, found);
      const value = double ?? single ?? bare;
      if (value === undefined) found.present = true;
      else found.values.add(value);
    }
  return out;
}

/** The properties a component's template writes into attributes that change how it looks. */
const SHOWN = /data-attr-(?:disabled|checked|selected|open|type|aria-[\w-]+)\s*=\s*["']prop:([\w-]+)["']/g;
const LABELS = /data-attr-aria-(?:label|description|roledescription|valuetext)\s*=/;

const shownBy = (source: string) =>
  new Set([...source.matchAll(SHOWN)].flatMap(([whole, name]) => (name && !LABELS.test(whole) ? [name] : [])));

interface Rules {
  selected: Selected;
  shown: Map<string, Set<string>>;
}

/** An attribute that only hides is not a kind, and a kind is drawn without it. */
const HIDES: ReadonlySet<string> = new Set(['hidden']);

/** What tells one use's look from another's: only what a style or an attribute of the look reads. */
function variantOf({ selected, shown }: Rules, name: string, props: ReadonlyMap<string, string>): string {
  const said = [...props].sort().flatMap(([prop, value]) => {
    if (HIDES.has(prop)) return [];
    const rule = selected.get(prop);
    if (rule?.values.has(value)) return [`${prop}=${value}`];
    if (rule?.present) return [prop];
    if (!shown.get(name)?.has(prop)) return [];
    return [value === '' ? prop : `${prop}=${value}`];
  });
  return said.join(', ').slice(0, 200);
}

/** What a use says to the component: its attributes, and what it hands on with `prop:`. */
function propsOf(use: Element, around: ReadonlyMap<string, string>): Map<string, string> {
  const props = new Map<string, string>();
  for (const { name, value } of use.attributes) {
    if (name.startsWith(ATTR_PREFIX)) {
      const from = value.startsWith(PROP_PREFIX) ? around.get(value.slice(PROP_PREFIX.length)) : undefined;
      if (from !== undefined) props.set(name.slice(ATTR_PREFIX.length), from);
    } else if (name !== 'name' && name !== 'data' && !name.startsWith('data-')) props.set(name, value);
  }
  return props;
}

function slotsSaid(use: Element): string {
  const copy = use.cloneNode(true) as Element;
  for (const el of copy.querySelectorAll('[data-id]')) el.removeAttribute('data-id');
  return copy.innerHTML.trim();
}

interface Building {
  design: Design;
  fixture: unknown;
  rules: Rules;
  found: Map<string, { screens: Map<string, UsedOn>; kinds: Map<string, Kind> }>;
  /** Uses read of the screen at hand. */
  placed: number;
}

/** A use as it is read: where, and what it says. */
interface Read {
  use: Element;
  at: Context;
  props: Map<string, string>;
  chain: string[];
  /** The use's own address. */
  address: string | null;
}

function sampleOf({ use, at, props, chain, address }: Read): Sample {
  const row = at.list && within(at.list.chain, chain) ? at.list : null;
  return {
    screen: at.screen,
    address,
    props: [...props].filter(([prop]) => !HIDES.has(prop)),
    slots: slotsSaid(use),
    data: row ? chain.slice(row.chain.length) : chain,
    row: row && { item: row.item },
  };
}

function record(b: Building, name: string, read: Read) {
  const entry = b.found.get(name);
  if (!entry) return;
  const { at, address, props } = read;
  const on = entry.screens.get(at.screen) ?? { screen: at.screen, times: 0, addresses: new Set<string>() };
  entry.screens.set(at.screen, on);
  on.times += at.times;
  if (address !== null) on.addresses.add(address);
  const variant = variantOf(b.rules, name, props);
  const known = entry.kinds.get(variant);
  if (!known) {
    entry.kinds.set(variant, { variant, uses: at.times, sample: sampleOf(read) });
    return;
  }
  known.uses += at.times;
  // A row of an empty list has nothing to draw: a later use may have.
  if (known.sample.row && known.sample.row.item === undefined) known.sample = sampleOf(read);
}

/** The template's element of a component. */
export function templateRoot(design: Design, name: string): Element | null {
  const source = Object.hasOwn(design.components, name) ? design.components[name] : undefined;
  if (source === undefined) return null;
  return parseComponent(source).querySelector('template')?.content.firstElementChild ?? null;
}

function place(b: Building, use: Element, at: Context) {
  const name = use.getAttribute('name') ?? '';
  b.placed += 1;
  const root = templateRoot(b.design, name);
  if (!root || at.depth >= DEEPEST || b.placed > MOST_PLACED) return;
  const data = use.getAttribute('data');
  const chain = data === null ? at.chain : [...at.chain, data];
  const props = propsOf(use, at.props);
  const id = use.getAttribute('data-id');
  const address = at.address === null || !id ? null : `${at.address}${id}`;
  record(b, name, { use, at, props, chain, address });
  const given = new Map(
    [...use.children]
      .filter((c) => c.localName === 'bd-slot')
      .map((slot) => [slot.getAttribute('name') ?? '', { slot, from: at }]),
  );
  const inside = address === null ? null : `${address}/`;
  visit(b, root, { ...at, chain, address: inside, props, given, depth: at.depth + 1 });
}

/** A list's rows as the fixture has them: the first stands for them all. */
function rowsOf(b: Building, key: string, at: Context): Context {
  const { list, chain } = at;
  const own = list && within(list.chain, chain) ? get(list.item, [...chain.slice(list.chain.length), key]) : undefined;
  const items = own ?? get(b.fixture, [...chain, key]);
  const rows = Array.isArray(items) ? items : [];
  return { ...at, times: at.times * rows.length, list: { chain, item: rows[0] } };
}

/** A slot: what the use gives it, else its own content. */
function slot(b: Building, el: Element, at: Context) {
  const found = at.given.get(el.getAttribute('name') ?? '');
  for (const child of (found?.slot ?? el).children) visit(b, child, found?.from ?? at);
}

function visit(b: Building, el: Element, at: Context): void {
  if (el.localName === 'bd-use') return place(b, el, at);
  if (el.localName === 'bd-slot') return slot(b, el, at);
  const key = el.getAttribute('data-each');
  const inside = key === null ? at : rowsOf(b, key, at);
  for (const child of el.children) visit(b, child, inside);
}

function build(design: Design, profile: string): ComponentIndex {
  const names = Object.keys(design.components);
  const rules = {
    selected: selectedIn(design),
    shown: new Map(names.map((name) => [name, shownBy(design.components[name] ?? '')])),
  };
  const found: Building['found'] = new Map(names.map((name) => [name, { screens: new Map(), kinds: new Map() }]));
  const b: Building = { design, fixture: design.fixtures[profile], rules, found, placed: 0 };
  for (const { id } of design.screens) {
    b.placed = 0;
    const start = { screen: id, chain: [], list: null, times: 1, address: '', props: new Map(), depth: 0 };
    for (const el of parseMarkup(design.html[id] ?? '').children) visit(b, el, { ...start, given: new Map() });
  }
  return new Map(
    [...found].map(([name, { screens, kinds }]) => {
      const on = [...screens.values()];
      const total = on.reduce((sum, s) => sum + s.times, 0);
      return [name, { total, screens: on, kinds: [...kinds.values()].sort((a, z) => z.uses - a.uses) }];
    }),
  );
}

const made = new WeakMap<Design, Map<string, ComponentIndex>>();

function componentIndex(design: Design, profile: string): ComponentIndex {
  const mine = made.get(design) ?? new Map<string, ComponentIndex>();
  made.set(design, mine);
  const found = mine.get(profile) ?? build(design, profile);
  mine.set(profile, found);
  return found;
}

/** Undefined until it is worked out, and while not asked for. */
export function useComponentIndex(design: Design, profile: string, asked = true): ComponentIndex | undefined {
  const [, setMade] = useState(0);
  const known = made.get(design)?.get(profile);
  useEffect(() => {
    if (!asked || known) return undefined;
    const soon = setTimeout(() => {
      componentIndex(design, profile);
      setMade((n) => n + 1);
    });
    return () => clearTimeout(soon);
  }, [design, profile, asked, known]);
  return asked ? known : undefined;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const WORDS = /^[a-z]+(-[a-z]+)*$/i;
const inWords = (text: string) => capital(text).replaceAll('-', ' ');

/** "Quiet" for "kind=quiet", "Disabled" for "disabled"; empty for a plain one. What does not read
    as words stays as written, such as "v5=13". */
export const variantSaid = (variant: string): string =>
  variant
    .split(', ')
    .filter(Boolean)
    .map((part) => {
      const [name = '', value] = part.split('=');
      const said = value === undefined || value === 'true' ? name : value;
      return WORDS.test(said) ? inWords(said) : part;
    })
    .join(', ');
