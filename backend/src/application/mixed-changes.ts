/* The states whose approval does not hold and that components or pages did not change alone: which of
   those the screen draws, and what else changed (docs/system/designs.md#approving-components-and-pages).
   Someone approving such a part is offered these states with it. Nothing is stored. */
import { isContentFor } from '@beetle-design/contracts/folders';
import type { DesignReviewResponse } from '@beetle-design/contracts';
import { stateKey, type StateDecision } from '../domain/design-review.js';
import { partKey } from '../domain/design-units.js';
import { placedBy, stateEntry, type Version } from '../domain/screen-differs.js';
import { entryBytes, megabytes, sharedCache } from './bounded-cache.js';
import { reader, type CarryDeps } from './carried-approvals.js';
import { coversAt, differs, reachingOf, seenOf, type Covers, type PartChange, type Read } from './part-approvals.js';

export type MixedChange = DesignReviewResponse['mixedChanges'][number];
type Found = Pick<MixedChange, 'by' | 'beside'>;
type Beside = MixedChange['beside'][number];

/* A version's files never change, so neither does what differs between two. */
const kept = sharedCache<Found>(megabytes(2), ({ by }, key) => entryBytes(key) + 200 + 60 * by.length);

/** The files that differ between the two and that `on` picks. */
const changedFiles = ({ files: before }: Version, { files: after }: Version, on: (path: string) => boolean) =>
  [...new Set([...before.keys(), ...after.keys()])].filter((path) => on(path) && before.get(path) !== after.get(path));

/** What the parts the version still has cover, by file. */
const coveredBy = (sides: Covers[], by: Found['by']) =>
  new Set(sides.flatMap((side) => by.flatMap((ref) => [...(side.get(partKey(ref))?.cover.keys() ?? [])])));

async function foundOn(
  read: Read,
  project: string,
  pair: { from: string; to: string },
  screen: string,
): Promise<Found> {
  return kept(`${project}|${pair.from}|${pair.to}|${screen}`, async () => {
    const [before, after] = [await seenOf(read, pair.from), await seenOf(read, pair.to)];
    const [then, now] = [await coversAt(read, project, pair.from), await coversAt(read, project, pair.to)];
    const changed = [...new Map([...then, ...now])].filter(([key]) => differs(then, now, key).length > 0);
    const reaching = reachingOf(
      [before, after],
      screen,
      changed.map(([, { ref }]) => ref),
    );
    const by = reaching.filter((ref) => now.has(partKey(ref)));
    const drawn = new Set([before, after].flatMap((v) => [...placedBy(v, screen).components]));
    const covered = coveredBy([then, now], by);
    const loose = changedFiles(before, after, (path) => drawn.has(path) && !covered.has(path));
    const entry = (v: Version) => JSON.stringify(stateEntry(v, screen));
    const any = (on: (path: string) => boolean) => changedFiles(before, after, on).length > 0;
    const facts: [Beside, boolean][] = [
      ['styles', any((path) => path.startsWith('styles/'))],
      ['markup', any((path) => path === `screens/${screen}.html`)],
      ['pieces', loose.some((path) => after.files.has(path))],
      ['removed', loose.some((path) => !after.files.has(path))],
      [
        'content',
        any((path) => (path.startsWith('fixtures/') && isContentFor(path, screen)) || path === 'content.schema.json'),
      ],
      ['design', any((path) => path === 'design.json')],
      ['states', entry(before) !== entry(after)],
    ];
    return { by, beside: facts.flatMap(([name, holds]) => (holds ? [name] : [])) };
  });
}

/** `lapsed` by screen, without those that only parts the version has changed. */
export async function mixedChanges(
  deps: CarryDeps,
  project: string,
  shown: string,
  stands: {
    decisions: readonly StateDecision[];
    lapsedStates: Record<string, string[]>;
    partChanges: readonly PartChange[];
  },
): Promise<MixedChange[]> {
  const read = reader(deps, project);
  const decided = new Map(stands.decisions.map((d) => [stateKey(d.screen, d.state), d]));
  const now = Object.keys(stands.lapsedStates).length > 0 ? await coversAt(read, project, shown) : undefined;
  // One that is gone can never be approved, so its states are offered with the others.
  const onParts = new Set(
    stands.partChanges
      .filter(({ needs }) => needs.every((ref) => now?.has(partKey(ref))))
      .map((c) => stateKey(c.screen, c.state)),
  );
  const out: MixedChange[] = [];
  for (const [screen, states] of Object.entries(stands.lapsedStates)) {
    const byVersion = new Map<string, string[]>();
    for (const state of states) {
      const key = stateKey(screen, state);
      const decision = decided.get(key);
      if (decision?.decision !== 'approved' || onParts.has(key)) continue;
      byVersion.set(decision.version, [...(byVersion.get(decision.version) ?? []), state]);
    }
    for (const [from, waiting] of byVersion) {
      const found = await foundOn(read, project, { from, to: shown }, screen);
      if (found.by.length > 0) out.push({ screen, states: waiting, ...found });
    }
  }
  return out;
}
