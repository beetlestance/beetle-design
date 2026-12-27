import type { Design } from './model.js';
import { completed, type CheckJob } from './checkStore.js';
import { unread } from './readingStore.js';
const running = new WeakMap<Design, Map<string, Promise<void>>>();
function claim(design: Design, job: CheckJob) {
  const jobs = running.get(design) ?? new Map<string, Promise<void>>();
  running.set(design, jobs);
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  jobs.set(job.key, promise);
  return () => {
    jobs.delete(job.key);
    resolve();
  };
}

/** Waits for whoever draws the job now, then takes it; undefined when that left nothing to do. */
export async function startCheck(design: Design, job: CheckJob, signal: AbortSignal, readings = false) {
  for (;;) {
    signal.throwIfAborted();
    const pending = running.get(design)?.get(job.key);
    if (!pending) break;
    await pending;
  }
  return completed(design, job) && !(readings && unread(design, job)) ? undefined : claim(design, job);
}
