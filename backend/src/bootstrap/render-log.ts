/* What each try of a queued job came to, one line on the log: the version, how long it waited and
   ran, what it stored and how it ended. The worker's own lines say where the time went. */
import type { Pair } from '../application/render-pair.js';

export type Task = { id: string; project: string; attempt: number; ready: number };
type Known = { version?: string; against?: string | undefined };
/** `replaced` by a newer save, or stopped with the backend; `again` after a failure. */
type Result = 'done' | 'replaced' | 'again' | 'dropped';

/** When each job was first asked for, and its tries since: a version's whole time spans them all. */
export function renderLog() {
  const jobs = new Map<string, { asked: number; tries: number }>();
  const open = (id: string) => {
    const job = { asked: Date.now(), tries: 0 };
    jobs.set(id, job);
    return job;
  };
  function start(task: Task) {
    // One left from before a restart is counted from here.
    const job = jobs.get(task.id) ?? open(task.id);
    const from = Date.now();
    const tries = ++job.tries;
    let saved = 0;
    let pair: Known = task.id === task.project ? {} : (JSON.parse(task.id) as Pair);
    return {
      saved: (count: number) => void (saved += count),
      count: () => saved,
      about: (found: Known) => void (pair = found),
      end: (result: Result) => {
        const now = Date.now();
        // One asked again meanwhile has a new entry.
        if (result !== 'again' && jobs.get(task.id) === job) jobs.delete(task.id);
        // Every answer was there already.
        if (result === 'done' && saved === 0 && now - from < 1000) return;
        const { version, against } = pair;
        const times = { waitedMs: Math.max(0, from - Number(task.ready)), ms: now - from, totalMs: now - job.asked };
        console.log(
          JSON.stringify({
            ...{ event: 'render_job', project: task.project, version, against },
            ...{ result, try: tries, saved, ...times },
          }),
        );
      },
    };
  }
  return { asked: (id: string) => void open(id), start };
}
