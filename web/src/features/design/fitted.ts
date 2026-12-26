/* A thumbnail is sent only what its screen can use of the design: each frame keeps its own copy, and
   there are many. The page it draws is the one the whole design would draw, errors included: the
   components placed, the style rules that can apply and the schema's defaults for the keys bound.
   Made once for a version's screen, so the frames of one screen are given the same objects. */
import type { LoadPayload } from '../../../frame/protocol.js';
import { parseMarkup } from './markup.js';
import { readPage } from './page.js';
import { rulesFor } from './styles.js';

type Drawn = Omit<LoadPayload, 'key'>;
type Fit = Pick<Drawn, 'css' | 'components' | 'schema'>;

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

function fit({ components, css, schema, screen }: Drawn): Fit {
  // As the runtime parses it: a `<template>` of the screen's own is not drawn.
  const page = readPage(components, parseMarkup(`<body>${screen}</body>`).body, screen);
  return {
    css: rulesFor(css, page),
    components: Object.fromEntries(Object.entries(components).filter(([name]) => page.used.has(name))),
    schema: defaultsFor(schema, page.keys),
  };
}

/** By a version's components, then by screen. */
const made = new WeakMap<Drawn['components'], Map<string, { from: Drawn; fit: Fit }>>();

export function fitted(payload: Drawn): Drawn {
  const screens = made.get(payload.components) ?? new Map<string, { from: Drawn; fit: Fit }>();
  made.set(payload.components, screens);
  let known = screens.get(payload.screen);
  if (!known || known.from.css !== payload.css || known.from.schema !== payload.schema) {
    known = { from: payload, fit: fit(payload) };
    screens.set(payload.screen, known);
  }
  return { ...payload, ...known.fit };
}
