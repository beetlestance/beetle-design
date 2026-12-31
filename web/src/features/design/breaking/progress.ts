/* What a run tells while it goes. A break is told as soon as a field is blamed for it, marked
   `measuring`; the mark ends when its round has found its length, places, cause and fix. */
import { findingsSoFar } from './group.js';
import type { Going } from './going.js';
import type { Observed } from './observed.js';
import type { Run } from './results.js';

/** Blamed breaks that come close together are told as one; progress is sent once a second. */
const GATHER_MS = 1000;

export function tell(going: Going, change: Partial<Run> = {}) {
  clearTimeout(going.due);
  going.due = undefined;
  const { design, content, places, seen, measuring } = going;
  const findings = findingsSoFar(design, content, [...seen.values()], [...measuring.values()], places);
  going.control.update({ ...change, findings });
}

/** A break not told before, with the one page it was blamed on. */
export function blamed(going: Going, one: Observed) {
  going.measuring.set(one.id, one);
  going.due ??= setTimeout(() => tell(going), GATHER_MS);
}
