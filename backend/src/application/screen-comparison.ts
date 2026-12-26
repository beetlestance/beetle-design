/* What differs between two versions, computed once for a pair and kept: a version's files never
   change. Other requests are answered between one screen and the next, and two requests for the
   same pair share one computation. */
import { hashOfLooks, stateHashes } from './state-fingerprints.js';
import { setImmediate } from 'node:timers/promises';
import type { DesignDiffersResponse } from '@beetle-design/contracts';
import type { Files } from '../domain/handoff-parts.js';
import { movedSteps } from '../domain/moved-states.js';
import { looksOf, readVersion, type Memo } from '../domain/screen-differs.js';
import { comparing } from '../domain/screen-pair.js';
import type { Outcome } from '../domain/upload.js';
import { boundedCache, entryBytes, megabytes } from './bounded-cache.js';

export interface Comparison {
  /** The screens added, removed or made of something else, by name. */
  listed: string[];
  /** Those of the later version that may look different, with what each is made of in both. */
  screens: DesignDiffersResponse['screens'];
}

export { hashOfLooks };

function screenEntry(
  screen: string,
  looks: { before: string | null; after: string },
  memo: Memo,
): Comparison['screens'][number] {
  const after = hashOfLooks(looks.after);
  const prior = looks.before;
  if (prior === null) return { screen, before: null, after };
  const before = hashOfLooks(prior);
  const earlier = stateHashes(before, () => prior, memo);
  const later = stateHashes(after, () => looks.after, memo);
  const fingerprints = [...later].flatMap(([state, now]) => {
    const was = earlier.get(state);
    return was ? [{ state, before: was, after: now }] : [];
  });
  return fingerprints.length ? { screen, before, after, fingerprints } : { screen, before, after };
}

const comparisonBytes = ({ listed, screens }: Comparison, key: string) =>
  screens.reduce(
    (sum, s) =>
      (s.moved ?? []).reduce(
        (all, m) => all + 150 + 150 * m.from.length,
        sum + 250 + 384 * (s.fingerprints?.length ?? 0),
      ),
    entryBytes(key) + 60 * listed.length,
  );
const kept = boundedCache<string, Comparison>(megabytes(4), comparisonBytes);
const underWay = new Map<string, Promise<Outcome<Comparison>>>();

async function compare(start: Files, latest: Files): Promise<Comparison> {
  const { screens, judge, memo } = comparing(start, latest);
  const out: Comparison = { listed: [], screens: [] };
  for (const name of screens) {
    await setImmediate();
    const { screen, listed, looks } = judge(name);
    if (listed) out.listed.push(screen);
    if (looks) out.screens.push(screenEntry(screen, looks, memo));
  }
  out.listed.sort();
  await setImmediate();
  await addMoved(out, { start, latest, memo });
  return out;
}

/** Says of each screen which of its states may have moved there, each with what it was made of. */
async function addMoved(out: Comparison, { start, latest, memo }: { start: Files; latest: Files; memo: Memo }) {
  const steps = movedSteps(start, latest, memo);
  let step = steps.next();
  while (!step.done) {
    await setImmediate();
    step = steps.next();
  }
  const moved = step.value;
  if (moved.length === 0) return;
  const then = readVersion(start, memo);
  const hashes = new Map<string, string>();
  const hashOf = async (screen: string) => {
    let found = hashes.get(screen);
    if (found === undefined) {
      await setImmediate();
      hashes.set(screen, (found = hashOfLooks(looksOf(then, screen))));
    }
    return found;
  };
  for (const entry of out.screens) {
    const mine: NonNullable<typeof entry.moved> = [];
    for (const { screen, state, from } of moved) {
      if (screen !== entry.screen) continue;
      const places = [];
      for (const was of from) places.push({ ...was, before: await hashOf(was.screen) });
      mine.push({ state, from: places });
    }
    if (mine.length > 0) entry.moved = mine;
  }
}

/** The comparison of one pair of versions, `key` naming both; `read` is asked for their files only
    when it has not been made. */
export async function comparisonOf(
  key: string,
  read: () => Promise<Outcome<readonly [Files, Files]>>,
): Promise<Outcome<Comparison>> {
  const found = kept.get(key);
  if (found) return { ok: true, value: found };
  const make = async (): Promise<Outcome<Comparison>> => {
    const files = await read();
    if (!files.ok) return files;
    const value = await compare(...files.value);
    if (comparisonBytes(value, key) <= megabytes(4)) kept.set(key, value);
    return { ok: true, value };
  };
  const known = underWay.get(key) ?? make().finally(() => underWay.delete(key));
  underWay.set(key, known);
  return known;
}
