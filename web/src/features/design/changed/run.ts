/* Draws what is not known yet, one state at a time in idle moments while the tab is looked at: the
   earlier version in one hidden frame and the later in another. What is found is kept (../results.ts),
   so no version pair is drawn twice. */
import { thisBrowser } from '../../../app/browser.js';
import { drawingOf } from '../model.js';
import { isKnown, keep, keptUnder } from '../results.js';
import { workers } from '../workers.js';
import { Eyes } from './eyes.js';
import type { Drawing, Unit } from './plan.js';

/** The frames are closed once there has been nothing to draw for this long. */
const IDLE_MS = 10_000;

/** What could not be drawn or read in this page's life: it is not tried again and counts as differing. */
const failed = new Set<string>();

export function answerOf(project: string, name: string): boolean | undefined {
  if (failed.has(name)) return false;
  const kept = keptUnder(project, name);
  return kept && (kept.result as { same: boolean }).same;
}

/** Whether a state is settled: `false` once any drawing differs, `true` when every one is the same. */
export function sameState(project: string, units: readonly Unit[]): boolean | undefined {
  const answers = units.flatMap((u) => u.drawings.map((d) => answerOf(project, d.name)));
  if (answers.includes(false)) return false;
  return answers.includes(undefined) ? undefined : true;
}

interface Job {
  project: string;
  unit: Unit;
  /** Every unit of the same state: one difference settles it. */
  state: readonly Unit[];
}

let queue: Job[] = [];
let going = false;
let eyes: [Eyes, Eyes] | undefined;
let closing: ReturnType<typeof setTimeout> | undefined;
let changes = 0;
const listeners = new Set<() => void>();

export const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};
export const changesSoFar = () => changes;

const tell = () => {
  changes += 1;
  for (const changed of listeners) changed();
};

const wanted = ({ project, unit, state }: Job) =>
  sameState(project, state) === undefined &&
  unit.drawings.some((d) => isKnown(project, d.name) && answerOf(project, d.name) === undefined);

const idle = () =>
  new Promise<void>((done) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(() => done(), { timeout: 500 });
    else setTimeout(done);
  });

/** A tab in the background lays out late: it waits until it is looked at. */
const looked = () =>
  new Promise<void>((done) => {
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', check);
      done();
    };
    document.addEventListener('visibilitychange', check);
    check();
  });

function open(): [Eyes, Eyes] {
  const first = new Eyes();
  // A small machine takes turns in one frame.
  return [first, workers() > 1 ? new Eyes() : first];
}

function close() {
  for (const one of new Set(eyes)) one.close();
  eyes = undefined;
}

const say = (project: string, name: string, same: boolean) =>
  keep(project, name, { browser: thisBrowser, result: { same } });

const sizeOf = ({ viewport }: Drawing) => ({ width: viewport.width, height: viewport.height });

type Page = ReturnType<typeof drawingOf>;

/** The reason a page does not load, or what is seen of it at a size. */
async function lookAt(frame: Eyes, page: Page, drawing: Drawing, load: boolean) {
  const size = sizeOf(drawing);
  if (load) {
    const reason = page.ok ? await frame.load(page.payload, size) : page.reason;
    if (reason !== null) return { reason, hash: '' };
  }
  return { reason: null, hash: await frame.see(size) };
}

async function compare({ project, unit }: Job, [first, second]: [Eyes, Eyes]) {
  const left = unit.drawings.filter((d) => answerOf(project, d.name) === undefined);
  const [before, after] = [unit.from, unit.to].map(({ design, screen, state }) =>
    drawingOf(design, { screen, state, profile: unit.profile, skin: unit.skin }),
  ) as [Page, Page];
  for (const [index, drawing] of left.entries()) {
    // Two frames keep their page for every size; one takes the two in turn and draws each again.
    const load = first === second || index === 0;
    const was = () => lookAt(first, before, drawing, load);
    const is = () => lookAt(second, after, drawing, load);
    const [a, b] = first === second ? [await was(), await is()] : await Promise.all([was(), is()]);
    if (a.reason !== null || b.reason !== null) {
      // A state that does not load in either is the same nothing.
      for (const d of left) say(project, d.name, a.reason === b.reason);
      return;
    }
    say(project, drawing.name, a.hash === b.hash);
    if (a.hash !== b.hash) return;
  }
}

async function pump() {
  if (going) return;
  going = true;
  clearTimeout(closing);
  for (;;) {
    await idle();
    await looked();
    queue = queue.filter(wanted);
    const job = queue[0];
    if (!job) break;
    try {
      eyes ??= open();
      await compare(job, eyes);
    } catch {
      for (const { name } of job.unit.drawings) if (answerOf(job.project, name) === undefined) failed.add(name);
      close();
    }
    tell();
  }
  going = false;
  closing = setTimeout(close, IDLE_MS);
}

/** What is to be found out now, in this order; what was asked before and is not here is dropped. */
export function compareAll(jobs: Job[]) {
  const seen = new Set<string>();
  queue = jobs.filter((job) => {
    const name = job.unit.drawings[0]?.name ?? '';
    if (seen.has(name)) return false;
    seen.add(name);
    return true;
  });
  if (queue.some(wanted)) void pump();
}
