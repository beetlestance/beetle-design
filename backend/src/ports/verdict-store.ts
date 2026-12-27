import type { Pair, Verdict } from '../domain/look-approvals.js';

/** What comparing two images found, kept by their hashes, which never change: true for every
    project that holds them. */
export interface VerdictStore {
  /** The kept answers, by `pairKey`; a pair never compared is absent. */
  find(pairs: readonly Pair[]): Promise<Map<string, Verdict>>;
  keep(pair: Pair, verdict: Verdict, at: string): Promise<void>;
}
