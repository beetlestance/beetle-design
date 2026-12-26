/* Asks for what is already known of the version on screen as soon as it is read, so that a version
   looked at before shows its findings at once and nothing is checked again. */
import { useEffect, useMemo, useState } from 'react';
import { useReadOnly } from '../../app/account.js';
import { recallBreaks } from './breaking/store.js';
import { planOf, recall, useResults, type CheckJob } from './checkStore.js';
import { keepHereOnly, retainResults, useKeptChanges } from './results.js';
import { combinationsOf } from './useCoverage.js';
import type { Design } from './model.js';

// Delay work that walks all screens until the first visible cells have had a chance to paint.
function usePainted(design: Design | undefined) {
  const [id, setId] = useState<string>();
  const version = design?.versionId;
  useEffect(() => {
    if (!version) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setId(version));
    });
    return () => cancelAnimationFrame(frame);
  }, [version]);
  return version !== undefined && id === version;
}

const plans = new WeakMap<Design, CheckJob[]>();
/** Every job there can be, as if each combination loaded. */
export function everyJob(design: Design) {
  const known = plans.get(design);
  if (known) return known;
  const combos = combinationsOf(design);
  const results = new Map(combos.map((c) => [c.key, { ok: true, reason: null, ms: 0 }]));
  const jobs = planOf(design, { combos, results });
  plans.set(design, jobs);
  return jobs;
}

export function useKeptForDesign(project: string, design: Design | undefined) {
  const viewer = useReadOnly();
  const painted = usePainted(design);
  useEffect(() => retainResults(project), [project]);
  useEffect(() => keepHereOnly(project, viewer), [project, viewer]);
  useEffect(() => {
    if (!design || !painted) return;
    recall(design, everyJob(design));
    recallBreaks(design);
  }, [design, painted]);
  return painted;
}

/** Matrix shows saved findings only. It never needs the runner or a combined findings report. */
export function useMatrixChecks(design: Design) {
  const painted = usePainted(design);
  const kept = useKeptChanges(design.project, 'checks');
  const byCombo = useMemo(() => {
    const out = new Map<string, CheckJob[]>();
    if (painted)
      for (const job of everyJob(design)) {
        const list = out.get(job.combo);
        if (list) list.push(job);
        else out.set(job.combo, [job]);
      }
    return out;
  }, [design, painted]);
  useMemo(() => {
    if (painted) recall(design, everyJob(design));
  }, [design, painted, kept]);
  const results = useResults(design.versionId);
  return { byCombo, results };
}
