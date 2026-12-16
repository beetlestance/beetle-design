/* Revision comparison from two manifests alone; no image is read (comparison plan, Matching and
   change counts). A capture's slot is its case, variant, skin and viewport. Within a slot, equal
   screenshot ids pair first, then equal SHA-256, then exactly one capture left on each side.
   What remains is added or removed when the other side has nothing left, else ambiguous. */

/** The parts of a manifest comparison reads; the manifest passed its schema at seal. */
export interface ComparableManifest {
  cases: readonly { id: string; section: string }[];
  shots: readonly ComparableShot[];
}

export interface ComparableShot {
  id: string;
  case: string;
  variant: string;
  skin: string;
  viewport: string;
  width: number;
  height: number;
  sha256: string;
}

export interface Capture {
  shot: string;
  sha256: string;
  width: number;
  height: number;
}

export type ChangeKind = 'changed' | 'added' | 'removed' | 'ambiguous' | 'unchanged';

export interface ComparisonEntry {
  kind: ChangeKind;
  case: string;
  variant: string;
  skin: string;
  viewport: string;
  before: Capture | null;
  after: Capture | null;
}

export interface ComparisonIndex {
  counts: Record<ChangeKind, number>;
  entries: ComparisonEntry[];
}

interface Indexed {
  shot: ComparableShot;
  /** Position in its manifest's shot list, which orders entries within a slot. */
  index: number;
}

const slotKey = (s: ComparableShot) => JSON.stringify([s.variant, s.skin, s.viewport]);
const capture = (s: ComparableShot): Capture => ({ shot: s.id, sha256: s.sha256, width: s.width, height: s.height });

/** Case ids in section order (sections as they first appear, then manifest order), then the
    cases only shots name, in shot order. The same order the viewer shows. */
export function caseOrder(manifest: ComparableManifest): string[] {
  const sections = new Map<string, string[]>();
  for (const item of manifest.cases) {
    const list = sections.get(item.section) ?? [];
    if (list.length === 0) sections.set(item.section, list);
    list.push(item.id);
  }
  const ids = new Set([...sections.values()].flat());
  for (const shot of manifest.shots) ids.add(shot.case);
  return [...ids];
}

/** Shots by case, then by slot, each list in manifest order. */
function bySlot(manifest: ComparableManifest): Map<string, Map<string, Indexed[]>> {
  const cases = new Map<string, Map<string, Indexed[]>>();
  manifest.shots.forEach((shot, index) => {
    const slots = cases.get(shot.case) ?? new Map<string, Indexed[]>();
    cases.set(shot.case, slots);
    const list = slots.get(slotKey(shot)) ?? [];
    slots.set(slotKey(shot), list);
    list.push({ shot, index });
  });
  return cases;
}

interface Pair {
  before?: Indexed;
  after?: Indexed;
  kind: ChangeKind;
}

const pairOf = (before: Indexed, after: Indexed): Pair => ({
  before,
  after,
  kind: before.shot.sha256 === after.shot.sha256 ? 'unchanged' : 'changed',
});

/** Pairs each After capture with the first Before capture that has the same key. */
function pairBy(before: Indexed[], after: Indexed[], key: (s: ComparableShot) => string, pairs: Pair[]) {
  const waiting = new Map<string, Indexed[]>();
  for (const item of before) {
    const list = waiting.get(key(item.shot)) ?? [];
    waiting.set(key(item.shot), list);
    list.push(item);
  }
  const paired = new Set<Indexed>();
  const leftAfter = after.filter((item) => {
    const match = waiting.get(key(item.shot))?.shift();
    if (!match) return true;
    paired.add(match);
    pairs.push(pairOf(match, item));
    return false;
  });
  return { before: before.filter((item) => !paired.has(item)), after: leftAfter };
}

function leftovers(before: Indexed[], after: Indexed[], pairs: Pair[]): void {
  if (before.length === 1 && after.length === 1) {
    pairs.push(pairOf(before[0] as Indexed, after[0] as Indexed));
    return;
  }
  const both = before.length > 0 && after.length > 0;
  for (const item of after) pairs.push({ after: item, kind: both ? 'ambiguous' : 'added' });
  for (const item of before) pairs.push({ before: item, kind: both ? 'ambiguous' : 'removed' });
}

/** One slot's captures matched; entries with an After capture first, in After's order. */
function matchSlot(before: Indexed[], after: Indexed[]): Pair[] {
  const pairs: Pair[] = [];
  const byId = pairBy(before, after, (s) => s.id, pairs);
  const bySha = pairBy(byId.before, byId.after, (s) => s.sha256, pairs);
  leftovers(bySha.before, bySha.after, pairs);
  const rank = (p: Pair) => (p.after ? p.after.index : 1e9 + (p.before?.index ?? 0));
  return pairs.sort((a, b) => rank(a) - rank(b));
}

function entry(caseId: string, pair: Pair): ComparisonEntry {
  const shot = (pair.after ?? pair.before)?.shot as ComparableShot;
  return {
    kind: pair.kind,
    case: caseId,
    variant: shot.variant,
    skin: shot.skin,
    viewport: shot.viewport,
    before: pair.before ? capture(pair.before.shot) : null,
    after: pair.after ? capture(pair.after.shot) : null,
  };
}

/** Every capture of both revisions matched, After's case order first, then cases only Before has. */
export function compareManifests(before: ComparableManifest, after: ComparableManifest): ComparisonIndex {
  const counts: Record<ChangeKind, number> = { changed: 0, added: 0, removed: 0, ambiguous: 0, unchanged: 0 };
  const entries: ComparisonEntry[] = [];
  const beforeCases = bySlot(before);
  const afterCases = bySlot(after);
  const order = new Set([...caseOrder(after), ...caseOrder(before)]);
  for (const caseId of order) {
    const was = beforeCases.get(caseId) ?? new Map<string, Indexed[]>();
    const now = afterCases.get(caseId) ?? new Map<string, Indexed[]>();
    for (const key of new Set([...now.keys(), ...was.keys()]))
      for (const pair of matchSlot(was.get(key) ?? [], now.get(key) ?? [])) {
        counts[pair.kind]++;
        entries.push(entry(caseId, pair));
      }
  }
  return { counts, entries };
}
