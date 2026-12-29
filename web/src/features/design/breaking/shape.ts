/* The schema of what a screen binds: what content.schema.json says, and for a key it does not
   describe the shape of what the content holds there. With it, a sample of that content, which the
   kinds are guessed from. */
import { isRecord, own, typeOf, type Schema } from '@beetle-design/contracts';

export interface Shaped {
  schema: Schema;
  demo: unknown;
}

/** Rows of a list kept as a sample. */
const ROWS = 50;

const filled = (v: unknown) => v !== undefined && v !== null && v !== '';
const SWITCH = /^(true|false)$/;

/** A text, a number or a switch, by every value the content has for it. */
function scalarOf(values: readonly unknown[]): Schema | undefined {
  const texts = values.filter((v) => typeof v === 'string');
  if (texts.length > 0) {
    // A switch written as text, for an attribute: it has its two values and no other.
    const switched = texts.every((v) => SWITCH.test(v));
    return { type: 'string', ...(switched && { enum: ['false', 'true'] }) };
  }
  const numbers = values.filter((v) => typeof v === 'number');
  if (numbers.length > 0) return { type: numbers.every(Number.isInteger) ? 'integer' : 'number' };
  return values.some((v) => typeof v === 'boolean') ? { type: 'boolean' } : undefined;
}

function leaf(said: Schema | undefined, values: readonly unknown[]): Shaped | undefined {
  const found = said && typeOf(said) !== undefined ? undefined : scalarOf(values);
  if (!said && !found) return undefined;
  return { schema: { ...found, ...said }, demo: values.find(filled) ?? values[0] };
}

/** A list: `paths` are keys of its rows. */
function listOf(said: Schema | undefined, values: readonly unknown[], paths: readonly string[][]): Shaped {
  const rows = values.flatMap((v): unknown[] => (Array.isArray(v) ? v : []));
  const described = own(said, 'items');
  const items = shapeOf(isRecord(described) ? described : undefined, rows, paths)?.schema;
  return {
    schema: { type: 'array', ...said, ...(items && { items }) },
    demo: rows.length > 0 ? rows.slice(0, ROWS) : undefined,
  };
}

/** The described members that are not objects or lists: a kind is guessed from what is beside it. */
function besides(properties: unknown): [string, Schema][] {
  if (!isRecord(properties)) return [];
  return Object.entries(properties).filter(
    (e): e is [string, Schema] => isRecord(e[1]) && !['object', 'array'].includes(typeOf(e[1]) ?? ''),
  );
}

/** An object, with only the members on the way to a bound key, so that a large design's content stays
    within the fields a schema may have. */
function objectOf(
  said: Schema | undefined,
  values: readonly unknown[],
  paths: readonly string[][],
): Shaped | undefined {
  const under = new Map<string, string[][]>();
  for (const [head, ...rest] of paths)
    if (head !== undefined && head !== '__proto__') under.set(head, [...(under.get(head) ?? []), rest]);
  const described = own(said, 'properties');
  const properties = new Map(besides(described));
  const demo: [string, unknown][] = [];
  for (const [key, rest] of under) {
    const inner = own(described, key);
    const held = values.flatMap((v) => (own(v, key) === undefined ? [] : [own(v, key)]));
    const made = shapeOf(isRecord(inner) ? inner : undefined, held, rest);
    if (!made) continue;
    properties.set(key, made.schema);
    demo.push([key, made.demo]);
  }
  if (demo.length === 0 && !said) return undefined;
  return {
    schema: { ...said, type: 'object', properties: Object.fromEntries(properties) },
    demo: Object.fromEntries(demo),
  };
}

const form = (v: unknown) => (Array.isArray(v) ? 'array' : isRecord(v) ? 'object' : 'scalar');

/** The schema's node, unless the content holds something else altogether there, a list where it says
    an object: then it was written for another key than this one. */
function describes(said: Schema | undefined, values: readonly unknown[]): Schema | undefined {
  const type = said && typeOf(said);
  if (type === undefined || type === 'array') return said;
  const held = values.filter((v) => v !== undefined && v !== null).map(form);
  if (held.includes('array')) return undefined;
  return held.length === 0 || held.includes(type === 'object' ? 'object' : 'scalar') ? said : undefined;
}

/** `values` are what each file of content holds here, the Demo content's first; `paths` the keys bound
    from here on. Undefined where neither the schema nor the content says anything. */
export function shapeOf(
  node: Schema | undefined,
  values: readonly unknown[],
  paths: readonly string[][],
): Shaped | undefined {
  const said = describes(node, values);
  const type = said && typeOf(said);
  if (type === 'array' || (type === undefined && values.some(Array.isArray))) return listOf(said, values, paths);
  const inside = paths.some((p) => p.length > 0);
  if (type === 'object' || (type === undefined && inside)) return objectOf(said, values, paths);
  return leaf(said, values);
}
