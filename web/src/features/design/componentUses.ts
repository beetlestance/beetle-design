import { otherKind } from './otherKind.js';
/* What a design's own screens use of each component: where, how often, and in which kinds, read from
   the markup as the frame expands it (frame/expand.ts). Worked out once for a version and profile,
   after the page has drawn. */
import { KIND_ATTR, usedBy } from '@beetle-design/contracts/attributes';
import { useEffect, useState } from 'react';
import { ATTR_PREFIX, PROP_PREFIX } from '@beetle-design/contracts/attributes';
import { isProperty } from '../../../frame/expand.js';
import { givenTo, parseComponent, parseMarkup } from './markup.js';
import { contentAt } from './folders.js';
import type { Design } from './model.js';

/** Where a use stands: what it reads and what the component around it says. */
export interface Context {
  screen: string;
  /** The `data` of the uses around it, outermost first. */
  chain: string[];
  /** The list's item it is in, and the `data` around that list. */
  list: { chain: string[]; item: unknown } | null;
  times: number;
  /** What comes before an element's id in its address; null under a use without one. */
  address: string | null;
  /** What the enclosing use says. */
  props: ReadonlyMap<string, string>;
  /** What the enclosing use gives the slots, and where that is written. */
  given: Map<string, { nodes: Element[]; from: Context }>;
  depth: number;
  /** The `kind` of the use that placed the component written in, null when it gives none; undefined
      in the screen itself. */
  kind?: string | null | undefined;
}

/** One use, as much of it as drawing it again takes. */
export interface Sample {
  screen: string;
  /** Its address on that screen; null under a use without a `data-id`. */
  address: string | null;
  use: Element;
  at: Context;
  /** What it says to the component. */
  props: [string, string][];
  /** The `data` it reads under. */
  chain: string[];
}

export interface Kind {
  /** What tells it apart, such as "kind=quiet"; empty for a plain one. */
  variant: string;
  uses: number;
  /** How often each screen that uses it does. */
  on: Map<string, number>;
  /** Uses of it to draw it from, the likeliest first. */
  samples: Sample[];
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

/** As web/frame/expand.ts, which counts each level of nesting by itself. */
const DEEPEST = 8;
const MOST_PLACED = 2000;
/** Uses of a kind kept, in case one cannot be drawn by itself. */
const MOST_SAMPLES = 24;

const get = (from: unknown, path: readonly string[]): unknown =>
  path
    .join('.')
    .split('.')
    .reduce<unknown>(
      (at, k) => (at && typeof at === 'object' && Object.hasOwn(at, k) ? Reflect.get(at, k) : undefined),
      from,
    );

export const within = (outer: readonly string[], chain: readonly string[]) =>
  outer.every((step, i) => chain[i] === step);

/** The properties the styles select on: by name, whether by presence, and the values named. */
type Selected = Map<string, { present: boolean; values: Set<string> }>;

const SELECTOR = /\[\s*data-prop-([\w-]+)\s*(?:[~|^$*]?=\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]+)))?[^\]]*\]/g;

function selectedIn(texts: string[]): Selected {
  const out: Selected = new Map();
  for (const text of texts)
    for (const [, name = '', double, single, bare] of text.matchAll(SELECTOR)) {
      const found = out.get(name) ?? { present: false, values: new Set<string>() };
      out.set(name, found);
      const value = double ?? single ?? bare;
      if (value === undefined) found.present = true;
      else found.values.add(value);
    }
  return out;
}

/** The properties a component's template writes into attributes that can change how it looks: those a
    browser draws by itself, and `aria-` ones, which look like anything only where a style says so. */
const SHOWN = /data-attr-(disabled|checked|selected|open|type|aria-[\w-]+)\s*=\s*["']prop:([\w-]+)["']/g;
const ARIA_SELECTED = /\[\s*(aria-[\w-]+)/g;

function shownBy(source: string, styled: ReadonlySet<string>): Set<string> {
  return new Set(
    [...source.matchAll(SHOWN)].flatMap(([, attribute = '', prop = '']) =>
      attribute.startsWith('aria-') && !styled.has(attribute) ? [] : [prop],
    ),
  );
}

const ariaIn = (texts: string[]): Set<string> =>
  new Set(texts.flatMap((text) => Array.from(text.matchAll(ARIA_SELECTED), ([, name]) => name as string)));

/** The states a template writes from a `data-` property. A design names those as it likes and
    mostly to say where a use is placed, so no other presence of one makes a kind of its own. */
const STATES =
  /data-attr-(?:disabled|checked|selected|open|aria-(?:pressed|checked|selected|expanded|current|disabled))\s*=\s*["']prop:(data-[\w-]+)["']/g;

const statesBy = (source: string): Map<string, string> =>
  new Map(
    [...source.matchAll(STATES)].map(([whole, prop = '']) => [
      prop,
      /^data-attr-(?:aria-)?([a-z]+)/.exec(whole)?.[1] ?? '',
    ]),
  );

/** "pressed" for `aria-pressed="true"`, nothing for "false", which looks as without it. */
function saidOfState(state: string, value: string): string | undefined {
  if (value === 'false') return undefined;
  return value === 'true' || value === '' ? state : `${state}=${value}`;
}

interface Rules {
  /** By component, what the shared styles and its own select: no other component's reach it. */
  selected: Map<string, Selected>;
  /** By component, what its own styles select. */
  own: Map<string, Selected>;
  states: Map<string, Map<string, string>>;
  shown: Map<string, Set<string>>;
  /** By component, the kinds its template names in `data-kind`. */
  kinds: Map<string, Set<string>>;
}

/** The kinds a component's template names in `data-kind`, in the order written. */
export function kindsNamed(source: string): string[] {
  if (!source.includes(KIND_ATTR)) return [];
  const content = parseComponent(source).querySelector('template')?.content;
  const marked = [...(content?.querySelectorAll(`[${KIND_ATTR}]`) ?? [])];
  return [...new Set(marked.flatMap((el) => el.getAttribute(KIND_ATTR)?.split(/\s+/).filter(Boolean) ?? []))];
}

/** An attribute that only hides is not a kind, and a kind is drawn without it. */
const HIDES: ReadonlySet<string> = new Set(['hidden']);

/** A `data-` property tells a look apart as a state its component's template writes, or as a value
    its component's own styles select. */
function saidOfData(
  [prop, value]: [string, string],
  { own, states }: Pick<Rules, 'own' | 'states'>,
  name: string,
): string | undefined {
  const state = states.get(name)?.get(prop);
  if (state) return saidOfState(state, value);
  return own.get(name)?.get(prop)?.values.has(value) ? `${prop}=${value}` : undefined;
}

const namesKind = ([prop, value]: [string, string], kinds: ReadonlySet<string> | undefined) =>
  prop === 'kind' && kinds?.has(value) === true;

/** A property that styles select on or a `data-kind` names; nothing where neither does. */
function saidOfSelected([prop, value]: [string, string], { selected, kinds }: Rules, name: string): string | undefined {
  const rule = selected.get(name)?.get(prop);
  // "true" is said as the property alone, as a state is.
  if (rule?.values.has(value) || namesKind([prop, value], kinds.get(name)))
    return value === 'true' || value === '' ? prop : `${prop}=${value}`;
  return rule?.present ? prop : undefined;
}

/** How one property is said, of what a component's styles select, its template shows and its
    `data-kind`s name; nothing where it changes nothing. */
function saidOfProp([prop, value]: [string, string], rules: Rules, name: string): string | undefined {
  if (prop.startsWith('data-')) return saidOfData([prop, value], rules, name);
  const said = saidOfSelected([prop, value], rules, name);
  if (said !== undefined) return said;
  return rules.shown.get(name)?.has(prop) ? saidOfState(prop, value) : undefined;
}

/** What tells one use's look from another's: only what a style or an attribute of the look reads. */
function variantOf(rules: Rules, name: string, props: ReadonlyMap<string, string>): string {
  const looks = [...props].sort().filter(([prop]) => !HIDES.has(prop));
  const said = looks.flatMap((prop) => saidOfProp(prop, rules, name) ?? []);
  return said.join(', ').slice(0, 200);
}

/** What a use says to the component: its attributes, and what it hands on with `prop:`. */
function propsOf(use: Element, around: ReadonlyMap<string, string>): Map<string, string> {
  const props = new Map<string, string>();
  for (const { name, value } of use.attributes) {
    if (name.startsWith(ATTR_PREFIX)) {
      const from = value.startsWith(PROP_PREFIX) ? around.get(value.slice(PROP_PREFIX.length)) : undefined;
      if (from !== undefined) props.set(name.slice(ATTR_PREFIX.length), from);
    } else if (name !== 'data-id' && isProperty(name)) props.set(name, value);
  }
  return props;
}

interface Building {
  design: Design;
  fixture: unknown;
  rules: Rules;
  found: Map<string, { screens: Map<string, UsedOn>; kinds: Map<string, Kind> }>;
  /** By depth, the uses read of the screen at hand. */
  placed: number[];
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

/** A list without rows has nothing to draw from, so such a use comes after the others. */
const empty = ({ at }: Sample) => at.list !== null && at.list.item === undefined;

function record(b: Building, name: string, { use, at, props, chain, address }: Read) {
  const entry = b.found.get(name);
  if (!entry) return;
  const on = entry.screens.get(at.screen) ?? { screen: at.screen, times: 0, addresses: new Set<string>() };
  entry.screens.set(at.screen, on);
  on.times += at.times;
  if (address !== null) on.addresses.add(address);
  const variant = variantOf(b.rules, name, props);
  const kind = entry.kinds.get(variant) ?? { variant, uses: 0, on: new Map<string, number>(), samples: [] };
  entry.kinds.set(variant, kind);
  kind.uses += at.times;
  kind.on.set(at.screen, (kind.on.get(at.screen) ?? 0) + at.times);
  const said = [...props].filter(([prop]) => !HIDES.has(prop));
  keep(kind.samples, { screen: at.screen, address, use, at, props: said, chain });
}

/** A list without rows has nothing to draw from, and a `data-` property may place or dress its use:
    the samples with neither come first, otherwise as they are read. */
const worse = (sample: Sample) =>
  (empty(sample) ? 1000 : 0) + sample.props.filter(([prop]) => prop.startsWith('data-')).length;

function keep(samples: Sample[], sample: Sample) {
  const before = samples.findIndex((other) => worse(other) > worse(sample));
  samples.splice(before === -1 ? samples.length : before, 0, sample);
  if (samples.length > MOST_SAMPLES) samples.pop();
}

/** The template's element of a component. */
export function templateRoot(design: Design, name: string): Element | null {
  const source = Object.hasOwn(design.components, name) ? design.components[name] : undefined;
  if (source === undefined) return null;
  return parseComponent(source).querySelector('template')?.content.firstElementChild ?? null;
}

const pieces = new WeakMap<Design, ReadonlySet<string>>();

/** Markup a design only repeats (`<template data-piece>`), such as a picture: drawn as any other
    component, but not listed, counted or named as one. */
export function isPiece(design: Design, name: string): boolean {
  let found = pieces.get(design);
  if (!found) {
    const marked = Object.entries(design.components).filter(
      ([, source]) => parseComponent(source).querySelector('template')?.hasAttribute('data-piece') === true,
    );
    found = new Set(marked.map(([piece]) => piece));
    pieces.set(design, found);
  }
  return found.has(name);
}

function place(b: Building, use: Element, at: Context) {
  const name = usedBy(use.localName) ?? '';
  const placed = (b.placed[at.depth] ?? 0) + 1;
  b.placed[at.depth] = placed;
  const root = templateRoot(b.design, name);
  if (!root || at.depth >= DEEPEST || placed > MOST_PLACED) return;
  const data = use.getAttribute('data');
  const chain = data === null ? at.chain : [...at.chain, data];
  const props = propsOf(use, at.props);
  const id = use.getAttribute('data-id');
  const address = at.address === null || !id ? null : `${at.address}${id}`;
  record(b, name, { use, at, props, chain, address });
  const given = new Map([...givenTo(use)].map(([slot, nodes]) => [slot, { nodes, from: at }]));
  const inside = address === null ? null : `${address}/`;
  const kind = use.getAttribute('kind');
  visit(b, root, { ...at, kind, chain, address: inside, props, given, depth: at.depth + 1 });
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
  for (const child of found?.nodes ?? el.children) visit(b, child, found?.from ?? at);
}

function visit(b: Building, el: Element, at: Context): void {
  if (otherKind(el, at)) return;
  if (usedBy(el.localName) !== undefined) return place(b, el, at);
  if (el.localName === 'slot') return slot(b, el, at);
  const key = el.getAttribute('data-each');
  const inside = key === null ? at : rowsOf(b, key, at);
  for (const child of el.children) visit(b, child, inside);
}

function build(design: Design, profile: string): ComponentIndex {
  const names = Object.keys(design.components);
  const styled = (name: string) => [design.css, design.components[name] ?? ''];
  const rules = {
    selected: new Map(names.map((name) => [name, selectedIn(styled(name))])),
    own: new Map(names.map((name) => [name, selectedIn([design.components[name] ?? ''])])),
    states: new Map(names.map((name) => [name, statesBy(design.components[name] ?? '')])),
    shown: new Map(names.map((name) => [name, shownBy(design.components[name] ?? '', ariaIn(styled(name)))])),
    kinds: new Map(names.map((name) => [name, new Set(kindsNamed(design.components[name] ?? ''))])),
  };
  const found: Building['found'] = new Map(names.map((name) => [name, { screens: new Map(), kinds: new Map() }]));
  const b: Building = { design, fixture: undefined, rules, found, placed: [] };
  for (const { id } of design.screens) {
    b.placed = [];
    b.fixture = contentAt(design, id, profile);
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

export function componentIndex(design: Design, profile: string): ComponentIndex {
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
