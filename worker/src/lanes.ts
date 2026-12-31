/* Several drawings side by side, each on a page of its own. */
import { lanes } from './meter.js';
import type { Open, Session } from './surface.js';

/** Gives each task a session no other has, in the order they ask. */
export function sharing(sessions: readonly Session[]) {
  const free = [...sessions];
  const line: ((session: Session) => void)[] = [];
  return async <T>(task: (session: Session) => Promise<T>): Promise<T> => {
    const session = free.shift() ?? (await new Promise<Session>((resolve) => line.push(resolve)));
    try {
      return await task(session);
    } finally {
      const next = line.shift();
      if (next) next(session);
      else free.push(session);
    }
  };
}

/** A job's sessions for work nobody waits for: as many as can draw at once. */
export const openLanes = (open: Open) => Promise.all(Array.from({ length: lanes() }, () => open('work')));

/** Runs the task on every item, at most `width` at once. After a failure no more are started; it is
    thrown once those at work have ended. */
export async function each<T>(items: Iterable<T>, width: number, task: (item: T) => Promise<void>) {
  const rest = items[Symbol.iterator]();
  let failed: { error: unknown } | undefined;
  const run = async () => {
    for (let next = rest.next(); !next.done && !failed; next = rest.next()) {
      try {
        await task(next.value);
      } catch (error) {
        failed ??= { error };
      }
    }
  };
  await Promise.all(Array.from({ length: width }, run));
  if (failed) throw failed.error;
}
