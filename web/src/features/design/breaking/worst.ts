/* Worst case after a run: the fixed set, with what was seen to break at a size put into it. Values
   that compete for one field go into different rows of their list; what needs the same single field
   twice, and a translation, stays off the page. */
import { readPath, type ContentField } from '@beetle-design/contracts';
import type { Finding } from './findings.js';
import { listsIn, rowsOf, write, type Fixture } from './fixture.js';
import { aloneOf, type Use } from './rounds.js';
import type { ScreenContent } from './screen.js';
import { setOf } from './sets.js';
import { valuesOf } from './values.js';

const fieldOf = (content: ScreenContent, use: Use) => content.fields.find((f) => f.name === use.field);

/** A list's own value: its number of rows. */
const ofList = (content: ScreenContent, use: Use) => use.row === null && fieldOf(content, use)?.kind === 'list';

/** A row that gets values is the Demo row again, so that only what broke there is on it. */
function cleared(content: ScreenContent, fixture: Fixture, list: ContentField, row: number): Fixture {
  const rows = readPath(fixture, list.name);
  if (!Array.isArray(rows) || row >= rows.length) return fixture;
  const next = [...(rows as unknown[])];
  next[row] = rowsOf(content.fixture, list, row + 1)[row];
  return write(fixture, list.name, next);
}

/** The Worst case set with these values in it. */
export function worstWith(content: ScreenContent, uses: readonly Use[]): Fixture {
  const lists = listsIn(content);
  const done = new Set<string>();
  const put = (fixture: Fixture, use: Use) => aloneOf({ ...content, fixture }, use) ?? fixture;
  let out = uses.filter((u) => ofList(content, u)).reduce(put, setOf(content, 'worst'));
  for (const use of uses.filter((u) => !ofList(content, u))) {
    const list = lists.find((l) => l.name === fieldOf(content, use)?.list);
    if (list && use.row !== null && !done.has(`${list.name}|${use.row}`)) {
      done.add(`${list.name}|${use.row}`);
      out = cleared(content, out, list, use.row);
    }
    out = put(out, use);
  }
  return out;
}

/** What is on the page so far. */
interface Taken {
  uses: Use[];
  /** By list and row: the fields that have a value there. */
  rows: Map<string, Set<string>>;
}

/** The row for some fields of one list: the one they were seen in, else any still empty, else one
    where those fields are not taken. */
function rowFor(content: ScreenContent, taken: Taken, worst: Fixture, group: Use[]): number | undefined {
  const [first] = group as [Use, ...Use[]];
  const list = fieldOf(content, first)?.list ?? '';
  const rows = readPath(worst, list);
  const all = Array.from({ length: Array.isArray(rows) ? rows.length : 0 }, (_, i) => i);
  const order = [...all.filter((i) => i === first.row), ...all.filter((i) => i !== first.row)];
  const holds = (i: number) => taken.rows.get(`${list}|${i}`);
  return order.find((i) => !holds(i)) ?? order.find((i) => group.every((u) => !holds(i)?.has(u.field)));
}

/** A field with one value on a page: a field of its own, or a list's number of rows. */
function alone(content: ScreenContent, taken: Taken, use: Use): boolean {
  const known = taken.uses.find((u) => u.field === use.field && u.row === null);
  if (known) return known.value === use.value;
  // A list with fewer rows than the set would take the others' rows away.
  if (ofList(content, use) && valuesOf(fieldOf(content, use) as ContentField)[0]?.id !== use.value) return false;
  taken.uses.push(use);
  return true;
}

/** Puts one finding's values on the page, all of them or none. */
function add(content: ScreenContent, taken: Taken, worst: Fixture, uses: Use[]): void {
  const next: Taken = { uses: [...taken.uses], rows: new Map(taken.rows) };
  const groups = new Map<string, Use[]>();
  for (const use of uses.filter((u) => u.row !== null)) {
    // The same value of the same field is there already.
    if (next.uses.some((u) => u.row !== null && u.field === use.field && u.value === use.value)) continue;
    const key = `${fieldOf(content, use)?.list}|${use.row}`;
    groups.set(key, [...(groups.get(key) ?? []), use]);
  }
  for (const [key, group] of groups) {
    const row = rowFor(content, next, worst, group);
    if (row === undefined) return;
    const at = `${key.split('|')[0]}|${row}`;
    next.rows.set(at, new Set([...(next.rows.get(at) ?? []), ...group.map((u) => u.field)]));
    next.uses.push(...group.map((u) => ({ ...u, row })));
  }
  if (!uses.filter((u) => u.row === null).every((use) => alone(content, next, use))) return;
  Object.assign(taken, next);
}

/** The whole value, not only as much of it as first breaks. */
function whole(content: ScreenContent, use: Use): Use {
  const field = fieldOf(content, use);
  const value = field && valuesOf(field).find((v) => v.id === use.value);
  return value ? { ...use, size: value.at } : use;
}

/** What to put into the Worst case set for one place, the worst findings first. */
export function worstUses(content: ScreenContent, findings: readonly Finding[], place: string): Use[] {
  const taken: Taken = { uses: [], rows: new Map() };
  const worst = setOf(content, 'worst');
  for (const finding of findings) {
    const shown = finding.at[place];
    if (shown && !finding.if)
      add(
        content,
        taken,
        worst,
        shown.uses.map((u) => whole(content, u)),
      );
  }
  return taken.uses;
}
