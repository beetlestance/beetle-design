/* What a drawing can come from, of all a version holds: its page, the components that page places,
   the style rules that can apply to it, the content they name, the defaults of it and the tokens any
   of these names. Two drawings with the same of these are the same picture, whatever else changed
   between their versions; with all the tokens the same too, they have the same findings. Pure. */
import { usedBy } from '@beetle-design/contracts/attributes';
import { tokenCssValue } from '@beetle-design/contracts/tokens-css';
import { hashOf } from '../../../frame/hash.js';
import type { LoadPayload } from '../../../frame/protocol.js';
import { piecesFor, type Piece } from './styles.js';

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** What a piece of markup says, as far as a drawing may depend on it. */
interface Text {
  hash: string;
  /** Whether it writes any character as its number, in which a name can hide. */
  escaped: boolean;
  /** The components it places. */
  uses: string[];
  /** The custom properties it names. */
  properties: string[];
  /** Every name a content key in it can be made of. */
  words: Set<string>;
  /** The names a key in it can end with: what is there may be read as a whole. */
  ends: Set<string>;
}

/** What ends an attribute's value, or stands before the key in one (`prop:`, `empty:`). */
const BETWEEN = /[\s"'`<>=:]+/;

const propertiesIn = (text: string) => [...new Set(text.match(/--[\w-]+/g))];

function textOf(markup: string): Text {
  const uses = new Set<string>();
  const words = new Set<string>();
  const ends = new Set<string>();
  for (const [, tag = ''] of markup.matchAll(/<([a-z][a-z0-9-]*)/gi)) {
    const name = usedBy(tag.toLowerCase());
    if (name !== undefined) uses.add(name);
  }
  for (const path of markup.split(BETWEEN)) {
    const names = path.split('.');
    for (const name of names) words.add(name);
    ends.add(names.at(-1) as string);
  }
  return {
    hash: hashOf(markup),
    escaped: markup.includes('&#'),
    uses: [...uses],
    properties: propertiesIn(markup),
    words,
    ends,
  };
}

/** By a version's components, what each of them says: they are the same object for all its pages. */
const components = new WeakMap<object, Map<string, Text>>();

function componentText(all: Record<string, string>, name: string): Text | undefined {
  const source = Object.hasOwn(all, name) ? all[name] : undefined;
  if (source === undefined) return undefined;
  const known = components.get(all) ?? new Map<string, Text>();
  components.set(all, known);
  const found = known.get(name) ?? textOf(source);
  known.set(name, found);
  return found;
}

interface Placed {
  /** Each component's name and what it says is called, in the order of the names. */
  named: [name: string, hash: string | null][];
  words: Set<string>;
  ends: Set<string>;
  properties: Set<string>;
  escaped: boolean;
}

function placing(uses: readonly string[], all: Record<string, string>): Placed {
  const out: Placed = { named: [], words: new Set(), ends: new Set(), properties: new Set(), escaped: false };
  const placed = new Set(uses);
  // What is added while it is gone through is gone through too.
  for (const name of placed) {
    const text = componentText(all, name);
    out.named.push([name, text?.hash ?? null]);
    if (!text) continue;
    for (const more of text.uses) placed.add(more);
    for (const word of text.words) out.words.add(word);
    for (const word of text.ends) out.ends.add(word);
    for (const property of text.properties) out.properties.add(property);
    out.escaped ||= text.escaped;
  }
  out.named.sort(([a], [b]) => (a < b ? -1 : 1));
  return out;
}

/** By a version's components, then by what a page places itself: its states mostly place the same. */
const together = new WeakMap<object, Map<string, Placed>>();

/** Everything a page places, also through others. */
function placedBy({ uses }: Text, all: Record<string, string>): Placed {
  const known = together.get(all) ?? new Map<string, Placed>();
  together.set(all, known);
  const key = [...uses].sort().join();
  const found = known.get(key) ?? placing(uses, all);
  known.set(key, found);
  return found;
}

/** The page and everything it places. */
function readBy(markup: string, all: Record<string, string>) {
  const page = textOf(markup);
  const placed = placedBy(page, all);
  const words = { has: (word: string) => page.words.has(word) || placed.words.has(word) };
  return {
    hash: page.hash,
    placed: placed.named,
    words,
    properties: [...page.properties, ...placed.properties],
    escaped: page.escaped || placed.escaped,
    endsWith: (name: string) => page.ends.has(name) || placed.ends.has(name),
    /** Whether a key, with the `data` around it, can come to these names. */
    reads: (names: readonly string[]) => names.every((name) => words.has(name)),
  };
}

type Reading = ReturnType<typeof readBy>;

/** The content without what no key of the page can reach. What a key can end at stays whole: it may
    be a list, or an object read for its own names. */
function contentIn(content: Json, page: Reading): Json {
  const kept = Object.entries(content).flatMap(([name, value]): [string, unknown][] => {
    if (!page.words.has(name)) return [];
    return [[name, isObject(value) && !page.endsWith(name) ? contentIn(value, page) : value]];
  });
  return Object.fromEntries(kept);
}

type Default = { path: string; names: string[]; value: unknown };

/** By schema, each default it gives a key, in the order of the keys. */
const defaults = new WeakMap<object, Default[]>();

function defaultsOf(schema: Json) {
  const known = defaults.get(schema);
  if (known) return known;
  const found: Default[] = [];
  const walk = (node: Json, path: string) => {
    if (!isObject(node.properties)) return;
    for (const [name, child] of Object.entries(node.properties)) {
      if (!isObject(child)) continue;
      if (Object.hasOwn(child, 'default'))
        found.push({ path: `${path}${name}`, names: `${path}${name}`.split('.'), value: child.default });
      walk(child, `${path}${name}.`);
    }
  };
  walk(schema, '');
  found.sort((a, b) => (a.path < b.path ? -1 : 1));
  defaults.set(schema, found);
  return found;
}

/** By tokens, what each custom property they make is given: for every skin, as a part of a page may
    be set in another than the page's. */
const properties = new WeakMap<object, Map<string, string[]>>();

function propertiesOf(tokens: LoadPayload['tokens']) {
  const known = properties.get(tokens);
  if (known) return known;
  const found = new Map<string, string[]>();
  for (const [skin, set] of [['', tokens.all] as const, ...Object.entries(tokens.skins)])
    for (const [name, value] of Object.entries(set)) {
      const property = `--${name.replaceAll('.', '-')}`;
      found.set(property, [...(found.get(property) ?? []), skin, tokenCssValue(value)]);
    }
  properties.set(tokens, found);
  return found;
}

/** The tokens these properties are, and those their values name in turn. */
function tokensNamed(tokens: LoadPayload['tokens'], names: Iterable<string>) {
  const all = propertiesOf(tokens);
  const named = new Set(names);
  // What is added while it is gone through is gone through too.
  for (const name of named) for (const more of propertiesIn((all.get(name) ?? []).join(' '))) named.add(more);
  return [...named].sort().map((name) => [name, all.get(name) ?? null]);
}

/** The parts of a payload that hold more than its own drawing. */
export type Held = Pick<LoadPayload, 'screen' | 'css' | 'components' | 'schema' | 'fixture' | 'tokens'>;

/** By rule, its name and the custom properties it names: a sheet may hold whole fonts. */
const pieces = new WeakMap<Piece, { hash: string; properties: string[] }>();

function pieceRead(piece: Piece) {
  const found = pieces.get(piece) ?? { hash: hashOf(piece.text), properties: propertiesIn(piece.text) };
  pieces.set(piece, found);
  return found;
}

/** A name for what the drawing can read of these. Names are found in the text as written, so a page
    that writes some of it in character references counts as reading everything. */
export function heldHash({ screen, css, components: all, fixture, schema, tokens }: Held): string {
  const page = readBy(screen, all);
  if (page.escaped) return hashOf(JSON.stringify([screen, css, all, fixture, schema, tokens]));
  // Every class and id of the page is among its words.
  const styles = piecesFor(css, { classes: page.words, ids: page.words }).map(pieceRead);
  const content = JSON.stringify([
    contentIn(fixture, page),
    defaultsOf(schema).flatMap(({ path, names, value }) => (page.reads(names) ? [[path, value]] : [])),
  ]);
  const properties = [...styles.flatMap((s) => s.properties), ...propertiesIn(content), ...page.properties];
  return hashOf(
    JSON.stringify([page.hash, styles.map(({ hash }) => hash), page.placed, content, tokensNamed(tokens, properties)]),
  );
}
