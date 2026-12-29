/* A fixture's values by field: reading, writing a copy, and the rows of its lists. */
import { contentFields, isRecord, numberIn, own, readPath, typeOf, type ContentField } from '@beetle-design/contracts';
import { plainOf } from './catalog.js';

export type Fixture = Record<string, unknown>;

/** One screen's content: its Demo fixture and the fields it shows. */
export interface Content {
  fixture: Fixture;
  fields: readonly ContentField[];
  /** The fields a whole set fills, when not every one. */
  holds?: (field: ContentField) => boolean;
}

/** A copy with one value set, making the objects on the way that are not there. */
export function write(o: Fixture, key: string, value: unknown): Fixture {
  const [part = '', ...rest] = key.split('.');
  if (rest.length === 0) return { ...o, [part]: value };
  const inner = own(o, part);
  return { ...o, [part]: write(isRecord(inner) ? inner : {}, rest.join('.'), value) };
}

/** A field's Demo value in a fixture or a row: what is there, else the schema's default. */
export const valueIn = (o: unknown, key: string, field: ContentField): unknown =>
  readPath(o, key) ?? own(field.schema, 'default') ?? field.demo;

export const demoRows = (fixture: Fixture, list: ContentField): unknown[] => {
  const rows = readPath(fixture, list.name) ?? own(list.schema, 'default');
  return Array.isArray(rows) ? (rows as unknown[]) : [];
};

function plainValue(field: ContentField): unknown {
  const { schema } = field;
  const listed = own(schema, 'enum');
  if (Array.isArray(listed)) return listed[0] as unknown;
  const type = typeOf(schema);
  if (type === 'boolean') return false;
  if (type === 'array') return [];
  if (type !== 'string') return numberIn(schema, 'minimum') ?? 1;
  return plainOf(field.kind).slice(0, numberIn(schema, 'maxLength'));
}

/** A row built from the schema, for a list the Demo content leaves empty. */
function sampleRow(list: ContentField): Fixture {
  const fields = contentFields(own(list.schema, 'items'), {});
  return fields
    .filter((f) => f.list === null)
    .reduce((row, f) => write(row, f.name, own(f.schema, 'default') ?? plainValue(f)), {} as Fixture);
}

/** `n` rows of a list, its Demo rows over and over. A folder screen's state may have none while
    another has, and those are whole rows: the list's own sample. */
export function rowsOf(fixture: Fixture, list: ContentField, n: number): unknown[] {
  const here = demoRows(fixture, list);
  const demo = here.length > 0 || !Array.isArray(list.demo) ? here : (list.demo as unknown[]);
  const base =
    demo.length > 0 ? demo : typeOf(own(list.schema, 'items') as Fixture) === 'object' ? [sampleRow(list)] : [];
  return base.length === 0 ? [] : Array.from({ length: n }, (_, i): unknown => structuredClone(base[i % base.length]));
}

export const listsIn = (content: Content) => content.fields.filter((f) => f.kind === 'list' && f.list === null);

/** The fields of a list's rows that can be given values; a list inside a row keeps its Demo rows. */
export const rowFields = (content: Content, list: ContentField) =>
  content.fields.filter((f) => f.list === list.name && f.kind !== 'list');
