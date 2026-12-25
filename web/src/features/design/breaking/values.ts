/* What a field is given: the catalog's values that its schema allows, worst first. A text and a list
   have a size, which a run can cut down to the longest that fits. The same field gives the same
   values every time. */
import { isThingName, numberIn, own, typeOf, type ContentField, type Schema } from '@beetle-design/contracts';
import { cutText, fitted, NAMED, numbersOf, samplesOf, translated, written, type Sample } from './catalog.js';
import { allowed, lengthOf } from './fit.js';

export interface Value {
  /** Unique among a field's values, and the same from run to run. */
  id: string;
  label: string;
  /** The size it is used at: characters or rows; 0 for what has none. */
  at: number;
  size?: { min: number; max: number; unit: 'character' | 'row' };
  /** A break it causes counts only on this condition, so it is Fragile at most: "if this is
      translated". */
  if?: 'translated';
  /** The field's new value, at a size, from the one it had. */
  make: (size: number, was: unknown) => unknown;
}

/** Many is this many rows, or the schema's limit if that is lower. */
export const MANY_ROWS = 1000;
/** Many rows for a look for breaks: what a screen shows says nothing new beyond it. */
const ROWS = 100;
const MOST_CHARACTERS = 2000;

const fixed = (id: string, label: string, value: unknown): Value => ({ id, label, at: 0, make: () => value });

const bound = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

function textValue(sample: Sample, min: number, max: number): Value {
  const at = bound(lengthOf(sample.text), min, max);
  return {
    id: sample.id,
    label: sample.label,
    at,
    size: { min: Math.max(1, min), max: at, unit: 'character' },
    make: (n) => cutText(sample, n),
  };
}

/** The shortest an address or an id can be and stay one. */
const LEAST: Partial<Record<string, number>> = { email: 8, link: 10, date: 8 };

/** Kinds whose longest believable value is as long as the schema lets them be. */
const GROWS = new Set(['person-name', 'label', 'message', 'job-title', 'file-name', 'email', 'link', 'status']);

/** The worst of a kind grown to the schema's own limit, when that is longer than the worst itself. */
function atLimit(first: Sample | undefined, max: number | undefined, kind: string): Sample[] {
  if (!first || max === undefined || !GROWS.has(kind)) return [];
  const length = Math.min(max, MOST_CHARACTERS);
  if (length <= lengthOf(first.text)) return [];
  return [{ ...first, id: 'limit', label: 'as long as the schema allows', text: cutText(first, length) }];
}

/** An address, a path or a name in code, which no translation changes. */
const IDENTIFIER = /^\S*[@./_:]\S*\w\S*$/;

const named = (field: ContentField) => field.kind === 'label' && isThingName(field.name);

/** A kind's values for one field. The interface's own words are only tried as a translation would
    lengthen them; a thing's name gets a long name. */
function samplesFor(field: ContentField, demo: string, max: number): Sample[] {
  if (field.copy)
    return demo === '' || IDENTIFIER.test(demo)
      ? []
      : [{ id: 'translated', label: 'a longer translation', text: translated(demo, max) }];
  const kind = field.kind ?? 'label';
  const samples = samplesOf(kind, own(field.schema, 'format'), demo);
  return named(field) ? [NAMED, ...samples.filter((v) => v.id !== NAMED.id)] : samples;
}

/** The texts the schema allows: cut to its limit, each different, matching its pattern. */
function allowedTexts(field: ContentField, demo: string, max: number): Value[] {
  const { schema } = field;
  const kind = field.kind ?? 'label';
  const limit = numberIn(schema, 'maxLength');
  const min = Math.max(0, numberIn(schema, 'minLength') ?? 0);
  if (max < Math.max(min, LEAST[kind] ?? 0)) return [];
  const samples = samplesFor(field, demo, max);
  const seen = new Set<string>();
  const grown = field.copy ? [] : atLimit(samples[0], limit, kind);
  return [...samples, ...grown].flatMap((sample) => {
    const fit = fitted(sample, kind, max);
    if (!fit) return [];
    const value = textValue(fit, Math.max(min, 1), max);
    const text = String(value.make(value.at, demo));
    if (seen.has(text) || !allowed(own(schema, 'pattern'), text)) return [];
    seen.add(text);
    return [field.copy ? { ...value, if: 'translated' as const } : value];
  });
}

function texts(field: ContentField): Value[] {
  const { schema, optional, demo } = field;
  const was = typeof demo === 'string' || typeof demo === 'number' ? String(demo) : '';
  const max = Math.min(numberIn(schema, 'maxLength') ?? MOST_CHARACTERS, MOST_CHARACTERS);
  const made = allowedTexts(field, was, max);
  return optional && !field.copy && !numberIn(schema, 'minLength') ? [...made, fixed('empty', 'nothing', '')] : made;
}

const FIXED: Partial<Record<string, [number, string][]>> = {
  date: [[0, 'the first moment of 1970']],
  id: [
    [1234567890, 'a long number'],
    [1, 'exactly one'],
  ],
  /** A percentage whose Demo value is a fraction of one. */
  fraction: [
    [1, 'all of it'],
    [1.42, 'over 100 %'],
    [0, 'none of it'],
  ],
};

const fraction = ({ kind, demo }: ContentField) =>
  kind === 'percentage' && typeof demo === 'number' && demo > 0 && demo < 1;

/** The numbers a kind is tried with, when the field is a number. */
function candidates(field: ContentField): [number, string][] {
  const kind = field.kind ?? 'count';
  const special = FIXED[fraction(field) ? 'fraction' : kind];
  if (special) return special;
  const listed = numbersOf(kind);
  if (kind !== 'count' || typeOf(field.schema) === 'integer') return listed.length > 0 ? listed : numbersOf('count');
  return [...listed, [0.1 + 0.2, 'many decimals']];
}

function numbers(field: ContentField): Value[] {
  const { schema } = field;
  const least = numberIn(schema, 'minimum') ?? -Infinity;
  const most = numberIn(schema, 'maximum') ?? Infinity;
  const whole = typeOf(schema) === 'integer';
  const limits: [number, string][] = [
    [most, 'the most allowed'],
    [least, 'the least allowed'],
  ];
  const listed = candidates(field);
  // A limit below the large numbers is the worst the field takes.
  const capped = listed.some(([n]) => n > most);
  const seen = new Set<number>();
  return (capped ? [...limits, ...listed] : [...listed, ...limits]).flatMap(([n, label]) => {
    const fits = Number.isFinite(n) && n >= least && n <= most && (!whole || Number.isInteger(n));
    if (!fits || seen.has(n)) return [];
    seen.add(n);
    return [fixed(String(n), label, n)];
  });
}

/** How many rows a list may have. */
export function rowLimits(schema: Schema): { min: number; max: number } {
  const min = Math.max(0, numberIn(schema, 'minItems') ?? 0);
  return { min, max: Math.max(min, Math.min(numberIn(schema, 'maxItems') ?? MANY_ROWS, MANY_ROWS)) };
}

const repeat = (n: number, was: unknown): unknown[] =>
  Array.isArray(was) && was.length > 0
    ? Array.from({ length: n }, (_, i): unknown => structuredClone(was[i % was.length]))
    : [];

function lists({ schema }: ContentField): Value[] {
  const { min, max } = rowLimits(schema);
  const many: Value = {
    id: 'rows',
    label: 'many rows',
    at: bound(ROWS, min, max),
    size: { min: Math.max(1, min), max, unit: 'row' },
    make: repeat,
  };
  return [
    ...(max > 1 ? [many] : []),
    ...(min <= 1 && max >= 1
      ? [{ id: 'one', label: 'one row', at: 1, make: (_: number, was: unknown) => repeat(1, was) }]
      : []),
    ...(min === 0 ? [fixed('none', 'no rows', [])] : []),
  ];
}

function choices(values: readonly unknown[]): Value[] {
  return values
    .filter((v) => v !== null)
    .slice(0, 50)
    .map((v, i) => fixed(`choice-${i}`, `“${String(v)}”`, v));
}

export function valuesOf(field: ContentField): Value[] {
  const listed = own(field.schema, 'enum');
  if (Array.isArray(listed)) return choices(listed);
  const type = typeOf(field.schema);
  if (type === 'boolean') return [{ id: 'other', label: 'the other value', at: 0, make: (_, was) => !was }];
  if (field.kind === null) return [];
  if (type === 'array') return lists(field);
  return type === 'string' ? texts(field) : numbers(field);
}

/** A count that is a list's: the number of its rows, in the field's own form. */
export function countOf(field: ContentField, n: number): unknown {
  if (typeOf(field.schema) !== 'string') return n;
  return written('count', n, String(field.demo ?? ''));
}
