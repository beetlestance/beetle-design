/* Long work written as steps, run so that other requests are answered while it runs. */
import { setImmediate } from 'node:timers/promises';

/** How long steps run together before others get a turn. */
const turnMs = 15;

/** Work on a whole design under way at once: each holds what it parsed until it ends
    (docs/system/services.md#memory), and with two a small design need not wait for a large one. */
const AT_ONCE = 2;
let free = AT_ONCE;
const line: (() => void)[] = [];

/** Runs work that holds a whole design parsed, when fewer than two such are under way. It must not
    wait for more of the same. */
export async function inLine<T>(work: () => Promise<T>): Promise<T> {
  if (free > 0) free--;
  else await new Promise<void>((resolve) => line.push(resolve));
  try {
    return await work();
  } finally {
    const next = line.shift();
    if (next) next();
    else free++;
  }
}

async function run<T>(steps: Generator<void, T>): Promise<T> {
  let since = performance.now();
  for (let step = steps.next(); ; step = steps.next()) {
    if (step.done) return step.value;
    if (performance.now() - since < turnMs) continue;
    await setImmediate();
    since = performance.now();
  }
}

/** Runs the steps to the end, in line; answers what they answer. */
export const inTurns = <T>(steps: Generator<void, T>): Promise<T> => inLine(() => run(steps));
