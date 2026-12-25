/* "No limit in the schema": a text or a list that nothing stops from growing. It is Fragile: fine
   now, one step from breaking. It is of the content, not of a page, so no frame is asked. */
import { numberIn, own, typeOf, type ContentField } from '@beetle-design/contracts';

export interface Unlimited {
  field: string;
  /** What has no limit. */
  unit: 'character' | 'row';
}

/** Formats that bound their own length. */
const BOUNDED = new Set(['date', 'date-time', 'time', 'uuid']);

function unitOf({ schema, kind, copy }: ContentField): Unlimited['unit'] | undefined {
  // The interface's own words and what is never filled are not data.
  if (copy || kind === null) return undefined;
  if (Array.isArray(own(schema, 'enum')) || own(schema, 'const') !== undefined) return undefined;
  const type = typeOf(schema);
  if (type === 'array') return numberIn(schema, 'maxItems') === undefined ? 'row' : undefined;
  if (type !== 'string' || BOUNDED.has(String(own(schema, 'format')))) return undefined;
  return numberIn(schema, 'maxLength') === undefined ? 'character' : undefined;
}

export const unlimited = (fields: readonly ContentField[]): Unlimited[] =>
  fields.flatMap((field) => {
    const unit = unitOf(field);
    return unit ? [{ field: field.name, unit }] : [];
  });

const KNOWN = new Set(
  '$schema $id $comment title description default examples type enum properties required items additionalProperties minLength maxLength minimum maximum minItems maxItems pattern x-kind'.split(
    ' ',
  ),
);
const FORMATS = new Set(['email', 'uri', 'url', 'date', 'date-time', 'time', 'uuid']);

/** Limits this does not know, which a value it tries may break: "tasks.due: const". */
export const unknownIn = (fields: readonly ContentField[]): string[] =>
  fields.flatMap(({ name, schema }) =>
    Object.entries(schema).flatMap(([key, v]) => {
      if (KNOWN.has(key) || (key === 'format' && FORMATS.has(String(v)))) return [];
      return [`${name}: ${key === 'format' ? `format ${String(v)}` : key}`];
    }),
  );
