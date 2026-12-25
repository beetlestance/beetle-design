/* The screens of the revision and their states, as the side panel lists them and Previous and Next
   step through them: the design's where there is one, else the screen each case's id names. */
import { useMemo } from 'react';
import { useSides } from '../sides/context.js';
import { groupCases, type Group, type Unit } from '../sides/pairing.js';
import type { ReviewModel } from './model.js';

export function useScreenGroups(model: ReviewModel): Group[] {
  const { pairing } = useSides();
  const own = useMemo(() => groupCases(model.cases), [model]);
  return pairing?.groups ?? own;
}

export const unitsOf = (groups: readonly Group[]): Unit[] => groups.flatMap((g) => g.units);
