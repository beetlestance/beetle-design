/* The checks a view needs: Review's combination on view, or the whole plan for Findings and
   Coverage. Only an open view checks, in its own browser. */
import { useMemo } from 'react';
import { CheckRunner } from './CheckRunner.js';
import { jobOf, planOf, recall, resultOf, useResults, type CheckJob, type Viewport } from './checkStore.js';
import { findingsOf } from './findings.js';
import type { Look } from './model.js';
import { partName } from './partName.js';
import type { ReadyWorkspace } from './workspace.js';

/** The findings of the one combination on view; put `runner` on the page. */
export function useCheckHere({ design }: ReadyWorkspace, look: Look, viewport: Viewport) {
  const { screen, state, profile, skin } = look;
  const job = useMemo(
    () => jobOf({ screen, state, profile, skin, viewport }),
    [screen, state, profile, skin, viewport],
  );
  const jobs = useMemo(() => [job], [job]);
  useMemo(() => recall(design, jobs), [design, jobs]);
  const results = useResults(design.versionId);
  return {
    result: resultOf(results, job),
    findings: useMemo(
      () =>
        findingsOf(jobs, results).map((f) => ({
          ...f,
          part: f.anchors[0] && partName(design, f.anchors[0], profile),
        })),
      [design, profile, jobs, results],
    ),
    runner: <CheckRunner design={design} jobs={jobs} />,
  };
}

export type CheckedHere = ReturnType<typeof useCheckHere>;

/** Every combination, once Coverage's own pass has said which ones load. */
export function useCheckPlan({ design, coverage }: ReadyWorkspace) {
  const { combos, results: loaded } = coverage;
  const settled = combos.every((c) => loaded.has(c.key));
  // Once settled, a version's coverage does not change.
  const jobs = useMemo<CheckJob[]>(() => (settled ? planOf(design, coverage) : []), [settled, design]);
  const byCombo = useMemo(() => {
    const out = new Map<string, CheckJob[]>();
    for (const job of jobs) out.set(job.combo, [...(out.get(job.combo) ?? []), job]);
    return out;
  }, [jobs]);
  useMemo(() => recall(design, jobs), [design, jobs]);
  const results = useResults(design.versionId);
  const answers = jobs.map((job) => resultOf(results, job));
  return {
    jobs,
    byCombo,
    results,
    findings: useMemo(() => findingsOf(jobs, results), [jobs, results]),
    done: answers.filter(Boolean).length,
    /** Every combination has loaded or not, and every job has an answer. */
    finished: settled && answers.every(Boolean),
    unchecked: answers.filter((a) => a?.loads && a.reason !== null).length,
    settled,
    runner: <CheckRunner design={design} jobs={jobs} />,
  };
}

export type CheckedPlan = ReturnType<typeof useCheckPlan>;
