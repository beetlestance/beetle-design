/* What a field is given: fixed lists by its type and limits, so a run repeats exactly. Text and rows
   have a size, which can be cut down to the smallest that breaks the page. */
import { own, type Field, type Schema } from './fields.js';

export type Fixture = Record<string, unknown>;

export interface Value {
  /** Names it in the link. */
  id: string;
  label: string;
  /** For a value with a size: from the smallest worth trying to the most the field allows. */
  size?: { min: number; max: number; unit: 'character' | 'row' };
  /** How long a text without a size to cut down is. */
  length?: number;
  /** The field's new value, from its old one. */
  make: (size: number, was: unknown) => unknown;
}

/** Without a limit in the schema. */
const LONG = 200;
const MANY = 100;
/** The page draws no more rows than this; longer text says nothing new. */
const MOST = { characters: 2000, rows: 500 };

const WORDS = 'Repot the ferns before the frost and water every tray in the shed until the roots are wet through ';
const WORD = 'Kleingartenvereinsvorsitzendenversammlungsprotokoll';
const SCRIPTS = [
  ['accented', 'accented letters', 'Žluťoučký kůň úpěl'],
  ['rtl', 'right-to-left text', 'ري النباتات قبل المساء'],
  ['chinese', 'Chinese', '在霜冻之前给蕨类植物换盆'],
  ['emoji', 'emoji', '🌿🪴🌧️🧑‍🌾🍂'],
] as const;

const cut = (text: string, n: number) => [...text.repeat(Math.ceil(n / text.length) + 1)].slice(0, n).join('');
const words = (n: number) => cut(WORDS, n).replace(/ $/, 's');
const number = (schema: Schema, key: string) => {
  const v = own(schema, key);
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
};

const fixed = (id: string, label: string, value: unknown): Value => ({ id, label, make: () => value });

const limitKey = (schema: Schema): 'maxLength' | 'maxItems' => (typeOf(schema) === 'array' ? 'maxItems' : 'maxLength');

/** The schema's own limit of a field's size, and its name there. */
export const limitOf = ({ schema }: Field) => ({ name: limitKey(schema), value: number(schema, limitKey(schema)) });

/** The first type that is not null. */
function typeOf(schema: Schema): unknown {
  const type = own(schema, 'type');
  return Array.isArray(type) ? type.find((t) => t !== 'null') : type;
}

function emails(min: number, max: number, unlimited: boolean): Value[] {
  const make = (n: number) => `${cut(WORD.toLowerCase(), Math.max(1, n - 13))}@mail.example`;
  const longest = unlimited ? 100 : max;
  return [
    ...(min <= 6 ? [fixed('short', 'the shortest address', 'a@b.co')] : []),
    ...(longest > Math.max(14, min)
      ? [
          {
            id: 'long',
            label: 'a long address',
            size: { min: Math.max(14, min), max: longest, unit: 'character' as const },
            make,
          },
        ]
      : []),
  ];
}

function texts(schema: Schema): Value[] {
  const limit = number(schema, 'maxLength');
  const max = Math.min(limit ?? LONG, MOST.characters);
  const min = Math.max(0, number(schema, 'minLength') ?? 0);
  const format = own(schema, 'format');
  if (format === 'email') return emails(min, max, limit === undefined);
  if (format === 'date') return [fixed('date', 'the last day of a year', '2026-12-31')];
  const size = { min: Math.max(1, min), max, unit: 'character' as const };
  return [
    ...(min === 0 ? [fixed('empty', 'empty', '')] : []),
    ...(min <= 1 && max >= 1 ? [fixed('one', 'one letter', 'I')] : []),
    ...(max > size.min
      ? [
          { id: 'words', label: 'long text', size, make: words },
          { id: 'word', label: 'one long word', size, make: (n: number) => cut(WORD, n) },
        ]
      : []),
    ...SCRIPTS.map(([id, label, text]) => {
      const length = Math.min(max, Math.max(min, [...text].length));
      return { ...fixed(id, label, cut(text, length)), length };
    }),
  ];
}

function numbers(schema: Schema): Value[] {
  const least = number(schema, 'minimum') ?? -Infinity;
  const most = number(schema, 'maximum') ?? Infinity;
  const whole = typeOf(schema) === 'integer';
  const list = [0, -1, least, most, 1234567890, 0.123456789].filter(
    (n) => Number.isFinite(n) && n >= least && n <= most && (!whole || Number.isInteger(n)),
  );
  return [...new Set(list)].map((n) => fixed(String(n), String(n), n));
}

function lists(schema: Schema): Value[] {
  const max = Math.min(number(schema, 'maxItems') ?? MANY, MOST.rows);
  const min = number(schema, 'minItems') ?? 0;
  const rows = (n: number, was: unknown) =>
    Array.isArray(was) ? Array.from({ length: n }, (_, i): unknown => was[i % was.length]) : [];
  return [
    ...(min === 0 ? [{ id: 'none', label: 'no rows', make: () => [] }] : []),
    ...(min <= 1 && max >= 1 ? [{ id: 'one', label: 'one row', make: (_: number, was: unknown) => rows(1, was) }] : []),
    ...(max > 1
      ? [{ id: 'rows', label: 'many rows', size: { min: Math.max(1, min), max, unit: 'row' as const }, make: rows }]
      : []),
  ];
}

export function valuesOf({ schema }: Field): Value[] {
  const choices = own(schema, 'enum');
  if (Array.isArray(choices))
    return choices
      .filter((v) => v !== null)
      .slice(0, 50)
      .map((v: unknown, i) => fixed(`choice-${i}`, `“${String(v)}”`, v));
  const type = typeOf(schema);
  if (type === 'boolean') return [{ id: 'other', label: 'the other value', make: (_, was) => !was }];
  if (type === 'array') return lists(schema);
  if (type === 'number' || type === 'integer') return numbers(schema);
  return type === 'string' ? texts(schema) : [];
}

const KNOWN = new Set(
  '$schema $id $comment title description default examples type enum properties required items additionalProperties minLength maxLength minimum maximum minItems maxItems x-kind'.split(
    ' ',
  ),
);

/** Limits this does not know, which a value it tries may break: "pattern". */
export const unknownIn = ({ schema }: Field): string[] =>
  Object.entries(schema).flatMap(([key, v]) =>
    KNOWN.has(key) || (key === 'format' && (v === 'email' || v === 'date'))
      ? []
      : [key === 'format' ? `format ${String(v)}` : key],
  );

const defaultOf = (schema: Schema, key: string): unknown =>
  own(
    key.split('.').reduce<unknown>((at, part) => own(own(at, 'properties'), part), schema),
    'default',
  );

const read = (o: unknown, key: string) => key.split('.').reduce<unknown>((at, part) => own(at, part), o);

/** A copy with one value set, making the objects on the way that are not there. */
function write(o: Fixture, key: string, value: unknown): Fixture {
  const [part = '', ...rest] = key.split('.');
  if (rest.length === 0) return { ...o, [part]: value };
  const inner = own(o, part);
  const next = typeof inner === 'object' && inner !== null && !Array.isArray(inner) ? (inner as Fixture) : {};
  return { ...o, [part]: write(next, rest.join('.'), value) };
}

/** A list made of the rows it has. */
const repeats = ({ schema }: Field, value: Value) => typeOf(schema) === 'array' && value.id !== 'none';

const isRow = (v: unknown): v is Fixture => typeof v === 'object' && v !== null && !Array.isArray(v);

function withRow(fixture: Fixture, list: string, rows: unknown, change: (row: Fixture) => Fixture) {
  const [first, ...others] = Array.isArray(rows) ? (rows as unknown[]) : [];
  return isRow(first) ? write(fixture, list, [change(first), ...others]) : undefined;
}

/** The content with one field's value changed; a list's field changes in its first row. Undefined
    when the list has no row to change or to repeat. */
export function withValue(schema: Schema, fixture: Fixture, field: Field, value: Value, size = 0): Fixture | undefined {
  const { list, key } = field;
  const path = list ?? key;
  const was = read(fixture, path) ?? defaultOf(schema, path);
  if (list !== null) return withRow(fixture, list, was, (row) => write(row, key, value.make(size, read(row, key))));
  if (repeats(field, value) && !(Array.isArray(was) && was.length > 0)) return undefined;
  return write(fixture, key, value.make(size, was));
}

/** The changed value as text: what a reader finds on the page. */
export function textOf({ list, key }: Field, fixture: Fixture): string {
  const rows = list === null ? undefined : read(fixture, list);
  const value = read(Array.isArray(rows) ? rows[0] : fixture, key);
  return Array.isArray(value) ? `${value.length} rows` : value === '' ? 'nothing' : `“${String(value)}”`;
}
