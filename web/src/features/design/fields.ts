/* The fields of a design's content, worked out once for a schema and a fixture: twenty screens ask
   the same of thousands of keys. What is answered is shared, so it is only read. */
import { contentFields, type ContentField } from '@beetle-design/contracts';

const known = new WeakMap<object, WeakMap<object, readonly ContentField[]>>();

export function fieldsOf(schema: object, fixture: object): readonly ContentField[] {
  const mine = known.get(schema) ?? new WeakMap<object, readonly ContentField[]>();
  known.set(schema, mine);
  const found = mine.get(fixture) ?? contentFields(schema, fixture);
  mine.set(fixture, found);
  return found;
}
