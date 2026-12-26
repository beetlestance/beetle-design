/* Where components and Stylesheet pages stand, as the review answers it, and the states that changed
   only by them. A sheet of components is several parts that stand as one. Pure. */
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

/** How many states would keep their approval once these parts are approved. */
export function settledByApproving(review: DesignReviewResponse | undefined, parts: readonly DesignPartRef[]): number {
  const asked = new Set(parts.map(partKey));
  return (review?.partChanges ?? []).filter(
    ({ needs }) => needs.length > 0 && needs.every((ref) => asked.has(partKey(ref))),
  ).length;
}

const listed = (words: string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** "changed by Button and Colours" for a state whose approval holds although they changed it. */
export function changedBy(review: DesignReviewResponse | undefined, screen: string, state: string): string | undefined {
  const found = review?.partChanges.find((c) => c.screen === screen && c.state === state);
  if (!found || found.needs.length > 0) return undefined;
  return `changed by ${listed(found.by.map((ref) => titleOf(ref.name)))}`;
}

/** The one part that alone changed a state: such a state is looked at on the part, not on its
    screen. None for a part approved by itself, which leaves each of its states to be approved. */
function onlyPart(review: DesignReviewResponse, { by }: DesignReviewResponse['partChanges'][number]) {
  const [only] = standsOf(review, by.length === 1 ? by : []);
  return only && !only.approval?.alone ? partKey(only) : undefined;
}

/** How many states each part alone changed and are still to be looked at there, by `partKey`: one
    that keeps its approval through the part's is not. */
export function statesUnder(review: DesignReviewResponse | undefined): Map<string, number> {
  const counts = new Map<string, number>();
  for (const change of review?.partChanges ?? []) {
    const key = review && change.needs.length > 0 ? onlyPart(review, change) : undefined;
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** A state's row where parts changed it: one looked at on its part is not listed under Changed; any
    other says which parts did. `fault` is what is wrong with it, which is said either way. */
export function byParts(
  row: TreeState,
  review: DesignReviewResponse | undefined,
  { screen, fault }: { screen: string; fault: string | undefined },
): TreeState {
  const change = review?.partChanges.find((c) => c.screen === screen && c.state === row.key);
  if (!review || !change) return row;
  if (onlyPart(review, change))
    return { ...row, unread: false, facts: row.facts?.filter((fact) => fact !== 'changed') };
  if (!(row.facts?.includes('changed') || row.unread)) return row;
  const said = `changed by ${listed(change.by.map((ref) => titleOf(ref.name)))}`;
  return { ...row, note: fault ?? said, hint: said };
}
