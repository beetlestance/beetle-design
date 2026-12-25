/* The whole fixtures of one run: the fewest that give every field each of its values once, all
   fields at once, each saying who got what, so that a break is traced to a field and a value. And
   the Demo content with one field alone at one value and size, which confirms it. */
import { isRecord, type ContentField } from '@beetle-design/contracts';
import { demoRows, listsIn, rowFields, rowsOf, valueIn, write, type Content, type Fixture } from './fixture.js';
import { worstRows } from './sets.js';
import { valuesOf, type Value } from './values.js';

export interface Use {
  field: string;
  /** The row of its list; null for a field of its own. */
  row: number | null;
  value: string;
  /** Characters or rows; 0 for a value without a size. */
  size: number;
}

export interface Round {
  fixture: Fixture;
  uses: Use[];
}

interface ListPlan {
  list: ContentField;
  fields: { field: ContentField; values: Value[] }[];
  /** The list's own value in the first rounds. */
  values: Value[];
  /** Rows of a round that gives the list no value of its own. */
  rows: number;
}

const rowsIn = (plan: ListPlan, r: number) => plan.values[r]?.at ?? (plan.values[r] ? 0 : plan.rows);

/** Rounds until every row value of the list has had a row. */
function roundsFor(plan: ListPlan): number {
  const most = Math.max(0, ...plan.fields.map((f) => f.values.length));
  let rounds = plan.values.length;
  let rows = plan.values.reduce((sum, v) => sum + v.at, 0);
  while (rows < most && plan.rows > 0) {
    rows += plan.rows;
    rounds += 1;
  }
  return rounds;
}

function planOf(content: Content, list: ContentField): ListPlan {
  const fields = rowFields(content, list).map((field) => ({ field, values: valuesOf(field) }));
  return { list, fields, values: valuesOf(list), rows: worstRows(content.fixture, list) };
}

interface Given {
  row: Fixture;
  uses: Use[];
}

/** Row `i` of a round; `from` is how many rows the rounds before had. Each field starts one value
    further on, so that one row is not all long text. */
function fillRow(plan: ListPlan, row: unknown, i: number, from: number): Given {
  const start: Given = { row: isRecord(row) ? row : {}, uses: [] };
  return plan.fields.reduce((out, { field, values }, j) => {
    const value = values[(from + i + j) % values.length];
    if (!value) return out;
    const was = valueIn(out.row, field.key, field);
    return {
      row: write(out.row, field.key, value.make(value.at, was)),
      uses: [...out.uses, { field: field.name, row: i, value: value.id, size: value.at }],
    };
  }, start);
}

function fillList(content: Content, plan: ListPlan, r: number): { rows: unknown[]; uses: Use[] } {
  const own = plan.values[r];
  let from = 0;
  for (let before = 0; before < r; before += 1) from += rowsIn(plan, before);
  const given = rowsOf(content.fixture, plan.list, rowsIn(plan, r)).map((row, i) => fillRow(plan, row, i, from));
  const listUse = own ? [{ field: plan.list.name, row: null, value: own.id, size: own.at }] : [];
  return { rows: given.map((g) => g.row), uses: [...listUse, ...given.flatMap((g) => g.uses)] };
}

export function roundsOf(content: Content): Round[] {
  const plans = listsIn(content).map((list) => planOf(content, list));
  const alone = content.fields
    .filter((f) => f.list === null && f.kind !== 'list')
    .map((field) => ({ field, values: valuesOf(field) }))
    .filter((f) => f.values.length > 0);
  const count = Math.max(0, ...alone.map((f) => f.values.length), ...plans.map(roundsFor));
  return Array.from({ length: count }, (_, r) => {
    let fixture = content.fixture;
    const uses: Use[] = [];
    for (const plan of plans) {
      const list = fillList(content, plan, r);
      fixture = write(fixture, plan.list.name, list.rows);
      uses.push(...list.uses);
    }
    for (const { field, values } of alone) {
      const value = values[r % values.length] as Value;
      fixture = write(fixture, field.name, value.make(value.at, valueIn(content.fixture, field.name, field)));
      uses.push({ field: field.name, row: null, value: value.id, size: value.at });
    }
    return { fixture, uses };
  });
}

/** One row of a list changed: the Demo rows, as many more as it takes to reach it. */
function inRow(content: Content, field: ContentField, row: number, change: (r: Fixture) => Fixture) {
  const list = content.fields.find((f) => f.name === field.list);
  if (!list) return undefined;
  const rows = rowsOf(content.fixture, list, Math.max(row + 1, demoRows(content.fixture, list).length));
  const target = rows[row];
  if (!isRecord(target)) return undefined;
  rows[row] = change(target);
  return write(content.fixture, list.name, rows);
}

/** Which value of which field, and at what size (the value's own when left out). */
export interface Alone {
  field: string;
  value: string;
  size?: number;
  /** For a row's field; the first row when left out. */
  row?: number | null;
}

/** The Demo content with one field alone at one value. Undefined when there is no such field or
    value, or its list has no rows to change. */
export function aloneOf(content: Content, { field: name, value: id, size, row }: Alone): Fixture | undefined {
  const field = content.fields.find((f) => f.name === name);
  const value = field && valuesOf(field).find((v) => v.id === id);
  if (!field || !value) return undefined;
  const make = (was: unknown) => value.make(size ?? value.at, was);
  if (field.list !== null)
    return inRow(content, field, row ?? 0, (r) => write(r, field.key, make(valueIn(r, field.key, field))));
  if (field.kind !== 'list') return write(content.fixture, name, make(valueIn(content.fixture, name, field)));
  const rows = id === 'none' ? [] : rowsOf(content.fixture, field, size ?? value.at);
  return write(content.fixture, name, rows);
}

/** The Demo content with several fields at their values at once, a list's own first. */
export function withUses(content: Content, uses: readonly Use[]): Fixture {
  const ordered = [...uses].sort((a, b) => Number(a.row !== null) - Number(b.row !== null));
  return ordered.reduce((fixture, use) => aloneOf({ ...content, fixture }, use) ?? fixture, content.fixture);
}
