/* Where components and Stylesheet pages stand, as the review answers it, and the states that changed
   only by them: such a state is looked at on its parts, not on its screen. A sheet of components is
   several parts that stand as one. Pure. */
import type { DesignPartRef, DesignPartStand, DesignReviewResponse } from '@beetle-design/contracts';
import type { TreeState } from '../../components/screenRows.js';
import { titleOf } from './model.js';

export const partKey = ({ kind, name }: DesignPartRef) => `${kind}/${name}`;

/** What approving a component's page or sheet covers. */
export const partsOfPage = ({ names }: { names: readonly string[] }): DesignPartRef[] =>
  names.map((name) => ({ kind: 'component', name }));

/** The stands of these parts that the version has, in the order asked. */
export function standsOf(review: DesignReviewResponse | undefined, parts: readonly DesignPartRef[]): DesignPartStand[] {
  const byKey = new Map((review?.parts ?? []).map((stand) => [partKey(stand), stand]));
  return parts.flatMap((ref) => byKey.get(partKey(ref)) ?? []);
}

/** Approved only when every one is. */
export const allApproved = (stands: readonly DesignPartStand[]) =>
  stands.length > 0 && stands.every((s) => s.status === 'approved');

/** The stands of a sheet as one: approved only when every one is, and lapsed where any is. */
export function standTogether(
  stands: readonly DesignPartStand[],
): Pick<DesignPartStand, 'status' | 'changed'> | undefined {
  if (stands.length === 0) return undefined;
  const changed = stands.flatMap((s) => s.changed ?? []);
  const waiting = (['changes', 'fixed'] as const).find((status) => stands.some((s) => s.status === status));
  return {
    status: allApproved(stands) ? 'approved' : (waiting ?? 'undecided'),
    ...(changed.length > 0 && { changed }),
  };
}

type Change = DesignReviewResponse['partChanges'][number];

const keysOf = (parts: readonly DesignPartRef[]) => new Set(parts.map(partKey));

/** How many states would keep their approval once these parts are approved. */
export function settledByApproving(review: DesignReviewResponse | undefined, parts: readonly DesignPartRef[]): number {
  const asked = keysOf(parts);
  return (review?.partChanges ?? []).filter(
    ({ needs }) => needs.length > 0 && needs.every((ref) => asked.has(partKey(ref))),
  ).length;
}

const listed = (words: string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** Each of the parts once. */
const once = (parts: readonly DesignPartRef[]) => [...new Map(parts.map((ref) => [partKey(ref), ref])).values()];

/** One part by its name, several by how many they are: "3 components", "4 components and pages". */
export function partsSaid(parts: readonly DesignPartRef[]): string {
  const [first] = parts;
  if (first && parts.length === 1) return titleOf(first.name);
  const kinds = (['component', 'page'] as const).filter((kind) => parts.some((p) => p.kind === kind));
  return `${parts.length} ${listed(kinds.map((kind) => `${kind}s`))}`;
}

const byWhom = ({ by }: Change) => `by ${listed(by.map((ref) => titleOf(ref.name)))}`;
const changedSaidBy = (change: Change) => `changed ${byWhom(change)}`;

/** "changed by Button and Colours" for a state whose approval holds although they changed it. */
export function changedBy(review: DesignReviewResponse | undefined, screen: string, state: string): string | undefined {
  const found = review?.partChanges.find((c) => c.screen === screen && c.state === state);
  if (!found || found.needs.length > 0) return undefined;
  return changedSaidBy(found);
}

/** Whether a state that only parts changed is looked at on them. Not where one of them is approved
    by itself, which leaves each of its states to be approved, or is gone from the version. */
function onParts(review: DesignReviewResponse, { by }: Change): boolean {
  const stands = standsOf(review, by);
  return by.length > 0 && stands.length === by.length && !stands.some((s) => s.approval?.alone);
}

/** The states that wait on parts and are looked at there. */
export const waitingOnParts = (review: DesignReviewResponse | undefined): Change[] =>
  (review?.partChanges ?? []).filter((c) => review && c.needs.length > 0 && onParts(review, c));

/** The parts that changed these states, and those of them still to be approved. */
export const partsIn = (changes: readonly Change[]) => ({
  by: once(changes.flatMap((c) => c.by)),
  needs: once(changes.flatMap((c) => c.needs)),
});

/** How many states wait on any of these parts. */
export function statesUnder(review: DesignReviewResponse | undefined, parts: readonly DesignPartRef[]): number {
  const asked = keysOf(parts);
  return waitingOnParts(review).filter((c) => c.needs.some((ref) => asked.has(partKey(ref)))).length;
}

/** The states these parts changed that wait on other parts too, approved or not; undefined when
    there is none. */
export function alsoWaiting(review: DesignReviewResponse | undefined, parts: readonly DesignPartRef[]) {
  const asked = keysOf(parts);
  const others = (c: Change) => c.needs.filter((ref) => !asked.has(partKey(ref)));
  const found = waitingOnParts(review).filter(
    (c) => c.by.some((ref) => asked.has(partKey(ref))) && others(c).length > 0,
  );
  return found.length > 0 ? { count: found.length, on: partsSaid(once(found.flatMap(others))) } : undefined;
}

const saidChanged = ({ facts, unread }: TreeState) => facts?.includes('changed') === true || unread === true;

/** A state's row where parts changed it: one looked at on them is not listed under Changed; any
    other says which parts did. `fault` is what is wrong with it, which is said either way, as is `how`
    it changed where that is not plain. */
export function byParts(
  row: TreeState,
  review: DesignReviewResponse | undefined,
  { screen, fault, how }: { screen: string; fault: string | undefined; how?: string | undefined },
): TreeState {
  const change = review?.partChanges.find((c) => c.screen === screen && c.state === row.key);
  if (!review || !change || !saidChanged(row)) return row;
  const shown = fault === undefined ? { note: 'changed', by: byWhom(change) } : { note: fault };
  const named = how === undefined ? { ...row, ...shown, hint: changedSaidBy(change) } : row;
  if (!onParts(review, change)) return named;
  // Outside Changed a row of one part keeps the plain word it has.
  const kept = change.by.length === 1 ? row : named;
  return { ...kept, unread: false, facts: row.facts?.filter((fact) => fact !== 'changed') };
}
