/* The checks a view needs: Review's combination on view, or the whole plan for Findings and
   Coverage. Missing results are requested from the renderer. */
import { useProgress, useFailed } from './useCoverage.js';
import { useMemo, useSyncExternalStore } from 'react';
import { CheckRunner } from './CheckRunner.js';
import {
  jobOf,
  planOf,
  recall,
  resultOf,
  useJobResult,
  useResults,
  type CheckJob,
  type Viewport,
} from './checkStore.js';
import { useKeptChanges } from './results.js';
import { everyJob } from './useKeptForDesign.js';
import { findingsOf, ofState } from './findings.js';
import type { Look } from './model.js';
import { partName } from './partName.js';
import type { ReadyWorkspace } from './workspace.js';

/** The findings of the one combination on view; put `runner` on the page. `scoped`: the panel also has
    a Screen side, which lists what is said of the whole screen. */
export function useCheckHere(
  { design, coverage, direction }: ReadyWorkspace,
  look: Look,
  viewport: Viewport,
  scoped = !direction,
) {
  const { screen, state, profile, skin } = look;
  const job = useMemo(
    () => jobOf({ screen, state, profile, skin, viewport }),
    [screen, state, profile, skin, viewport],
  );
  const jobs = useMemo(() => [job], [job]);
  const kept = useKeptChanges(design.project, 'checks');
  useMemo(() => recall(design, jobs), [design, jobs, kept]);
  const failed = useFailed(coverage, job.combo);
  const result = useJobResult(design.versionId, job);
  return {
    result,
    findings: useMemo(() => {
      const found = findingsOf(jobs, new Map(result ? [[job.key, result]] : []));
      return (scoped ? ofState(found) : found).map((f) => ({
        ...f,
        part: f.anchors[0] && partName(design, f.anchors[0], profile),
      }));
    }, [design, profile, scoped, jobs, job, result]),
    // Leave time to step through states without starting a check at every stop.
    runner: failed ? null : <CheckRunner design={design} jobs={jobs} still={1000} />,
  };
}

export type CheckedHere = ReturnType<typeof useCheckHere>;

/** Every combination. Those kept from before are answered at once; each new combination starts as soon as its own load succeeds. */
export function useCheckPlan({ design, coverage: source }: ReadyWorkspace) {
  const coverage = useProgress(source);
  const { combos, results: loaded } = coverage;
  const settled = loaded.size === combos.length;
  // Every job there can be, as if each combination loaded.
  const all = useMemo(() => everyJob(design), [design]);
  const kept = useKeptChanges(design.project, 'checks');
  useMemo(() => recall(design, all), [design, all, kept]);
  const results = useResults(design.versionId);
  // Once settled, a version's coverage does not change.
  const loading = useMemo(() => (settled ? planOf(design, coverage) : undefined), [settled, design]);
  const jobs = useMemo<CheckJob[]>(
    () => loading ?? all.filter((job) => loaded.get(job.combo)?.ok || resultOf(results, job)),
    [loading, loaded, all, results],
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
    coverage,
    status: useSyncExternalStore(source.subscribe, source.status),
    retryCoverage: source.retry,
    done: answers.filter(Boolean).length,
    /** A failed coverage request is still pending even when prior check results exist. */
    finished: settled && answers.every(Boolean),
    unchecked: answers.filter((a) => a?.loads && a.reason !== null).length,
    settled,
    runner: <CheckRunner design={design} jobs={all} loaded={loaded} readings />,
  };
}

export type CheckedPlan = ReturnType<typeof useCheckPlan>;

/** What was found on the state on view, once the checks have answered. */
export const findingsCount = ({ result, findings }: CheckedHere) =>
  result?.reason === null ? findings.length : undefined;
