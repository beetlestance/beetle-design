/* Break UI's run as the screens see it: start and stop it for one screen or all, and read each
   screen's result, which changes as it goes. One screen runs at a time; the
   others wait. A result is under the stamp of what it came from, so a later version whose screen is
   the same has it too, and it is kept (../results.ts). */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { Schema } from '@beetle-design/contracts';
import type { Condition } from '../../../../frame/protocol.js';
import type { Design, ScreenDef } from '../model.js';
import { thisBrowser } from '../../../app/browser.js';
import { askFor, keep, keptUnder, useKeptChanges } from '../results.js';
import { stampOf } from '../stamp.js';

import type { Finding, FindingPage, ScreenResult } from './findings.js';
import { placesOf } from './places.js';
import type { Run } from './results.js';
import { withUses } from './rounds.js';
import { runScreen } from './run.js';
import { profileOf, screenContent, type ScreenContent } from './screen.js';

/** One press of Break it; its results count until it is stopped. */
interface Job {
  design: Design;
  screen: ScreenDef;
  stamp: string;
  stopped: boolean;
  close: (() => void) | undefined;
}

/** This page's runs, by stamp. */
const runs = new Map<string, Run>();
const jobs = new Map<string, Job>();
// Completed runs with a project also live in the result store. Keep active jobs pinned.
function trimRuns() {
  if (runs.size <= 200) return;
  for (const stamp of runs.keys()) {
    if (!jobs.has(stamp)) runs.delete(stamp);
    if (runs.size <= 200) return;
  }
}
const waiting: Job[] = [];
let going = 0;
let changes = 0;
const listeners = new Set<() => void>();

const stampFor = (design: Design, screen: ScreenDef) => stampOf(design, screen, profileOf(screen));

const nameOf = (stamp: string) => `b|${stamp}`;

/** This page's run, else the one kept. */
function runFor(design: Design, stamp: string): Run | undefined {
  const run = runs.get(stamp);
  if (run || design.project === undefined) return run;
  const kept = keptUnder(design.project, nameOf(stamp));
  return kept && { ...(kept.result as Run), browser: kept.browser };
}

/** Asks, in one request, for what was found before of every screen. */
export function recallBreaks(design: Design) {
  if (design.project !== undefined)
    askFor(
      design.project,
      design.screens.map((screen) => nameOf(stampFor(design, screen))),
    );
}

const tell = () => {
  changes += 1;
  for (const changed of listeners) changed();
};

function put({ design, stamp, stopped }: Job, change: Partial<Run>) {
  const run = runs.get(stamp);
  if (!run || stopped) return;
  const next = { ...run, ...change };
  runs.set(stamp, next);
  // One stopped before it found or finished anything is not worth keeping.
  const ended = next.state === 'done' || (next.state === 'stopped' && (next.done > 0 || next.findings.length > 0));
  if (ended && design.project !== undefined)
    keep(design.project, nameOf(stamp), { browser: thisBrowser, result: next });
  tell();
}

/** Said at once, with what was found, and its page is taken away. */
function stop(job: Job) {
  put(job, { state: 'stopped' });
  job.stopped = true;
  jobs.delete(job.stamp);
  trimRuns();
  const at = waiting.indexOf(job);
  if (at >= 0) waiting.splice(at, 1);
  job.close?.();
  tell();
}

async function go(job: Job) {
  try {
    await runScreen(job.design, job.screen, contentOf(job.design, job.screen), {
      stopped: () => job.stopped,
      update: (change) => put(job, change),
      onStop: (close) => (job.close = close),
    });
    put(job, { state: 'done' });
  } catch (error) {
    // One screen that cannot be looked at, or whose page stops answering, does not stop the others.
    put(job, { state: 'failed', reason: (error as Error).message });
  }
  if (jobs.get(job.stamp) === job) jobs.delete(job.stamp);
  trimRuns();
}

/** Starts waiting screens while a place is free. */
function next() {
  while (going < 1) {
    const job = waiting.shift();
    if (!job) return;
    going += 1;
    void go(job).finally(() => {
      going -= 1;
      next();
    });
  }
}

const NEW: Run = {
  state: 'waiting',
  fields: 0,
  done: 0,
  findings: [],
  held: [],
  unseen: [],
  unknown: [],
  worst: {},
  reason: null,
};

/** Of several screens, those without a finished result are looked at; when all have one, or one
    screen is asked for, again. */
export function startBreak(design: Design, ...screens: ScreenDef[]) {
  const asked = screens.map((screen) => ({ screen, stamp: stampFor(design, screen) }));
  const stale = asked.filter((a) => runFor(design, a.stamp)?.state !== 'done');
  const wanted = new Set(asked.map((a) => a.stamp));
  // Another version's runs of screens that have changed are no longer looked at.
  for (const job of [...jobs.values()])
    if (job.design.versionId !== design.versionId && !wanted.has(job.stamp)) stop(job);
  for (const { screen, stamp } of stale.length > 0 ? stale : asked) {
    if (jobs.has(stamp)) continue;
    const job: Job = { design, screen, stamp, stopped: false, close: undefined };
    jobs.set(stamp, job);
    runs.set(stamp, { ...NEW, fields: contentOf(design, screen).fields.length });
    waiting.push(job);
  }
  tell();
  next();
}

/** Waiting ones first, so that stopping one does not start the next. */
function stopEach(which: Job[]) {
  for (const job of [...which].sort((a, b) => Number(waiting.includes(b)) - Number(waiting.includes(a)))) stop(job);
}

/** One screen's, or every screen's of a version. */
export function stopBreak(design: Design, ...screens: ScreenDef[]) {
  const stamps = (screens.length > 0 ? screens : design.screens).map((s) => stampFor(design, s));
  stopEach(stamps.flatMap((stamp) => jobs.get(stamp) ?? []));
}

const contents = new WeakMap<Design, Map<string, ScreenContent>>();

function contentOf(design: Design, screen: ScreenDef): ScreenContent {
  const mine = contents.get(design) ?? new Map<string, ScreenContent>();
  contents.set(design, mine);
  const found = mine.get(screen.id) ?? screenContent(design, screen, profileOf(screen));
  mine.set(screen.id, found);
  return found;
}

const SAID: Record<Condition, string> = { text200: 'text at 200\u00a0%', rtl: 'right to left' };
const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** One line of what is tried, and the places looked at. */
function lookedAt(design: Design) {
  const places = placesOf(design);
  // The design's widths, smallest first, then 320 px.
  const sizes = places
    .filter((p) => p.conditions.length === 0)
    .sort((a, b) => Number(a.id === '320') - Number(b.id === '320') || a.width - b.width);
  const under = [...new Set(places.flatMap((p) => p.conditions))].map((c) => SAID[c]);
  const also = under.length > 0 ? `, and at each of the design’s sizes with ${list.format(under)}` : '';
  const tried = `Tried worst case, empty, one and many at ${list.format(sizes.map((p) => String(p.width)))} px${also}.`;
  return { tried, looked: places.map((p) => p.id) };
}

const descriptions = new WeakMap<Design, ReturnType<typeof lookedAt>>();
function resultOf(design: Design, screen: ScreenDef): ScreenResult {
  const description = descriptions.get(design) ?? lookedAt(design);
  descriptions.set(design, description);
  const run = runFor(design, stampFor(design, screen));
  const fields = contentOf(design, screen).fields.length;
  const none = { done: 0, findings: [], held: [], unseen: [], unknown: [], worst: {}, reason: null };
  return { ...(run ?? { state: 'none' as const, ...none }), fields, ...description };
}

let looking = 0;

/** Leaving the design ends its run; going from one of its views to another does not. */
export function useBreakEnds(design?: Design) {
  useEffect(() => {
    if (!design || jobs.size === 0) return;
    const active = new Set(design.screens.map((screen) => stampFor(design, screen)));
    stopEach([...jobs.values()].filter((job) => job.design.project !== design.project || !active.has(job.stamp)));
  }, [design]);
  useEffect(() => {
    looking += 1;
    return () => {
      looking -= 1;
      setTimeout(() => {
        if (looking === 0) stopEach([...jobs.values()]);
      }, 1000);
    };
  }, []);
}

const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};

/** Every screen's result, by screen id. */
export function useBreakResults(design: Design): ReadonlyMap<string, ScreenResult> {
  const changed = useSyncExternalStore(subscribe, () => changes);
  const kept = useKeptChanges(design.project, 'break');
  return useMemo(() => {
    recallBreaks(design);
    return new Map(design.screens.map((s) => [s.id, resultOf(design, s)] as const));
  }, [design, changed, kept]);
}

/** One screen's result, so that showing a screen does not work out the content of all the others. */
export function useBreakResult(design: Design, screen: ScreenDef): ScreenResult {
  const stamp = stampFor(design, screen);
  const changed = useSyncExternalStore(subscribe, () => runs.get(stamp));
  const kept = useKeptChanges(design.project, 'break');
  return useMemo(() => {
    if (design.project !== undefined) askFor(design.project, [nameOf(stampFor(design, screen))]);
    return resultOf(design, screen);
  }, [design, screen, changed, kept]);
}

/** What the page of a finding shows at a place: the Demo content with the values that do it. */
export function pageOf(design: Design, screen: ScreenDef, finding: Finding, place?: string): FindingPage {
  const uses = finding.at[place ?? '']?.uses ?? finding.uses;
  return { fixture: withUses(contentOf(design, screen), uses) };
}

/** The schema of a field a screen shows now: an answer given of another one has ended. */
export const schemaOf = (design: Design, screen: ScreenDef | undefined, field: string): Schema | undefined =>
  screen && contentOf(design, screen).fields.find((f) => f.name === field)?.schema;
