/* A plain Break UI baseline can answer a pending full check. Never borrow
   a result across designs, profiles, sizes, conditions or altered fixtures. */
import { count } from './background.js';
import { jobOf, known, record, completed, type CheckJob } from './checkStore.js';
import type { Design, ScreenDef, StateDef } from './model.js';
import { cleanText, type Coverage } from './useCoverage.js';
import type { Bench } from './breaking/bench.js';
import type { Place } from './breaking/places.js';
import { profileOf } from './breaking/screen.js';

const plans = new WeakMap<Design, Coverage['results']>();
export function checking(design: Design, loaded: Coverage['results'] | undefined) {
  if (!loaded) return;
  plans.set(design, loaded);
  return () => {
    if (plans.get(design) === loaded) plans.delete(design);
  };
}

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

export async function startCheck(design: Design, job: CheckJob, signal: AbortSignal) {
  for (;;) {
    signal.throwIfAborted();
    const pending = running.get(design)?.get(job.key);
    if (!pending) break;
    await pending;
  }
  return completed(design, job) ? undefined : claim(design, job);
}

interface Baseline {
  design: Design;
  screen: ScreenDef;
  bench: Bench;
  signal: AbortSignal;
}
const pending = (design: Design, job: CheckJob) =>
  known(design, job) && !completed(design, job) && !running.get(design)?.has(job.key);
function matching({ design, screen }: Baseline, state: StateDef, place: Place) {
  const loaded = plans.get(design);
  if (!loaded || place.conditions.length) return;
  const viewport = design.file.viewports.find(
    (v) => v.id === place.id && v.width === place.width && v.height === place.height,
  );
  if (!viewport) return;
  const job = jobOf({ screen, state, viewport, profile: profileOf(screen), skin: design.file.skins[0]?.id ?? '' });
  if (!loaded.get(job.combo)?.ok || !pending(design, job)) return;
  return job;
}

export async function baselineLook(at: Baseline, state: StateDef, place: Place) {
  const job = matching(at, state, place);
  if (!job) return at.bench.look();
  const done = claim(at.design, job);
  try {
    const result = await at.bench.check(false, true, cleanText(at.design, job.combo));
    at.signal.throwIfAborted();
    if (result.reason !== null || !result.baseline) return at.bench.look();
    record(at.design, [job], { loads: true, reason: null, findings: result.findings, dropped: result.dropped });
    count('shared check');
    return result.baseline;
  } finally {
    done();
  }
}
