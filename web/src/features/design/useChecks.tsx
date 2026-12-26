/* The checks a view needs: Review's combination on view, or the whole plan for Findings and
   Coverage. Only an open view checks, in its own browser. */
import { useMemo } from 'react';
import { CheckRunner } from './CheckRunner.js';
import { jobOf, planOf, recall, resultOf, useResults, type CheckJob, type Viewport } from './checkStore.js';
import { useKeptChanges } from './results.js';
import { everyJob } from './useKeptForDesign.js';
import { findingsOf } from './findings.js';
import type { Look } from './model.js';
import { partName } from './partName.js';
import type { ReadyWorkspace } from './workspace.js';

/** Longer than the time between two presses of someone stepping through states: a check takes most
    of a second of the process the page on view draws in. */
const STEPPING_MS = 1000;

/** The findings of the one combination on view; put `runner` on the page. */
export function useCheckHere({ design }: ReadyWorkspace, look: Look, viewport: Viewport) {
  const { screen, state, profile, skin } = look;
  const job = useMemo(
    () => jobOf({ screen, state, profile, skin, viewport }),
    [screen, state, profile, skin, viewport],
  );
  const jobs = useMemo(() => [job], [job]);
  const kept = useKeptChanges();
  useMemo(() => recall(design, jobs), [design, jobs, kept]);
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
    runner: <CheckRunner design={design} jobs={jobs} still={STEPPING_MS} />,
  };
}

export type CheckedHere = ReturnType<typeof useCheckHere>;

/** Every combination. Those kept from before are answered at once; the others wait for Coverage's
    own pass to say which load. */
export function useCheckPlan({ design, coverage }: ReadyWorkspace) {
  const { combos, results: loaded } = coverage;
  const settled = combos.every((c) => loaded.has(c.key));
  // Every job there can be, as if each combination loaded.
  const all = useMemo(() => everyJob(design), [design]);
  const kept = useKeptChanges();
  useMemo(() => recall(design, all), [design, all, kept]);
  const results = useResults(design.versionId);
  // Once settled, a version's coverage does not change.
  const loading = useMemo(() => (settled ? planOf(design, coverage) : undefined), [settled, design]);
  const jobs = useMemo<CheckJob[]>(
    () => loading ?? all.filter((job) => resultOf(results, job)),
    [loading, all, results],
  );
  const byCombo = useMemo(() => {
    const out = new Map<string, CheckJob[]>();
    for (const job of jobs) out.set(job.combo, [...(out.get(job.combo) ?? []), job]);
    return out;
  }, [jobs]);
  const answers = jobs.map((job) => resultOf(results, job));
  return {
    jobs,
    byCombo,
    results,
    findings: useMemo(() => findingsOf(jobs, results), [jobs, results]),
    done: answers.filter(Boolean).length,
    /** Nothing is left to check: every job there can be has an answer, or every combination has
        loaded or not and every job of those that load has one. */
    finished: all.every((job) => resultOf(results, job)) || (settled && answers.every(Boolean)),
    unchecked: answers.filter((a) => a?.loads && a.reason !== null).length,
    settled,
    runner: <CheckRunner design={design} jobs={jobs} />,
  };
}

export type CheckedPlan = ReturnType<typeof useCheckPlan>;

/** The Findings tab's count: the checks', once they have answered, and Break UI's. */
export function findingsCount({ result, findings }: CheckedHere, broke: number) {
  const checks = result?.reason === null ? findings.length : undefined;
  return { broke, tab: broke > 0 ? (checks ?? 0) + broke : checks };
}
