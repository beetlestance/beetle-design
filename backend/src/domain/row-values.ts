/* What one read of the content gets in a fixture, in every row it is read in, as the frame reads it
   (web/frame/render.ts): a row's own value, else the fixture's, else the schema's default. Pure. */
import type { Read, RowsOf } from './handoff-parts.js';

/** Rows looked at of one read: lists in lists multiply. */
const MOST = 5000;

export interface Content {
  fixture: unknown;
  schema: unknown;
}

export const member = (value: unknown, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>(
      (at, k) => (typeof at === 'object' && at !== null && Object.hasOwn(at, k) ? Reflect.get(at, k) : undefined),
      value,
    );

export const schemaPath = (path: string) => `properties.${path.replaceAll('.', '.properties.')}`;

/** A key under `chain`, read in the row of `row` that holds `item`. */
function valueIn({ fixture, schema }: Content, { key, chain }: Read, row: RowsOf | undefined, item: unknown): unknown {
  const inRow = row?.chain.every((step, i) => chain[i] === step);
  const under = row && inRow ? chain.slice(row.chain.length) : undefined;
  const own = under && item !== undefined ? member(item, [...under, key].join('.')) : undefined;
  if (own !== undefined) return own;
  const full = [...chain, key].join('.');
  return member(fixture, full) ?? member(schema, `${schemaPath(full)}.default`);
}

/** The items of the innermost list of `rows`, over every row of the lists around it. */
function itemsOf(content: Content, rows: readonly RowsOf[]): unknown[] {
  const list = rows.at(-1);
  if (!list) return [undefined];
  const around = rows.slice(0, -1);
  return itemsOf(content, around)
    .flatMap((item) => [valueIn(content, { ...list, rows: around }, around.at(-1), item)])
    .flatMap((items) => (Array.isArray(items) ? (items as unknown[]) : []))
    .slice(0, MOST);
}

export const valuesOf = (content: Content, read: Read): unknown[] =>
  itemsOf(content, read.rows).map((item) => valueIn(content, read, read.rows.at(-1), item));

/** Where the schema describes what a read gets; in a row, among the list's items. */
export function schemaOf(schema: unknown, { key, chain, rows }: Read): unknown {
  let node = schema;
  let above: readonly string[] = [];
  for (const row of rows) {
    const path = [...row.chain.slice(above.length), row.key].join('.');
    node = member(node, `${schemaPath(path)}.items`);
    above = row.chain;
  }
  return member(node, schemaPath([...chain.slice(above.length), key].join('.')));
}
