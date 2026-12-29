/* Long work written as steps, run so that other requests are answered while it runs. */
import { setImmediate } from 'node:timers/promises';

/** How long steps run together before others get a turn. */
const turnMs = 15;

/** Runs the steps to the end; answers what they answer. */
export async function inTurns<T>(steps: Generator<void, T>): Promise<T> {
  let since = performance.now();
  for (let step = steps.next(); ; step = steps.next()) {
    if (step.done) return step.value;
    if (performance.now() - since < turnMs) continue;
    await setImmediate();
    since = performance.now();
  }
}
