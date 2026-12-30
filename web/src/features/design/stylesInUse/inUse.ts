/* adding.ts's sums for the page, which asks for the readings and adds them again as they arrive. */
import { useMemo } from 'react';
import type { Design } from '../model.js';
import { askReadings, readingOf, useReadingChanges } from '../readingStore.js';
import type { CheckedPlan } from '../useChecks.js';
import { addUp, drawingsOf, type AllInUse } from './adding.js';

export type { AllInUse, Idle, InState, InUse, Value } from './adding.js';

export function useInUse(design: Design, plan: CheckedPlan, shown: string): AllInUse {
  const drawings = useMemo(() => drawingsOf(design, shown), [design, shown]);
  const { jobs } = drawings;
  // Asked here, so only Checks asks.
  useMemo(() => askReadings(design, jobs), [design, jobs]);
  const changes = useReadingChanges(design);
  const loaded = plan.coverage.results.size;
  return useMemo(() => {
    return addUp(plan, drawings, (job) => readingOf(design, job));
  }, [drawings, plan.results, loaded, changes]);
}
