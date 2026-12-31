/* What a drawing can come from, of all a version holds: its page, the components that page places,
   the style rules that can apply to it, the content they name, the defaults of it and the tokens any
   of these names. Two drawings with the same of these are the same picture, whatever else changed
   between their versions; with all the tokens the same too, they have the same findings. Pure. */
import { usedBy } from '@beetle-design/contracts/attributes';
import { tokenCssValue } from '@beetle-design/contracts/tokens-css';
import { rulesFor, type LoadPayload } from '../../web/renderer.js';
import { digest } from './digest.js';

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
    hash: digest(markup),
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

/** The page and everything it places, also through others. */
function readBy(markup: string, all: Record<string, string>) {
  const page = textOf(markup);
  const texts = [page];
  const placed = new Set<string>();
  const next = [...page.uses];
  for (let name = next.pop(); name !== undefined; name = next.pop()) {
    if (placed.has(name)) continue;
    placed.add(name);
    const text = componentText(all, name);
    if (!text) continue;
    texts.push(text);
    next.push(...text.uses);
  }
  const words = new Set<string>();
  for (const text of texts) for (const word of text.words) words.add(word);
  return {
    placed: [...placed].sort(),
    words,
    properties: texts.flatMap(({ properties }) => properties),
    escaped: texts.some((text) => text.escaped),
    endsWith: (name: string) => texts.some(({ ends }) => ends.has(name)),
    /** Whether a key, with the `data` around it, can come to this path. */
    reads: (path: string) => path.split('.').every((name) => words.has(name)),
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

/** By schema, each default it gives a key, in the order of the keys. */
const defaults = new WeakMap<object, [path: string, value: unknown][]>();

function defaultsOf(schema: Json) {
  const known = defaults.get(schema);
  if (known) return known;
  const found: [string, unknown][] = [];
  const walk = (node: Json, path: string) => {
    if (!isObject(node.properties)) return;
    for (const [name, child] of Object.entries(node.properties)) {
      if (!isObject(child)) continue;
      if (Object.hasOwn(child, 'default')) found.push([`${path}${name}`, child.default]);
      walk(child, `${path}${name}.`);
    }
  };
  walk(schema, '');
  found.sort(([a], [b]) => (a < b ? -1 : 1));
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

/** A name for what the drawing can read of these. Names are found in the text as written, so a page
    that writes some of it in character references counts as reading everything. */
export function heldHash({ screen, css, components: all, fixture, schema, tokens }: Held): string {
  const page = readBy(screen, all);
  if (page.escaped) return digest(JSON.stringify([screen, css, all, fixture, schema, tokens]));
  const read = JSON.stringify([
    screen,
    // Every class and id of the page is among its words.
    rulesFor(css, { classes: page.words, ids: page.words }),
    page.placed.map((name) => [name, componentText(all, name)?.hash ?? null]),
    contentIn(fixture, page),
    defaultsOf(schema).filter(([path]) => page.reads(path)),
  ]);
  return digest(read + JSON.stringify(tokensNamed(tokens, [...propertiesIn(read), ...page.properties])));
}
