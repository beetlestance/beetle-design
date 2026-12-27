/* Each lane asks for the first known cache miss. Returning the page after
   every check lets foreground work take the next slot. */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { Checked } from '../../../frame/protocol.js';
import {
  completed,
  known,
  record,
  resultOf,
  useResults,
  type CheckJob,
  type CheckResult,
  type Results,
} from './checkStore.js';
import { readsStyles, recordReading, unread, useReadingChanges } from './readingStore.js';
import { useKeptChanges } from './results.js';
import { type Design } from './model.js';
import { quiet } from './quiet.js';
import { analyse } from './analysis.js';

import { type Coverage } from './useCoverage.js';
import { startCheck } from './sharedChecks.js';
import { checkLanes } from './checkBatches.js';

const onVisible = (changed: () => void) => {
  document.addEventListener('visibilitychange', changed);
  return () => document.removeEventListener('visibilitychange', changed);
};
interface Props {
  design: Design;
  jobs: CheckJob[];
  still?: number | undefined;
  loaded?: Coverage['results'] | undefined;
  /** Also read what each drawing uses, for Styles in use. */
  readings?: boolean | undefined;
}

/** Whether this job is still to be drawn: to be checked, or checked before and still to be read. */
function isOpen({ design, loaded, readings }: Omit<Props, 'jobs'>, results: Results, job: CheckJob) {
  if (loaded && !loaded.get(job.combo)?.ok) return false;
  const result = resultOf(results, job);
  // What may have been found before is not checked until it is known not to have been.
  if (!result) return known(design, job);
  return !!readings && result.reason === null && unread(design, job);
}

/** What came of a job is kept. One checked before was drawn for its reading alone: what was found
    of it stands. */
function keep(design: Design, job: CheckJob, { styles, ...result }: CheckResult & Pick<Checked, 'styles'>) {
  const before = completed(design, job);
  if (!before) record(design, [job], result);
  if (readsStyles(design, job) && (styles || before)) recordReading(design, job, styles);
}

const failed = (reason: string, loads = true) => ({ loads, reason, findings: [], dropped: 0 });

async function check({ design, still }: Props, job: CheckJob, signal: AbortSignal) {
  await quiet(still, signal);
  const { screen, state, skin, viewport, profile, colourOnly } = job;
  const { results } = await analyse(
    design,
    { kind: 'check', screen: screen.id, state: state.id, profile, skin, viewport: viewport.id, colourOnly },
    signal,
  );
  const found = results.find((r) => r.name.startsWith('c|') && !r.name.endsWith('|load'));
  if (!found) throw new Error('No check returned');
  const styles = results.find((r) => r.name.startsWith('u|'))?.result;
  return {
    ...(found.result as CheckResult),
    browser: found.browser,
    ...(styles ? { styles: styles as NonNullable<Checked['styles']> } : {}),
  };
}

function Lane(props: Props) {
  const { design, jobs, still, readings } = props;
  const results = useResults(design.versionId);
  const visible = useSyncExternalStore(onVisible, () => document.visibilityState === 'visible');
  useKeptChanges(design.project, 'checks');
  useReadingChanges(design);
  const waiting = (job: CheckJob) => isOpen(props, results, job);
  const job = visible ? jobs.find(waiting) : undefined;
  useEffect(() => {
    if (!job) return;
    const controller = new AbortController();
    const { signal } = controller;
    void startCheck(design, job, signal, readings)
      .then(async (done) => {
        if (!done) return;
        try {
          const result = await check(props, job, signal);
          if (!signal.aborted) keep(design, job, result);
        } finally {
          done();
        }
      })
      .catch((error: Error) => {
        if (signal.aborted) return;
        keep(design, job, failed(error.message));
      });
    return () => controller.abort();
  }, [design, job, still, readings]);
  return null;
}

export function CheckRunner(props: Props) {
  const { jobs } = props;
  const lanes = useMemo(() => checkLanes(jobs, 1), [jobs]);
  return (
    <>
      {lanes.map((lane, i) => (
        <Lane key={i} {...props} jobs={lane} />
      ))}
    </>
  );
}
