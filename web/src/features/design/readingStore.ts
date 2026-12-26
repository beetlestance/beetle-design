/* What drawings use, for Styles in use: one reading of each state in each theme. The first theme's
   drawing answers for everything, each other theme's for its colours and shadows alone. Readings are
   kept under names of their own (results.ts), so only Checks asks for them. */
import { useSyncExternalStore } from 'react';
import type { StyleReading } from '../../../frame/styles-protocol.js';
import { thisBrowser } from '../../app/browser.js';
import { widest, type CheckJob } from './checkStore.js';
import type { Design } from './model.js';
import { askFor, isKnown, keep, keptUnder, useKeptChanges } from './results.js';
import { stampOf } from './stamp.js';

/** Whether this job's drawing is the one read for its state and theme: at the widest size, with the
    screen's first content. */
export const readsStyles = ({ file }: Design, { screen, profile, skin, viewport, colourOnly }: CheckJob) =>
  colourOnly !== (skin === file.skins[0]?.id) &&
  viewport.id === widest(file.viewports).id &&
  profile === screen.profiles[0];

const nameOf = (design: Design, { screen, state, profile, skin, viewport, colourOnly }: CheckJob) =>
  ['u', stampOf(design, screen, profile), state.id, skin, viewport.id, colourOnly ? 'colour' : ''].join('|');

/** Read on this page, by version and job; null where a drawing gave none. */
const read = new Map<string, Map<string, StyleReading | null>>();
const VERSIONS_KEPT = 4;
const listeners = new Set<() => void>();
let changes = 0;

/** null: there will be none. undefined: not read, or not yet known. */
export function readingOf(design: Design, job: CheckJob): StyleReading | null | undefined {
  const here = read.get(design.versionId)?.get(job.key);
  if (here !== undefined || design.project === undefined) return here;
  return keptUnder(design.project, nameOf(design, job))?.result as StyleReading | undefined;
}

/** Whether it is known that this job's drawing is still to be read. */
export const unread = (design: Design, job: CheckJob) =>
  readsStyles(design, job) &&
  readingOf(design, job) === undefined &&
  (design.project === undefined || isKnown(design.project, nameOf(design, job)));

export function askReadings(design: Design, jobs: CheckJob[]) {
  if (design.project === undefined) return;
  askFor(
    design.project,
    jobs.map((job) => nameOf(design, job)),
  );
}

export function recordReading(design: Design, job: CheckJob, reading: StyleReading | undefined) {
  if (reading && design.project !== undefined)
    keep(design.project, nameOf(design, job), { browser: thisBrowser, result: reading });
  let of = read.get(design.versionId);
  if (!of) read.set(design.versionId, (of = new Map()));
  of.set(job.key, reading ?? null);
  for (const old of [...read.keys()].slice(0, -VERSIONS_KEPT)) read.delete(old);
  changes += 1;
  for (const changed of listeners) changed();
}

const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};

/** A number that moves whenever a reading is read here or arrives from the installation. */
export function useReadingChanges(design: Design) {
  const here = useSyncExternalStore(subscribe, () => changes);
  const kept = useKeptChanges(design.project, 'styles');
  return here + kept;
}
