/* The four contents a live screen can be looked at with: Worst case, Empty, One and Many. Each is a
   whole fixture made from the Demo one, the same every time. */
import { isMeasure, own, type ContentField } from '@beetle-design/contracts';
import { demoRows, listsIn, rowFields, rowsOf, valueIn, write, type Content, type Fixture } from './fixture.js';
import { countOf, MANY_ROWS, rowLimits, valuesOf, type Value } from './values.js';

export type SetId = 'worst' | 'empty' | 'one' | 'many';

/** Enough rows to mix the failures over, even when the Demo content has fewer. */
const WORST_ROWS = 8;

export function worstRows(fixture: Fixture, list: ContentField): number {
  const { min, max } = rowLimits(list.schema);
  return Math.min(max, Math.max(min, WORST_ROWS, demoRows(fixture, list).length));
}

const made = (value: Value, was: unknown) => value.make(value.at, was);

const real = (values: Value[]) => values.filter((v) => v.id !== 'empty');

/** The worst single value of a field: the first, and of fixed choices the longest. */
function worstOf(field: ContentField): Value | undefined {
  const values = real(valuesOf(field));
  if (!Array.isArray(own(field.schema, 'enum'))) return values[0];
  return [...values].sort((a, b) => b.label.length - a.label.length)[0];
}

/** Which value each row of the first text of a list gets: a long one, one letter, another script. */
const LEADING = ['words', null, 'one', null, 'rtl', 'accented', 'suffix', 'word', 'chinese', 'emoji'];

/** The text that says which row is which: the first name, label or file name. */
const leading = (fields: ContentField[]) =>
  fields.find((f) => ['person-name', 'file-name', 'label'].includes(f.kind ?? ''));

/** Addresses first: theirs is the second row. */
const ORDER = ['email', 'link', 'file-name', 'id'];
const rank = (f: ContentField) => ORDER.indexOf(f.kind ?? '') + 1 || ORDER.length + 1;

/** A row field's value in row `i`, or undefined to leave the Demo one. `k` is its place among the
    other fields, so that each has its worst in another row. */
function inRow(field: ContentField, i: number, k: number, lead: boolean): Value | undefined {
  if (field.kind === null) return undefined;
  const values = valuesOf(field);
  if (Array.isArray(own(field.schema, 'enum'))) return values[i % values.length];
  const byId = (id: string | null | undefined) => values.find((v) => v.id === id);
  if (lead) return byId(LEADING[i % LEADING.length]);
  if (field.optional && i === 3 + (k % 3)) return byId('empty');
  const others = real(values);
  const turn = (i + 8 - ((1 + k) % 8)) % 8;
  return turn === 0 ? others[0] : turn === 3 ? others[1] : undefined;
}

function worstList(content: Content, list: ContentField): unknown[] {
  const fields = rowFields(content, list);
  const lead = leading(fields);
  const others = fields.filter((f) => f !== lead).sort((a, b) => rank(a) - rank(b));
  return rowsOf(content.fixture, list, worstRows(content.fixture, list)).map((row, i) =>
    fields.reduce((out, f) => {
      const value = inRow(f, i, others.indexOf(f), f === lead);
      return value ? write(out, f.key, made(value, valueIn(out, f.key, f))) : out;
    }, row as Fixture),
  );
}

const emptied = (field: ContentField) => field.optional && valuesOf(field).some((v) => v.id === 'empty');

/** The count of things that a set of one shows as 1. */
const one = (field: ContentField) =>
  field.kind === 'count' && !isMeasure(field.demo) ? valuesOf(field).find((v) => v.id === '1') : undefined;

/** A list's rows in a set. */
function rowsIn(content: Content, list: ContentField, set: SetId): unknown[] {
  if (set === 'worst') return worstList(content, list);
  const { min, max } = rowLimits(list.schema);
  const n = { empty: min, one: Math.min(max, Math.max(min, 1)), many: Math.min(max, MANY_ROWS) }[set];
  const rows = rowsOf(content.fixture, list, n);
  if (set === 'many') return rows;
  const changes = rowFields(content, list).flatMap((field) => {
    const change = ownValue(field, set, valueIn(rows[0], field.key, field));
    return change ? [{ key: field.key, value: change.value }] : [];
  });
  return rows.map((row) => changes.reduce((out, c) => write(out, c.key, c.value), row as Fixture));
}

/** A field of its own in a set, or undefined to leave the Demo value: the interface's own words
    stay as the design has them. */
function ownValue(field: ContentField, set: SetId, was: unknown): { value: unknown } | undefined {
  // Switches and symbols are the design's own too.
  if (field.copy || field.kind === null) return undefined;
  if (set === 'empty') return emptied(field) ? { value: '' } : undefined;
  if (set === 'one') {
    const value = one(field);
    return value && { value: made(value, was) };
  }
  if (set === 'many') return undefined;
  const worst = worstOf(field);
  return worst && { value: made(worst, was) };
}

export function setOf({ holds, ...all }: Content, set: SetId): Fixture {
  const content = holds ? { ...all, fields: all.fields.filter(holds) } : all;
  let out = content.fixture;
  const rows = new Map<string, number>();
  for (const list of listsIn(content)) {
    const next = rowsIn(content, list, set);
    rows.set(list.name, next.length);
    out = write(out, list.name, next);
  }
  for (const field of content.fields) {
    if (field.list !== null || field.kind === 'list') continue;
    const count = field.countOf === null ? undefined : rows.get(field.countOf);
    const next =
      count === undefined ? ownValue(field, set, valueIn(out, field.name, field)) : { value: countOf(field, count) };
    if (next) out = write(out, field.name, next.value);
  }
  return out;
}
