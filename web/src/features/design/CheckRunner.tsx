/* Each lane asks for the first known cache miss. Returning the page after
   every check lets foreground work take the next slot. */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { known, record, resultOf, useResults, type CheckJob } from './checkStore.js';
import { useKeptChanges } from './results.js';
import { drawingOf, type Design } from './model.js';
import { quiet } from './quiet.js';
import { background } from './background.js';
import { Bench } from './breaking/bench.js';
import { cleanText, type Coverage } from './useCoverage.js';
import { checking, startCheck } from './sharedChecks.js';
import { workers } from './workers.js';

const onVisible = (changed: () => void) => {
  document.addEventListener('visibilitychange', changed);
  return () => document.removeEventListener('visibilitychange', changed);
};
interface Props {
  design: Design;
  jobs: CheckJob[];
  still?: number | undefined;
  loaded?: Coverage['results'] | undefined;
}
async function check(design: Design, job: CheckJob, signal: AbortSignal, still?: number) {
  await quiet(still, signal);
  const drawing = drawingOf(design, job);
  const failure = (reason: string) => ({ loads: false, reason, findings: [], dropped: 0 });
  if (!drawing.ok) return failure(drawing.reason);
  return background(
    still ? 'review' : 'checks',
    Bench,
    async (page) => {
      await quiet(still, signal);
      const reason = await page.load(drawing.payload, job.viewport);
      if (reason !== null) return failure(reason);
      await quiet(still, signal);
      const result = await page.check(job.colourOnly, false, cleanText(design, job.combo));
      return { loads: true, reason: result.reason, findings: result.findings, dropped: result.dropped };
    },
    signal,
  );
}

function Lane({ design, jobs, loaded, still }: Props) {
  const results = useResults(design.versionId);
  const visible = useSyncExternalStore(onVisible, () => document.visibilityState === 'visible');
  useKeptChanges(design.project, 'checks');
  const waiting = (job: CheckJob) =>
    (!loaded || loaded.get(job.combo)?.ok) && !resultOf(results, job) && known(design, job);
  const job = visible ? jobs.find(waiting) : undefined;
  useEffect(() => {
    if (!job) return;
    const controller = new AbortController();
    const { signal } = controller;
    void startCheck(design, job, signal)
      .then(async (done) => {
        if (!done) return;
        try {
          const result = await check(design, job, signal, still);
          if (!signal.aborted) record(design, [job], result);
        } finally {
          done();
        }
      })
      .catch((error: Error) => {
        if (signal.aborted) return;
        const which = error.message === 'The check page did not start.' ? jobs.filter(waiting) : [job];
        record(design, which, { loads: true, reason: error.message, findings: [], dropped: 0 });
      });
    return () => controller.abort();
  }, [design, job, still]);
  return null;
}

export function CheckRunner(props: Props) {
  const { jobs, design, loaded } = props;
  useEffect(() => checking(design, loaded), [design, loaded]);
  const lanes = useMemo(() => {
    const n = Math.min(workers(), jobs.length);
    return Array.from({ length: n }, (_, i) => jobs.filter((_, j) => j % n === i));
  }, [jobs]);
  return (
    <>
      {lanes.map((lane, i) => (
        <Lane key={i} {...props} jobs={lane} />
      ))}
    </>
  );
}
