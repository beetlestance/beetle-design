/* The design's comments counted by state, for Review while it compares with the design: its right
   panel, its top bar and its side panel count both sides then. Outside Compare each side counts only
   its own. */
import { onAScreen, type DesignReviewResponse } from '@beetle-design/contracts';
import { useMemo } from 'react';
import { statesShowing } from '../../design/commentsHere.js';
import type { Design } from '../../design/model.js';
import { isUnfixed, placedIn } from '../../design/places.js';
import { useDesignReview } from '../../design/reviewData.js';
import { useSides } from '../../sides/context.js';

export interface DesignCount {
  all: number;
  /** Not resolved. */
  left: number;
  open: number;
  fixed: number;
}

export type DesignCounts = (ref: string | undefined) => DesignCount;

const NONE: DesignCount = { all: 0, left: 0, open: 0, fixed: 0 };

function countsOf(design: Design, review: DesignReviewResponse): Map<string, DesignCount> {
  const counts = new Map<string, DesignCount>();
  const states = new Map(design.screens.map((s) => [s.id, s.states.map((state) => state.id)]));
  for (const comment of review.comments) {
    if (!onAScreen(comment)) continue;
    const placed = placedIn(design, comment);
    if (placed.lacks === 'screen') continue;
    const shownOn = statesShowing(placed, states.get(placed.spot.screen) ?? []).map(
      (s) => `${placed.spot.screen}/${s}`,
    );
    // And once for the screen, however many of its states show it.
    for (const ref of shownOn.length > 0 ? [...shownOn, placed.spot.screen] : []) {
      const { all, left, open, fixed } = counts.get(ref) ?? NONE;
      counts.set(ref, {
        all: all + 1,
        left: left + Number(comment.status !== 'resolved'),
        open: open + Number(isUnfixed(comment)),
        fixed: fixed + Number(comment.status === 'fixed'),
      });
    }
  }
  return counts;
}

/** The comments on a state of the design, by its `screen/state`, or on a screen, by its id; none
    while not `comparing`. */
export function useDesignCounts(comparing: boolean): DesignCounts {
  const { project, design } = useSides();
  const review = useDesignReview(project, undefined, comparing).data;
  const counts = useMemo(
    () => (comparing && design && review ? countsOf(design, review) : undefined),
    [comparing, design, review],
  );
  return (ref) => (ref === undefined ? undefined : counts?.get(ref)) ?? NONE;
}
