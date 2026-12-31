/* Where a job's time goes. Each job says it in one JSON line on the log when it ends, and once a
   minute while it runs, so that a long one can be read before it is over. The parts of a job are
   timed where they happen; the job they belong to follows them through every await. */
import { AsyncLocalStorage } from 'node:async_hooks';
import { availableParallelism } from 'node:os';
import { readFileSync } from 'node:fs';

type Spent = { n: number; ms: number; max: number };
interface Meter {
  active: number;
  started: number;
  busy: number;
  stages: Map<string, Spent>;
  /** Parts of a stage, as `draw.load`: not added to the total again. */
  within: Map<string, Spent>;
  counts: Map<string, number>;
}
const job = new AsyncLocalStorage<Meter>();

/** `name` is a stage, or a part of one after a dot. */
export function spent(name: string, ms: number) {
  const meter = job.getStore();
  if (!meter) return;
  const into = name.includes('.') ? meter.within : meter.stages;
  if (!meter.active && into === meter.stages) meter.busy += ms;
  const was = into.get(name) ?? { n: 0, ms: 0, max: 0 };
  into.set(name, { n: was.n + 1, ms: was.ms + ms, max: Math.max(was.max, ms) });
}

export function count(name: string, by = 1) {
  const counts = job.getStore()?.counts;
  counts?.set(name, (counts.get(name) ?? 0) + by);
}

export async function timed<T>(name: string, task: () => Promise<T>): Promise<T> {
  // Parallel draws overlap. Count the union of their intervals for wall time,
  // but retain each operation's duration for the per-stage totals.
  const meter = name.includes('.') ? undefined : job.getStore();
  const from = performance.now();
  if (meter && meter.active++ === 0) meter.started = from;
  try {
    return await task();
  } finally {
    const end = performance.now();
    spent(name, end - from);
    if (meter && --meter.active === 0) meter.busy += end - meter.started;
  }
}

/** As `timed`, for work that does not wait. */
export function clocked<T>(name: string, task: () => T): T {
  const from = performance.now();
  try {
    return task();
  } finally {
    spent(name, performance.now() - from);
  }
}

const read = (file: string) => {
  try {
    return readFileSync('/sys/fs/cgroup/' + file, 'utf8');
  } catch {
    return '';
  }
};

/** The container's processor time and how long its limit held it back; this process's own part. */
function used() {
  const stat = read('cpu.stat');
  const of = (key: string) => Number(new RegExp(`^${key} (\\d+)`, 'm').exec(stat)?.[1] ?? 0) / 1000;
  const { user, system } = process.cpuUsage();
  return { cpu: of('usage_usec'), held: of('throttled_usec'), node: (user + system) / 1000 };
}

const mib = (file: string) => Math.round(Number(read(file)) / 1024 / 1024);
/** What the processes hold themselves: the rest of `now` is mostly files kept in memory, which can go. */
const own = () => Math.round(Number(/^anon (\d+)/m.exec(read('memory.stat'))?.[1] ?? 0) / 1024 / 1024);
/** More pages than this gain little: the browser and this process are one each. */
const MOST_LANES = 8;
/** How many drawings can be made at once: one for each processor the container may use. */
export function lanes() {
  const [quota, period] = read('cpu.max').trim().split(' ').map(Number);
  const limit = quota && period ? Math.floor(quota / period) : Infinity;
  return Math.max(1, Math.min(MOST_LANES, limit, availableParallelism()));
}

// Leave at least a third of the container for another page's working set.
// Without cgroup limits use one page unless the host has spare CPU capacity.
export function canOverlap() {
  if (lanes() < 2) return false;
  const limit = mib('memory.max');
  return !(limit > 0) || (limit >= 1024 && own() < (limit * 2) / 3);
}

const rounded = (all: Map<string, Spent>) =>
  Object.fromEntries(
    [...all]
      .sort((a, b) => b[1].ms - a[1].ms)
      .map(([name, { n, ms, max }]) => [name, { n, ms: Math.round(ms), max: Math.round(max) }]),
  );

const EVERY_MS = 60_000;

/** Runs a job and says what it did. One that ends within `quiet` ms says nothing unless it failed. */
export async function metered<T>(
  about: Record<string, unknown>,
  { quiet, signal }: { quiet: number; signal: AbortSignal },
  task: () => Promise<T>,
): Promise<T> {
  const meter: Meter = { active: 0, started: 0, busy: 0, stages: new Map(), within: new Map(), counts: new Map() };
  const from = performance.now();
  const before = used();
  const say = (state: string) => {
    const now = used();
    const ms = performance.now() - from;
    const known = meter.busy + (meter.active ? from + ms - meter.started : 0);
    const line = {
      ...{ event: 'render', ...about, state, ms: Math.round(ms) },
      ...{ counts: Object.fromEntries(meter.counts), stages: rounded(meter.stages), within: rounded(meter.within) },
      // Time no stage accounts for.
      other: Math.max(0, Math.round(ms - known)),
      cpu: {
        all: Math.round(now.cpu - before.cpu),
        node: Math.round(now.node - before.node),
        held: Math.round(now.held - before.held),
      },
      memory: { own: own(), now: mib('memory.current'), peak: mib('memory.peak') },
    };
    console.log(JSON.stringify(line));
  };
  const timer = setInterval(() => say('running'), EVERY_MS);
  let done = false;
  try {
    const answer = await job.run(meter, task);
    done = true;
    return answer;
  } finally {
    clearInterval(timer);
    // Stopped: a newer save replaced it, or nobody waits for it any more.
    const state = done ? 'done' : signal.aborted ? 'stopped' : 'failed';
    if (state === 'failed' || performance.now() - from >= quiet) say(state);
  }
}
