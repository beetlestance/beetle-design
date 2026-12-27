/* What the checks found on each state of one screen, as it is drawn on view: what is known already.
   A state is checked when it is on the stage. */
import { useMemo } from 'react';
import { jobOf, recall, resultOf, useResults, type CheckJob } from './checkStore.js';
import { findingsOf } from './findings.js';
import type { Design, ScreenDef } from './model.js';
import { useKeptChanges } from './results.js';

interface Look {
  skin: { id: string };
  viewport: CheckJob['viewport'];
  profile: { id: string };
}

export function useScreenFindings(design: Design, screen: ScreenDef | undefined, look: Look) {
  const { viewport } = look;
  const [skin, profile] = [look.skin.id, look.profile.id];
  const jobs = useMemo(
    () => (screen?.states ?? []).map((state) => jobOf({ screen: screen as ScreenDef, state, profile, skin, viewport })),
    [screen, profile, skin, viewport],
  );
  const kept = useKeptChanges(design.project, 'checks');
  useMemo(() => recall(design, jobs), [design, jobs, kept]);
  const results = useResults(design.versionId);
  const states = jobs.map((job) => ({
    id: job.state.id,
    checked: resultOf(results, job)?.reason === null,
    count: findingsOf([job], results).length,
  }));
  return { states, count: states.reduce((sum, s) => sum + s.count, 0) };
}

export type ScreenFound = ReturnType<typeof useScreenFindings>;
