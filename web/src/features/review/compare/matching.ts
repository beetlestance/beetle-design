/* The comparison index as the screens use it, built once per pair from the installation's answer
   (docs/system/comparison.md). Unchanged entries are left out of that answer: an After capture
   with no entry is unchanged, and its Before has the same bytes. */
import type { ComparisonResponse } from '@beetle-design/contracts';
import { blobUrl, cssSize, type Picture, type Shot } from '../model.js';

export type ChangeEntry = ComparisonResponse['entries'][number];
export type ChangeKind = ChangeEntry['kind'];
export type Capture = NonNullable<ChangeEntry['after']>;
export type RevisionRef = ComparisonResponse['before'];
export type ChangeCounts = ComparisonResponse['counts'];

/** The kinds that are a change, in the order counts are shown. */
export const CHANGES = ['changed', 'added', 'removed', 'ambiguous'] as const;

export const KIND_WORD: Record<ChangeKind, string> = {
  changed: 'Changed',
  added: 'Added',
  removed: 'Removed',
  ambiguous: 'Ambiguous',
  unchanged: 'Unchanged',
};

export interface CompareIndex {
  before: RevisionRef;
  after: RevisionRef;
  counts: ChangeCounts;
  /** Changed, added, removed and ambiguous together. */
  changes: number;
  /** The entry of an After shot; undefined means unchanged. */
  ofShot: (shotId: string) => ChangeEntry | undefined;
  /** The ambiguous entries of an entry's slot: the captures the reviewer picks between. */
  candidates: (entry: ChangeEntry) => ChangeEntry[];
  /** Captures only Before has, in the answer's order. */
  removed: ChangeEntry[];
  removedByShot: (shotId: string) => ChangeEntry | undefined;
  /** How many changes of each kind a case has; undefined when it has none. */
  kindsOf: (caseId: string) => Partial<Record<ChangeKind, number>> | undefined;
  /** Cases with a changed, added or ambiguous capture in After. */
  changedCases: ReadonlySet<string>;
}

const slotOf = (e: Pick<ChangeEntry, 'case' | 'variant' | 'skin' | 'viewport'>) =>
  JSON.stringify([e.case, e.variant, e.skin, e.viewport]);

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

function caseKinds(entries: ChangeEntry[]) {
  const kinds = new Map<string, Partial<Record<ChangeKind, number>>>();
  for (const e of entries) {
    if (e.kind === 'unchanged') continue;
    const own = kinds.get(e.case) ?? {};
    own[e.kind] = (own[e.kind] ?? 0) + 1;
    kinds.set(e.case, own);
  }
  return kinds;
}

/** One pass over the entries: lookups by After shot, by removed shot, by slot and by case. */
export function buildIndex(response: ComparisonResponse): CompareIndex {
  const byShot = new Map<string, ChangeEntry>();
  const removedByShot = new Map<string, ChangeEntry>();
  const slots = new Map<string, ChangeEntry[]>();
  const removed: ChangeEntry[] = [];
  const changedCases = new Set<string>();
  for (const e of response.entries) {
    if (e.after) byShot.set(e.after.shot, e);
    if (e.kind === 'ambiguous') push(slots, slotOf(e), e);
    if (e.after && e.kind !== 'unchanged') changedCases.add(e.case);
    if (e.kind !== 'removed' || !e.before) continue;
    removed.push(e);
    removedByShot.set(e.before.shot, e);
  }
  const kinds = caseKinds(response.entries);
  const { counts } = response;
  return {
    before: response.before,
    after: response.after,
    counts,
    changes: counts.changed + counts.added + counts.removed + counts.ambiguous,
    ofShot: (id) => byShot.get(id),
    candidates: (entry) => slots.get(slotOf(entry)) ?? [],
    removed,
    removedByShot: (id) => removedByShot.get(id),
    kindsOf: (id) => kinds.get(id),
    changedCases,
  };
}

/** A capture on screen while comparing: what changed, the After shot and its Before. */
export interface Pair {
  kind: ChangeKind;
  after: Shot;
  /** The Before capture: the paired one, the same bytes when unchanged, a chosen candidate when
      ambiguous, none when added. */
  before: Capture | undefined;
  /** Ambiguous only: the slot's After shot ids and Before captures to pick from. */
  afters: string[];
  befores: Capture[];
}

/** The pair for an After shot; `pick` chooses among an ambiguous slot's Before captures. */
export function pairOf(index: CompareIndex, shot: Shot, pick = 0): Pair {
  const entry = index.ofShot(shot.id);
  if (!entry) {
    const same = { shot: shot.id, sha256: shot.sha256, width: shot.width, height: shot.height };
    return { kind: 'unchanged', after: shot, before: same, afters: [], befores: [] };
  }
  if (entry.kind !== 'ambiguous')
    return { kind: entry.kind, after: shot, before: entry.before ?? undefined, afters: [], befores: [] };
  const slot = index.candidates(entry);
  const afters = slot.flatMap((e) => (e.after ? [e.after.shot] : []));
  const befores = slot.flatMap((e) => (e.before ? [e.before] : []));
  return { kind: 'ambiguous', after: shot, before: befores[Math.min(pick, befores.length - 1)], afters, befores };
}

/** A capture of either revision as a picture: its image by hash. Its thumbnail is known only
    from its own revision. */
export const capturePicture = (capture: Capture, density: number, thumbnail?: string): Picture => ({
  src: blobUrl(capture.sha256),
  width: capture.width,
  height: capture.height,
  density,
  file: capture.shot,
  thumbnail,
});

/** "1440 × 900". */
export function dims(p: { width: number; height: number }, density = 1): string {
  const { width, height } = cssSize({ ...p, density });
  return `${width} × ${height}${density > 1 ? ` at ${density}×` : ''}`;
}
