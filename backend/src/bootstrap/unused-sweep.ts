/* Runs the unused-files sweep (application/sweep-unused.ts) shortly after the backend listens and
   then every 24 hours, one run at a time, and logs one JSON line per run. */
import { sweepUnused, type SweepDeps, type SweepReport } from '../application/sweep-unused.js';

const firstRun = 30_000;
const every = 24 * 3_600_000;

export interface UnusedSweep {
  /** Stops scheduling and answers once a run under way has ended. */
  stop(): Promise<void>;
}

function logLine(report: SweepReport, retentionDays: number, ms: number): string {
  return JSON.stringify({ event: 'unused_files_sweep', retentionDays, ...report, ms });
}

export function startUnusedSweep(
  deps: Omit<SweepDeps, 'stopping'>,
  retentionDays: number,
  before: () => Promise<void> = async () => {},
): UnusedSweep {
  let stopping = false;
  let running: Promise<void> | undefined;
  const run = () => {
    if (running || stopping) return;
    const started = Date.now();
    running = before()
      .then(() => sweepUnused({ ...deps, stopping: () => stopping }, retentionDays))
      .then((report) => console.log(logLine(report, retentionDays, Date.now() - started)))
      .catch((error: unknown) =>
        console.error(JSON.stringify({ event: 'unused_files_sweep', failed: String((error as Error)?.name ?? error) })),
      )
      .finally(() => {
        running = undefined;
      });
  };
  const first = setTimeout(run, firstRun);
  const timer = setInterval(run, every);
  first.unref();
  timer.unref();
  return {
    stop: async () => {
      stopping = true;
      clearTimeout(first);
      clearInterval(timer);
      await running;
    },
  };
}
