/* Runs that ended or were stopped, kept in this browser so a reload does not lose them: the last few versions tried.
   A version never changes, so what was found in it holds until the design moves on. */
import type { Run } from './engine.js';

/** Changes with the shape of a `Run`, or with what trying finds: older ones are then dropped. */
const KEY = 'beetle-design.tried.1';
const VERSIONS_KEPT = 4;

type Versions = [string, Map<string, Run>][];

export function kept(): Versions {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '[]') as [string, [string, Run][]][];
    return stored.map(([version, runs]) => [version, new Map(runs)]);
  } catch {
    // Storage that is off or holds something else: nothing was kept.
    return [];
  }
}

/** What another tab kept stays, unless this one has tried the same screen since. */
export function keep(versions: ReadonlyMap<string, ReadonlyMap<string, Run>>): void {
  const all = new Map<string, Map<string, Run>>(kept().map(([version, runs]) => [version, new Map(runs)]));
  for (const [version, runs] of versions) {
    // One stopped before it began found nothing to keep.
    const ended = [...runs].filter(([, run]) => run.state === 'done' || (run.state === 'stopped' && run.done > 0));
    if (ended.length === 0) continue;
    const merged = new Map([...(all.get(version) ?? []), ...ended]);
    // Last written, last to be dropped.
    all.delete(version);
    all.set(version, merged);
  }
  const stored = [...all].slice(-VERSIONS_KEPT).map(([version, runs]) => [version, [...runs]]);
  try {
    localStorage.setItem(KEY, JSON.stringify(stored));
  } catch {
    // Full or off: the results stay while the page does.
  }
}
