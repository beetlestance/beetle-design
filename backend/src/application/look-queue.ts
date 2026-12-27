/* Compares approved screenshots with newer ones in the background, one pair at a time, with the
   comparison Review shows (changed-regions.ts). It waits while an upload is being checked and
   while the comparisons people asked for fill the queue. What is waiting is not stored: every read
   of a review asks again for what is missing, and so does the start of the installation. A pair
   that fails is tried again after a minute and after ten; then it is `unreadable` until a restart. */
import { pairKey, type Pair, type Verdict } from '../domain/look-approvals.js';
import type { VerdictStore } from '../ports/verdict-store.js';
import type { ChangedRegions, RegionService } from './changed-regions.js';

export interface LookQueueDeps {
  verdicts: VerdictStore;
  regions: Pick<RegionService, 'compare'>;
  /** True while other work goes first. */
  busy: () => boolean;
  now: () => Date;
  report: (context: string, error: unknown) => void;
}

export interface LookQueue {
  /** Kept answers, and `unreadable` for each pair given up on. */
  found(pairs: readonly Pair[]): Promise<Map<string, Verdict>>;
  /** Asks for pairs to be compared; one already waiting is not added again. */
  want(pairs: readonly Pair[]): void;
  stop(): Promise<void>;
}

const attempts = 3;
const retryAfter = 60_000;
const between = 25;
const whileBusy = 1_000;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Undefined for a timeout, which depends on the moment. */
function verdictOf({ outcome, reason, visible }: ChangedRegions): Verdict | undefined {
  if (outcome === 'refused') return reason?.code === 'timeout' ? undefined : 'unreadable';
  return visible ? 'differs' : 'same';
}

interface State {
  waiting: Map<string, Pair>;
  /** Failed, and waiting out its pause. */
  resting: Map<string, ReturnType<typeof setTimeout>>;
  failures: Map<string, number>;
  given: Set<string>;
}

async function compareOne(deps: LookQueueDeps, pair: Pair): Promise<'done' | 'full'> {
  if ((await deps.verdicts.find([pair])).size > 0) return 'done';
  const result = await deps.regions.compare(pair.before, pair.after);
  if (!result) return 'full';
  const verdict = verdictOf(result);
  if (!verdict) throw new Error(result.reason?.message ?? 'The comparison did not finish.');
  await deps.verdicts.keep(pair, verdict, deps.now().toISOString());
  return 'done';
}

export function lookQueue(deps: LookQueueDeps): LookQueue {
  const state: State = { waiting: new Map(), resting: new Map(), failures: new Map(), given: new Set() };
  let running: Promise<void> | undefined;
  let stopped = false;

  const failed = (key: string, pair: Pair, error: unknown) => {
    state.waiting.delete(key);
    const count = (state.failures.get(key) ?? 0) + 1;
    state.failures.set(key, count);
    deps.report(`comparing ${pair.before} with ${pair.after}, attempt ${count}`, error);
    if (count >= attempts) return void state.given.add(key);
    const timer = setTimeout(
      () => {
        state.resting.delete(key);
        state.waiting.set(key, pair);
        start();
      },
      retryAfter * 10 ** (count - 1),
    );
    timer.unref();
    state.resting.set(key, timer);
  };

  const step = async (key: string, pair: Pair) => {
    try {
      if ((await compareOne(deps, pair)) === 'full') return pause(whileBusy);
      state.waiting.delete(key);
      state.failures.delete(key);
    } catch (error) {
      failed(key, pair, error);
    }
    return pause(between);
  };

  const drain = async () => {
    for (const [key, pair] of state.waiting) {
      while (!stopped && deps.busy()) await pause(whileBusy);
      if (stopped) return;
      await step(key, pair);
    }
  };

  function start() {
    if (running || stopped || state.waiting.size === 0) return;
    running = drain()
      .catch((error: unknown) => deps.report('comparing approved screenshots', error))
      .finally(() => {
        running = undefined;
        start();
      });
  }

  return {
    async found(pairs) {
      const found = await deps.verdicts.find(pairs);
      for (const pair of pairs) {
        const key = pairKey(pair);
        if (!found.has(key) && state.given.has(key)) found.set(key, 'unreadable');
      }
      return found;
    },
    want(pairs) {
      for (const pair of pairs) {
        const key = pairKey(pair);
        if (!state.resting.has(key) && !state.given.has(key)) state.waiting.set(key, pair);
      }
      start();
    },
    async stop() {
      stopped = true;
      for (const timer of state.resting.values()) clearTimeout(timer);
      await running;
    },
  };
}
