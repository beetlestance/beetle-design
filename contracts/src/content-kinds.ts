/* The kinds a content field can be. `x-kind` in content.schema.json names one; a name that is none
   of them is refused when the design is saved. */
import { isRecord, own } from './content-schema.js';

export const contentKinds = [
  'person-name',
  'email',
  'link',
  'file-name',
  'id',
  'job-title',
  'label',
  'message',
  'count',
  'money',
  'percentage',
  'date',
  'status',
  'list',
] as const;

export type ContentKind = (typeof contentKinds)[number];

export const isContentKind = (v: unknown): v is ContentKind => (contentKinds as readonly unknown[]).includes(v);

/** Keywords under which a schema holds more schemas: by name, or in a list, or itself. */
const NAMED = ['properties', 'patternProperties', '$defs', 'definitions'];
const NESTED = ['items', 'additionalProperties', 'prefixItems', 'allOf', 'anyOf', 'oneOf'];

function childrenOf(schema: Record<string, unknown>): [string, unknown][] {
  const named = NAMED.flatMap((key) => {
    const group = own(schema, key);
    return isRecord(group)
      ? Object.entries(group).map(([name, child]): [string, unknown] => [`${key}/${name}`, child])
      : [];
  });
  const nested = NESTED.flatMap((key): [string, unknown][] => {
    const child = own(schema, key);
    return Array.isArray(child) ? child.map((c: unknown, i) => [`${key}/${i}`, c]) : [[key, child]];
  });
  return [...named, ...nested];
}

/** One line per `x-kind` that names no kind, with where it is in the schema. */
export function kindProblems(schema: unknown, at = '', depth = 0): string[] {
  if (!isRecord(schema) || depth > 32) return [];
  const kind = own(schema, 'x-kind');
  const here =
    kind === undefined || isContentKind(kind)
      ? []
      : [
          `${at || '/'}: x-kind ${JSON.stringify(kind).slice(0, 60)} is not a kind; use one of ${contentKinds.join(', ')}`,
        ];
  return [...here, ...childrenOf(schema).flatMap(([key, child]) => kindProblems(child, `${at}/${key}`, depth + 1))];
}
