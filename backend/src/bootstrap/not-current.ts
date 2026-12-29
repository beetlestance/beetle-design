/* What an offline tool says of a database that is not at this release's schema. */
import { baseVersion, olderSchema } from '../adapters/sqlite/migrations.js';

/** `found` as the database records it; PostgreSQL counts its own versions from the same release. */
export function notCurrent(name: string, found: number, base = baseVersion): string {
  if (found > 0 && found < base) return olderSchema(found);
  return `The ${name} is at schema ${found}, not this release's; start this release's backend once first.`;
}
