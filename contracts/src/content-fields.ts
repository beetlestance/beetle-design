/* Every field content.schema.json describes: its kind, whether it may be missing, and which list a
   count is of. The Demo fixture's values help the guess. */
import { guessKind, isThingName, singular, wordsOf } from './content-guess.js';
import type { ContentKind } from './content-kinds.js';
import { isRecord, own, readPath, typeOf, type Schema } from './content-schema.js';

export interface ContentField {
  /** "inbox.count", or "tasks.title" for a field of a list's rows. */
  name: string;
  /** The key within a row, else the whole dotted key. */
  key: string;
  /** The list whose rows hold it; null for a field of its own. */
  list: string | null;
  schema: Schema;
  /** Null for what is left as it is: a switch, a symbol, initials. */
  kind: ContentKind | null;
  /** May be empty or missing: see `optionalIn`. */
  optional: boolean;
  /** The Demo value (a row field's first that is not empty). */
  demo: unknown;
  /** The list this count is of, when its name or its words make that plain. */
  countOf: string | null;
  /** The interface's own word (a menu entry, a heading, a button), not data. */
  copy: boolean;
}

/** A schema holds no more fields than this; the rest are left out. */
const MOST = 2000;

interface Group {
  schema: Schema;
  /** The object's dotted path, or the list's for rows. */
  prefix: string;
  list: string | null;
  /** The Demo values of this object: one, or one per row. */
  demos: unknown[];
}

const propsOf = (schema: unknown): [string, Schema][] => {
  const props = own(schema, 'properties');
  if (!isRecord(props)) return [];
  return Object.entries(props).filter((e): e is [string, Schema] => isRecord(e[1]) && e[0] !== '__proto__');
};

const filled = (v: unknown) => v !== undefined && v !== null && v !== '';

const declares = (schema: Schema) => Array.isArray(own(schema, 'required'));

const nullable = (schema: Schema) => [own(schema, 'type')].flat().includes('null');

/** Kinds a list's row can plainly do without when its schema does not say what is required. */
const EXTRAS = new Set<ContentKind | null>(['job-title', 'message', 'date', 'status', 'link']);

/** A field is optional when it may be null, or its object's `required` leaves it out. A schema that
    names no required fields says nothing, so only a row's extras are taken to be optional. */
function optionalIn(group: Group, key: string, schema: Schema, kind: ContentKind | null): boolean {
  if (nullable(schema)) return true;
  const required = own(group.schema, 'required');
  if (declares(group.schema)) return !(required as unknown[]).includes(key);
  return group.list !== null && EXTRAS.has(kind);
}

/** What the fields of one object share, worked out once for them all: an object may have thousands. */
interface Around {
  siblings: string[];
  /** The Demo texts of the object. */
  near: string[];
}

const textsOf = (demos: unknown[]) =>
  demos.flatMap((d) => (isRecord(d) ? Object.values(d).filter((v) => typeof v === 'string') : []));

function fieldOf(group: Group, path: string, schema: Schema, { siblings, near }: Around): ContentField {
  const name = group.prefix === '' ? path : `${group.prefix}.${path}`;
  const values = group.demos.map((d) => readPath(d, path));
  const demo = values.find(filled) ?? values.find((v) => v !== undefined) ?? own(schema, 'default');
  const kind = guessKind({ name, schema, demo, inList: group.list !== null, siblings, near });
  const key = group.list === null ? name : path;
  const optional = optionalIn(group, path.split('.').at(-1) ?? path, schema, kind);
  return { name, key, list: group.list, schema, kind, optional, demo, countOf: null, copy: false };
}

/** The Demo values of an object's members that have no fixture of their own: the schema's defaults. */
const defaultsOf = (schema: Schema) =>
  Object.fromEntries(propsOf(schema).flatMap(([k, s]) => (own(s, 'default') === undefined ? [] : [[k, s['default']]])));

const withDefaults = (schema: Schema, demo: unknown) => ({
  ...defaultsOf(schema),
  ...(isRecord(demo) ? demo : {}),
});

function rowsOf(list: ContentField, fixture: unknown, out: ContentField[]): void {
  const items = own(list.schema, 'items');
  if (list.list !== null || !isRecord(items)) return;
  const rows = readPath(fixture, list.name) ?? own(list.schema, 'default');
  const demos = Array.isArray(rows) ? (rows as unknown[]) : [];
  walk({ schema: items, prefix: list.name, list: list.name, demos }, fixture, out);
}

/** A list in a row keeps its Demo rows: the page repeats only the outer list. */
function walk(group: Group, fixture: unknown, out: ContentField[], depth = 0): void {
  const props = propsOf(group.schema);
  const around: Around = { siblings: props.map(([k]) => k), near: textsOf(group.demos) };
  for (const [key, schema] of props) {
    if (out.length >= MOST || depth > 8) return;
    if (typeOf(schema) === 'object') {
      const demos = group.demos.map((d) => withDefaults(schema, own(d, key)));
      const inner = { ...group, schema, demos };
      walkInside(inner, key, fixture, out, depth);
      continue;
    }
    const field = fieldOf(group, key, schema, around);
    out.push(field);
    if (field.kind === 'list') rowsOf(field, fixture, out);
  }
}

/** A nested object: its fields keep their path from the row, or from the whole content. */
function walkInside(group: Group, key: string, fixture: unknown, out: ContentField[], depth: number): void {
  const found: ContentField[] = [];
  const prefix = group.prefix === '' ? key : `${group.prefix}.${key}`;
  walk({ ...group, prefix }, fixture, found, depth + 1);
  const rename = (f: ContentField) =>
    group.list === null || f.list !== group.list ? f : { ...f, key: f.name.slice(group.list.length + 1) };
  out.push(...found.slice(0, MOST - out.length).map(rename));
}

const COUNTING = new Set(['count', 'total', 'number', 'num', 'of']);

const nouns = (path: string) =>
  wordsOf(path.split('.').at(-1) ?? '')
    .filter((w) => !COUNTING.has(w) && !/^\d+$/.test(w))
    .map(singular);

const parentOf = (name: string) => name.split('.').slice(0, -1).join('.');

/** What a count's words say it counts: "3 open comments" is of comments. */
function counted(demo: unknown): string[] {
  const word = /\d[\d,.]*\s+(?:(?:open|new|unread)\s+)?(\p{L}+)/u.exec(String(demo))?.[1];
  return word ? [singular(word.toLowerCase())] : [];
}

/** The only list beside a field in its object. */
function onlyBeside(field: ContentField, lists: readonly ContentField[]): string | null {
  const parent = parentOf(field.name);
  const beside = lists.filter((l) => parentOf(l.name) === parent);
  return parent !== '' && beside.length === 1 ? (beside[0]?.name ?? null) : null;
}

/** The list a count is of: "member-count" and "3 members" are of `members`; `inbox.count` is of the
    only list beside it in `inbox`. */
function listOf(field: ContentField, lists: readonly ContentField[]): string | null {
  if (field.kind !== 'count' || field.list !== null) return null;
  const named = nouns(field.name);
  const said = [...named, ...counted(field.demo)];
  const match = lists.find((l) => said.includes(nouns(l.name).at(-1) ?? ''));
  if (match) return match.name;
  return named.length === 0 ? onlyBeside(field, lists) : null;
}

/** A label outside a list is the interface's own word, unless it names a thing ("workspace.name")
    or is the title of something a list also shows. */
function isCopy(field: ContentField, rows: ReadonlySet<unknown>): boolean {
  if (field.kind !== 'label' || field.list !== null || isThingName(field.name)) return false;
  return !(/(^|[.-])(title|subject)$/i.test(field.name) && rows.has(field.demo));
}

/** Every text the Demo rows of the lists hold. */
function rowTexts(lists: readonly ContentField[], fixture: unknown): Set<unknown> {
  const rows = lists.flatMap((l) => [readPath(fixture, l.name) ?? own(l.schema, 'default')].flat());
  return new Set(rows.flatMap((row) => (isRecord(row) ? Object.values(row) : [])));
}

/** Its result is read, never changed: the viewer keeps it for the same two objects. */
export function contentFields(schema: unknown, fixture: unknown): ContentField[] {
  const out: ContentField[] = [];
  const root = isRecord(schema) ? schema : {};
  walk({ schema: root, prefix: '', list: null, demos: [withDefaults(root, fixture)] }, fixture, out);
  const lists = out.filter((f) => f.kind === 'list' && f.list === null);
  const rows = rowTexts(lists, fixture);
  return out.map((f) => ({ ...f, countOf: listOf(f, lists), copy: isCopy(f, rows) }));
}
