/* Renaming a press everywhere it is written, as one operation: the rules that answer it
   (interactions.json), the flows' steps, markup (`press`, `data-press`, and a property a component
   presses with), and the content that gives a control its press. Pure: files in, changed files out. */
import { PRESS_ATTR, PROP_PREFIX, usedBy } from '@beetle-design/contracts/attributes';
import { ALL_FILE } from '@beetle-design/contracts/interactions';
import type { Element } from './design-html.js';

export interface Rename {
  from: string;
  to: string;
}

type Parse = (text: string) => Element[];
type Json = Record<string, unknown>;

/** A JSON file rewritten as the caller keeps its own. */
type Write = (value: unknown, before: string) => string;

export interface Renamed {
  /** The files that change, with their new text. */
  files: Map<string, string>;
  /** How many places wrote the old name, and how many the new one already. */
  found: number;
  taken: number;
}

interface Tally extends Rename {
  found: number;
  taken: number;
}

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

function renamed(value: unknown, tally: Tally): unknown {
  if (value === tally.to) tally.taken += 1;
  if (value !== tally.from) return value;
  tally.found += 1;
  return tally.to;
}

/** The names a press is given by: `press`, and each property a component presses with; and the
    content keys (their last part) a control reads its press from. */
function givenBy(files: ReadonlyMap<string, string>, parse: Parse) {
  const elements = [...files].flatMap(([path, text]) => (path.endsWith('.html') ? parse(text) : []));
  const props = new Set(['press']);
  const keys = new Set<string>();
  const read = (value: string | undefined) => {
    if (value === undefined) return;
    if (value.startsWith(PROP_PREFIX)) props.add(value.slice(PROP_PREFIX.length));
    else keys.add(value.slice(value.lastIndexOf('.') + 1));
  };
  for (const { attrs } of elements) {
    read(attrs.get('data-attr-press'));
    read(attrs.get('data-attr-data-press'));
    const own = attrs.get(PRESS_ATTR);
    if (own?.startsWith(PROP_PREFIX)) props.add(own.slice(PROP_PREFIX.length));
  }
  // A use may take such a property from the content.
  for (const { tag, attrs } of elements)
    if (usedBy(tag) !== undefined)
      for (const prop of props) {
        const key = attrs.get(`data-attr-${prop}`);
        if (key !== undefined) read(key);
      }
  return { props, keys };
}

/** Where an element writes a press. */
const writing = ({ tag, attrs }: Element, props: ReadonlySet<string>): string[] =>
  (usedBy(tag) === undefined ? [PRESS_ATTR] : [...props]).filter((name) => attrs.has(name));

/** Only the attributes that change are rewritten, so the file keeps its formatting. */
function markupIn(text: string, props: ReadonlySet<string>, { parse, tally }: { parse: Parse; tally: Tally }) {
  const spans: { name: string; start: number; end: number }[] = [];
  for (const el of parse(text))
    for (const name of writing(el, props)) {
      if (renamed(el.attrs.get(name), tally) === el.attrs.get(name)) continue;
      const at = el.spans.indexOf(name);
      spans.push({ name, start: el.spans[at + 1] as number, end: el.spans[at + 2] as number });
    }
  return spans
    .sort((a, b) => b.start - a.start)
    .reduce((out, { name, start, end }) => `${out.slice(0, start)}${name}="${tally.to}"${out.slice(end)}`, text);
}

/** `on` of one place: the rule moves to the new name, where it was. */
function rulesOf(on: unknown, tally: Tally): unknown {
  if (!isObject(on)) return on;
  return Object.fromEntries(Object.entries(on).map(([press, rule]) => [renamed(press, tally) as string, rule]));
}

function interactionsIn(file: unknown, tally: Tally): unknown {
  if (!isObject(file)) return file;
  const out: Json = { ...file };
  if ('on' in out) out.on = rulesOf(out.on, tally);
  if (isObject(out.states))
    out.states = Object.fromEntries(
      Object.entries(out.states).map(([id, state]) => [
        id,
        isObject(state) && 'on' in state ? { ...state, on: rulesOf(state.on, tally) } : state,
      ]),
    );
  return out;
}

function stepOf(step: unknown, tally: Tally): unknown {
  return isObject(step) ? { ...step, do: renamed(step.do, tally) } : renamed(step, tally);
}

function flowsFileIn(file: unknown, tally: Tally): unknown {
  if (!isObject(file) || !Array.isArray(file.flows)) return file;
  const flows = file.flows.map((flow: unknown) =>
    isObject(flow) && Array.isArray(flow.steps) ? { ...flow, steps: flow.steps.map((s) => stepOf(s, tally)) } : flow,
  );
  return { ...file, flows };
}

/** Every value under one of the keys, at any depth; in a schema, also what such a key may be. */
function contentIn(value: unknown, keys: ReadonlySet<string>, tally: Tally): unknown {
  if (Array.isArray(value)) return value.map((item) => contentIn(item, keys, tally));
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => {
      if (!keys.has(key)) return [key, contentIn(inner, keys, tally)];
      if (isObject(inner) && 'type' in inner) return [key, allowedIn(inner, tally)];
      return [key, typeof inner === 'string' ? renamed(inner, tally) : contentIn(inner, keys, tally)];
    }),
  );
}

function allowedIn(schema: Json, tally: Tally): Json {
  const out: Json = { ...schema };
  if (Array.isArray(out.enum)) out.enum = out.enum.map((v) => renamed(v, tally));
  for (const word of ['const', 'default']) if (word in out) out[word] = renamed(out[word], tally);
  return out;
}

const CONTENT = /^(?:fixtures|locales)\/.+\.json$|^screens\/[^/]+\/data\/.+\.json$|^content\.schema\.json$/;

function jsonIn(path: string, value: unknown, keys: ReadonlySet<string>, tally: Tally): unknown {
  if (path === ALL_FILE || /^screens\/[^/]+\/interactions\.json$/.test(path)) return interactionsIn(value, tally);
  if (path === 'flows.json') return flowsFileIn(value, tally);
  return CONTENT.test(path) ? contentIn(value, keys, tally) : value;
}

export function renamePress(
  files: ReadonlyMap<string, string>,
  { from, to }: Rename,
  { parse, write }: { parse: Parse; write: Write },
): Renamed {
  const tally: Tally = { from, to, found: 0, taken: 0 };
  const { props, keys } = givenBy(files, parse);
  const changed = new Map<string, string>();
  for (const [path, text] of files) {
    const before = tally.found;
    if (path.endsWith('.html')) {
      const next = markupIn(text, props, { parse, tally });
      if (tally.found > before) changed.set(path, next);
    } else if (path.endsWith('.json')) {
      const next = jsonIn(path, JSON.parse(text) as unknown, keys, tally);
      if (tally.found > before) changed.set(path, write(next, text));
    }
  }
  return { files: changed, found: tally.found, taken: tally.taken };
}
