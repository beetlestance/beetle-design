/* What held up: the fields that were tried and did not break, each with what was seen. */
import { numberIn, typeOf, type ContentField } from '@beetle-design/contracts';
import type { Finding, Held } from './findings.js';
import { nameOf } from './say.js';
import type { ScreenContent } from './screen.js';
import { valuesOf } from './values.js';

function lineOf(field: ContentField): string {
  const values = valuesOf(field);
  if (values.length === 0) return 'Left as the design has it';
  const top = values.find((v) => v.size)?.size;
  const longest = top ? `, up to ${top.max} ${top.unit}${top.max === 1 ? '' : 's'}` : '';
  const type = typeOf(field.schema);
  const name = type === 'array' ? 'maxItems' : 'maxLength';
  const limit = numberIn(field.schema, name);
  const allows = limit === undefined ? '' : ` The schema allows ${limit} (${name}).`;
  return `${values.length} ${values.length === 1 ? 'value' : 'values'} tried, nothing broke${longest}.${allows}`;
}

export function heldOf(content: ScreenContent, findings: readonly Finding[], unseen: readonly string[]): Held[] {
  const broken = new Set(findings.map((f) => f.field));
  return content.fields
    .filter((f) => f.kind !== null && !broken.has(f.name) && !unseen.includes(f.name))
    .map((f) => ({ name: nameOf(content, f.name), line: lineOf(f) }));
}
