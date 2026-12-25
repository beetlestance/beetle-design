/* Reading content.schema.json and a fixture, which both come from a design: own keys only, and
   never `__proto__`. */

export type Schema = Record<string, unknown>;

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export const own = (o: unknown, key: string): unknown => (isRecord(o) && Object.hasOwn(o, key) ? o[key] : undefined);

/** The value at a dotted key: "inbox.title". */
export const readPath = (o: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((at, part) => own(at, part), o);

/** The schema of a dotted key, through objects. */
export function schemaAt(schema: unknown, path: string): Schema | undefined {
  const found = path.split('.').reduce<unknown>((at, part) => own(own(at, 'properties'), part), schema);
  return isRecord(found) ? found : undefined;
}

/** The first type that is not null; an untyped schema's from its shape. */
export function typeOf(schema: Schema): string | undefined {
  const type = own(schema, 'type');
  const first = Array.isArray(type) ? type.find((t) => t !== 'null') : type;
  if (typeof first === 'string') return first;
  if (isRecord(own(schema, 'properties'))) return 'object';
  if (isRecord(own(schema, 'items'))) return 'array';
  const sample: unknown = Array.isArray(own(schema, 'enum')) ? (own(schema, 'enum') as unknown[])[0] : undefined;
  return sample === undefined || sample === null ? undefined : typeof sample;
}

export const numberIn = (schema: Schema, key: string): number | undefined => {
  const v = own(schema, key);
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
};
