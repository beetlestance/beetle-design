/* The interactions of the version on screen, with where each stands. */
import { useMemo } from 'react';
import { itemsOf, type Item } from './interactionItems.js';
import { useDesignReview } from './reviewData.js';
import { useDesignWays } from './ways.js';
import type { ReadyWorkspace } from './workspace.js';

const NONE: Item[] = [];

/** Empty while `on` is false, so that a view without Play reads no list. */
export function useInteractions({ project, design, direction }: ReadyWorkspace, on: boolean) {
  const ways = useDesignWays(project, design);
  const review = useDesignReview(project, direction?.id).data;
  const listed = ways.data?.interactions;
  const items = useMemo(() => (on && listed ? itemsOf(design, listed, review) : NONE), [on, design, listed, review]);
  /** What is said while there is no list. */
  const waiting = listed
    ? undefined
    : ways.isError
      ? 'The interactions could not be read.'
      : 'Reading the interactions…';
  return { items, waiting };
}
