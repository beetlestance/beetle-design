/* Where components and Stylesheet pages stand, as the review answers it, and the states that changed
   only by them. A sheet of components is several parts that stand as one. Pure. */
import type { DesignPartRef, DesignPartStand, DesignReviewResponse } from '@beetle-design/contracts';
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

export const listed = (words: string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** "changed by Button and Colours" for a state whose approval holds although they changed it. */
export function changedBy(review: DesignReviewResponse | undefined, screen: string, state: string): string | undefined {
  const found = review?.partChanges.find((c) => c.screen === screen && c.state === state);
  if (!found || found.needs.length > 0) return undefined;
  return `changed by ${listed(found.by.map((ref) => titleOf(ref.name)))}`;
}
