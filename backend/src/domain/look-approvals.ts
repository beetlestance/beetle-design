/* Whether a screenshot case's approval still holds at a later revision: while nothing in it looks
   different from what was approved (docs/system/review.md#approvals-and-newer-screenshots). Pure:
   the caller reads the manifests and says what each comparison found. */
import { compareManifests, type ComparableManifest, type ComparisonEntry } from './comparison.js';
import type { ReviewCase } from './review.js';
import { reviewStatus } from './review-status.js';

/** Two images by SHA-256: the one approved and the one in the revision asked about. */
export interface Pair {
  before: string;
  after: string;
}

/** What comparing a pair found. `unreadable`: it cannot be compared. */
export type Verdict = 'same' | 'differs' | 'unreadable';

export const pairKey = ({ before, after }: Pair): string => `${before}:${after}`;

/** Why an approval does not hold, and the shots that say so. */
export interface CaseLapse {
  reason: 'changed' | 'approve-again' | 'comparing';
  shots: string[];
}

/** A case between two revisions: the shots added or removed, and those whose bytes differ. */
export interface CaseChange {
  ended: string[];
  pairs: (Pair & { shot: string })[];
}

/** True for an approval a look can end: it holds by what was said, and recorded its screenshots. */
export const judgedByLook = (entry: ReviewCase): boolean =>
  reviewStatus(entry, entry.comments) === 'approved' && Object.keys(entry.decidedOn?.shots ?? {}).length > 0;

function add(change: CaseChange, { kind, before, after }: ComparisonEntry) {
  if (kind === 'changed' && before && after)
    change.pairs.push({ shot: after.shot, before: before.sha256, after: after.sha256 });
  else change.ended.push((after ?? before)?.shot ?? '');
}

/** Each case that differs at all between the two manifests; captures match as Compare matches them. */
export function changesByCase(before: ComparableManifest, after: ComparableManifest): Map<string, CaseChange> {
  const cases = new Map<string, CaseChange>();
  for (const entry of compareManifests(before, after).entries) {
    if (entry.kind === 'unchanged') continue;
    const change = cases.get(entry.case) ?? { ended: [], pairs: [] };
    cases.set(entry.case, change);
    add(change, entry);
  }
  return cases;
}

/** The pairs still worth comparing: none once an added or removed shot has ended the approval. */
export const pairsToCompare = (change: CaseChange): Pair[] => (change.ended.length > 0 ? [] : change.pairs);

/** Why the approval does not hold; undefined when it does. A known difference decides at once;
    else it waits for every comparison before saying anything, so it is said once. */
export function lapseOf(change: CaseChange, found: (pair: Pair) => Verdict | undefined): CaseLapse | undefined {
  const verdicts = change.pairs.map((pair) => ({ shot: pair.shot, verdict: found(pair) }));
  const shots = (wanted: Verdict | undefined) => verdicts.filter((v) => v.verdict === wanted).map((v) => v.shot);
  const differs = [...change.ended, ...shots('differs')];
  if (differs.length > 0) return { reason: 'changed', shots: differs };
  if (shots(undefined).length > 0) return { reason: 'comparing', shots: shots(undefined) };
  const unreadable = shots('unreadable');
  return unreadable.length > 0 ? { reason: 'approve-again', shots: unreadable } : undefined;
}
