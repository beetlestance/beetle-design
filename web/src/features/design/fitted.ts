/* A thumbnail is sent only what its screen can use of the design: each frame keeps its own copy, and
   there are many. The page it draws is the one the whole design would draw, errors included: the
   components placed, the style rules that can apply and the schema's defaults for the keys bound.
   Only live payloads and the last screen keep the prepared inputs. */
import type { LoadPayload } from '../../../frame/protocol.js';
import { readPage } from './page.js';
import { rulesFor } from './styles.js';

type Drawn = Omit<LoadPayload, 'key'>;
type Fit = Pick<Drawn, 'css' | 'components' | 'schema' | 'fixture'>;

const own = (at: unknown, key: string): unknown =>
  at && typeof at === 'object' && Object.hasOwn(at, key) ? Reflect.get(at, key) : undefined;

/** A key may be named `__proto__`, which assigning would not add. */
const add = <T>(at: object, key: string, value: T): T => {
  Object.defineProperty(at, key, { value, enumerable: true, writable: true, configurable: true });
  return value;
};

/** The schema's defaults for these content keys, each where the runtime reads it (frame/render.ts). */
function defaultsFor(schema: Drawn['schema'], keys: ReadonlySet<string>): Drawn['schema'] {
  const out: Drawn['schema'] = {};
  for (const key of keys) {
    const path = `properties.${key.replaceAll('.', '.properties.')}`.split('.');
    const value = own(path.reduce(own, schema), 'default');
    if (value === undefined) continue;
    let at: object = out;
    for (const part of path) at = (own(at, part) as object | undefined) ?? add(at, part, {});
    add(at, 'default', value);
  }
  return out;
}

/** What the schema says at these content keys and of the objects around them, and nothing of their
    other members: enough to draw a page, stamp it and list its fields. */
export function schemaFor(schema: Drawn['schema'], keys: ReadonlySet<string>): Drawn['schema'] {
  const said = (node: object) => Object.fromEntries(Object.entries(node).filter(([name]) => name !== 'properties'));
  const out: Drawn['schema'] = said(schema);
  for (const key of keys) {
    let from: unknown = schema;
    let to: object = out;
    for (const part of key.split('.')) {
      from = own(own(from, 'properties'), part);
      if (!from || typeof from !== 'object') break;
      const members = (own(to, 'properties') as object | undefined) ?? add(to, 'properties', {});
      to = (own(members, part) as object | undefined) ?? add(members, part, said(from));
    }
  }
  return out;
}

// Copy only top-level branches. Keep each list and component scope intact,
// including fallbacks read inside rows and nested uses.
function fixtureFor(fixture: Drawn['fixture'], keys: ReadonlySet<string>) {
  const roots = new Set([...keys].map((key) => key.split('.', 1)[0] ?? ''));
  const out: Drawn['fixture'] = {};
  for (const name of roots) if (Object.hasOwn(fixture, name)) add(out, name, fixture[name]);
  return out;
}

function fit({ components, css, schema, screen, fixture }: Drawn): Fit {
  // As the runtime parses it: a `<template>` of the screen's own is not drawn.
  const page = readPage(components, screen, false);
  return {
    css: rulesFor(css, page),
    components: Object.fromEntries(Object.entries(components).filter(([name]) => page.used.has(name))),
    schema: defaultsFor(schema, page.keys),
    fixture: fixtureFor(fixture, page.keys),
  };
}

// A version can outlive Matrix. Do not accumulate a filtered stylesheet
// and the original payload for every screen ever scrolled past.
const active = new WeakMap<Drawn, Drawn>();
const last = new WeakMap<
  Drawn['components'],
  { screen: string; css: string; schema: Drawn['schema']; fixture: Drawn['fixture']; inputs: Fit }
>();

export function fitted(payload: Drawn): Drawn {
  const found = active.get(payload);
  if (found) return found;
  const { components, screen, css, schema, fixture } = payload;
  let known = last.get(components);
  if (!known || known.screen !== screen || known.css !== css || known.schema !== schema || known.fixture !== fixture) {
    known = { screen, css, schema, fixture, inputs: fit(payload) };
    last.set(components, known);
  }
  const result = { ...payload, ...known.inputs };
  active.set(payload, result);
  return result;
}
