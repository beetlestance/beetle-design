/* The content fields a screen shows, from its markup, its components and content.schema.json, each
   with the state that shows it: what a state opens is tried with it open. */
import type { TriedKey } from '../../../../frame/protocol.js';
import { parseMarkup } from '../markup.js';
import type { Design, ScreenDef, StateDef } from '../model.js';

export type Schema = Record<string, unknown>;

export interface Field extends TriedKey {
  /** "inbox.count", or "tasks.title" for a field of a list's rows. */
  name: string;
  schema: Schema;
  state: StateDef;
}

const isRecord = (v: unknown): v is Schema => typeof v === 'object' && v !== null && !Array.isArray(v);

export const own = (o: unknown, key: string): unknown => (isRecord(o) && Object.hasOwn(o, key) ? o[key] : undefined);

const partOf = (schema: unknown, key: string): Schema | undefined => {
  const found = key.split('.').reduce<unknown>((at, part) => own(own(at, 'properties'), part), schema);
  // `__proto__` is no key a fixture can be given.
  return isRecord(found) && !key.split('.').includes('__proto__') ? found : undefined;
};

const parse = (html: string): ParentNode => {
  const page = parseMarkup(html);
  return page.querySelector('template')?.content ?? page.body;
};

const keysOf = (el: Element) =>
  [...el.attributes].filter((a) => /^data-(k|v|bind-.+)$/.test(a.name)).map((a) => a.value);

interface Place {
  list: string | null;
  state: StateDef;
  depth: number;
}

/** The states of a screen: the plain one, and which element each other one opens. */
function statesOf(screen: ScreenDef) {
  const plain = screen.states.find((s) => s.open === null) ?? (screen.states[0] as StateDef);
  return { plain, opening: new Map(screen.states.flatMap((s) => (s.open === null ? [] : [[s.open, s] as const]))) };
}

export function fieldsOf(design: Design, screen: ScreenDef): Field[] {
  const { plain, opening } = statesOf(screen);
  const out = new Map<string, Field>();
  const add = (key: string, { list, state }: Place) => {
    const row = list === null ? undefined : partOf(own(partOf(design.schema, list), 'items'), key);
    const schema = row ?? partOf(design.schema, key);
    const name = row ? `${list}.${key}` : key;
    if (schema && !out.has(name)) out.set(name, { name, key, list: row ? list : null, schema, state });
  };
  const used = (el: Element) => {
    const html = el.localName === 'bd-use' ? own(design.components, el.getAttribute('name') ?? '') : undefined;
    return typeof html === 'string' ? parse(html) : undefined;
  };
  const enter = (el: Element, { list, state, depth }: Place) => {
    const here = { list, depth, state: opening.get(el.getAttribute('data-id') ?? '') ?? state };
    const each = el.getAttribute('data-each');
    for (const key of keysOf(el)) add(key, here);
    if (each !== null) add(each, { ...here, list: null });
    const inside = { ...here, list: each ?? list };
    const component = depth < 8 ? used(el) : undefined;
    if (component) walk(component, { ...inside, depth: depth + 1 });
    walk(el, inside);
  };
  const walk = (parent: ParentNode, at: Place) => {
    for (const el of parent.children) enter(el, at);
  };
  const html = design.html[screen.id];
  if (html !== undefined) walk(parse(html), { list: null, state: plain, depth: 0 });
  return [...out.values()];
}
