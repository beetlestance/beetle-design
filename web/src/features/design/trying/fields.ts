/* The content fields a screen shows, from what it binds (`../breaking/bound.ts`) and
   content.schema.json, each with the state that shows it. */
import type { TriedKey } from '../../../../frame/protocol.js';
import { boundOn } from '../breaking/bound.js';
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

export function fieldsOf(design: Design, screen: ScreenDef): Field[] {
  const out = new Map<string, Field>();
  for (const { key, list, state } of boundOn(design, screen)) {
    const row = list === null ? undefined : partOf(own(partOf(design.schema, list), 'items'), key);
    const schema = row ?? partOf(design.schema, key);
    const name = row ? `${list}.${key}` : key;
    if (schema && !out.has(name)) out.set(name, { name, key, list: row ? list : null, schema, state });
  }
  return [...out.values()];
}
