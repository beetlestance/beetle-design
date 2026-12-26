/* What differs between two versions, computed once for a pair and kept: a version's files never
   change. Other requests are answered between one screen and the next, and two requests for the
   same pair share one computation. */
import { createHash } from 'node:crypto';
import { setImmediate } from 'node:timers/promises';
import type { DesignDiffersResponse } from '@beetle-design/contracts';
import type { Files } from '../domain/handoff-parts.js';
import { comparing } from '../domain/screen-pair.js';
import type { Outcome } from '../domain/upload.js';
import { boundedCache } from './bounded-cache.js';

export interface Comparison {
  /** The screens added, removed or made of something else, by name. */
  listed: string[];
  /** Those of the later version that may look different, with what each is made of in both. */
  screens: DesignDiffersResponse['screens'];
}

export const hashOfLooks = (looks: string) => createHash('sha256').update(looks).digest('hex').slice(0, 32);

const kept = boundedCache<string, Comparison>(100_000, (c) => c.listed.length + c.screens.length + 1);
const underWay = new Map<string, Promise<Outcome<Comparison>>>();

async function compare(start: Files, latest: Files): Promise<Comparison> {
  const { screens, judge } = comparing(start, latest);
  const out: Comparison = { listed: [], screens: [] };
  for (const name of screens) {
    await setImmediate();
    const { screen, listed, looks } = judge(name);
    if (listed) out.listed.push(screen);
    if (looks)
      out.screens.push({
        screen,
        before: looks.before === null ? null : hashOfLooks(looks.before),
        after: hashOfLooks(looks.after),
      });
  }
  out.listed.sort();
  return out;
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
    kept.set(key, value);
    return { ok: true, value };
  };
  const known = underWay.get(key) ?? make().finally(() => underWay.delete(key));
  underWay.set(key, known);
  return known;
}
