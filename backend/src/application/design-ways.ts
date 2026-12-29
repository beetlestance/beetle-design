/* A version's ways, worked out once: a version never changes. */
import { boundedCache, entryBytes, megabytes } from './bounded-cache.js';
import { waySteps, type Ways } from '../domain/design-ways.js';
import { inTurns } from './in-turns.js';

const known = boundedCache<string, Ways>(
  megabytes(4),
  (ways, key) => entryBytes(key) + JSON.stringify(ways).length * 2,
);

export async function waysOf(version: string, files: ReadonlyMap<string, string>): Promise<Ways> {
  const found = known.get(version);
  if (found) return found;
  const ways = await inTurns(waySteps(files));
  known.set(version, ways);
  return ways;
}
