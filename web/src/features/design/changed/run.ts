/* Draws what is not known yet, one state at a time in idle moments while the tab is looked at and
   the reader is still (../quiet.ts): the earlier version in one hidden frame and the later in another. What is found is kept (../results.ts),
   so no version pair is drawn twice. */
import { thisBrowser } from '../../../app/browser.js';
import { drawingOf } from '../model.js';
import { quiet } from '../quiet.js';
import { isKnown, keep, keptUnder } from '../results.js';
import { workers } from '../workers.js';
import { drawingKey, recalled, remember } from './fingerprints.js';
import { Eyes } from './eyes.js';
import type { Drawing, Plan, Unit } from './plan.js';

/** The frames are closed once there has been nothing to draw for this long. */
const IDLE_MS = 10_000;

/** After this many states in a row that could not be read, the rest are not tried. */
const GIVE_UP = 3;

/** What could not be drawn or read in this page's life: not tried again, and neither the same nor
    different. */
const unread = new Set<string>();

export function answerOf(project: string, name: string): boolean | undefined {
  const kept = keptUnder(project, name);
  return kept && (kept.result as { same: boolean }).same;
}

const open = (project: string, name: string) => answerOf(project, name) === undefined && !unread.has(name);

/** What is known of a state: `false` once any drawing differs, `true` when every one is the same,
    `null` when it could not be read, undefined while it is being found out. */
export function sameState(project: string, units: readonly Unit[]): boolean | null | undefined {
  const names = units.flatMap((u) => u.drawings.map((d) => d.name));
  if (names.some((name) => answerOf(project, name) === false)) return false;
  if (names.some((name) => open(project, name))) return undefined;
  return names.every((name) => answerOf(project, name) === true) ? true : null;
}

/** What is known of a state held against each it could have been: `true` once any is the same,
    `false` when every one differs; else as `sameState`. */
export function sameAmong(project: string, against: readonly Unit[][]): boolean | null | undefined {
  const found = against.map((units) => sameState(project, units));
  if (found.includes(true)) return true;
  if (found.includes(undefined)) return undefined;
  return found.includes(null) ? null : false;
}

/** The new state's name says it is that one: moved there, even where it now looks different. */
const namedAfter = (state: string, was: { screen: string; state: string }) =>
  state === `${was.screen}-${was.state}` || state === (was.state === 'default' ? was.screen : was.state);

/** The `screen/state` of the earlier version that some state still is, or may be: not found to
    differ, or named after it. */
export function takenIn(project: string, plan: Plan): Set<string> {
  const all = [...plan.screens.values()].flatMap((screen) => [...screen.states.values()].flat());
  return new Set(
    all.flatMap((units) => {
      const [unit] = units;
      if (!unit) return [];
      const was = { screen: unit.from.screen.id, state: unit.from.state.id };
      const taken = namedAfter(unit.to.state.id, was) || sameState(project, units) !== false;
      return taken ? [`${was.screen}/${was.state}`] : [];
    }),
  );
}

interface Job {
  project: string;
  unit: Unit;
  /** Every unit of the same state: one difference settles it. */
  state: readonly Unit[];
}

let queue: Job[] = [];
/** Those before it in the queue have nothing left to draw. */
let at = 0;
let going = false;
/** By side and size. A frame keeps one size: a hidden frame is slow to learn that it was resized. */
const eyes = new Map<string, Eyes>();
let closing: ReturnType<typeof setTimeout> | undefined;
let changes = 0;
const listeners = new Set<() => void>();

export const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};
export const changesSoFar = () => changes;

/** Progress is published at most this often: each time redraws what says it. */
const TELL_MS = 250;
let telling: ReturnType<typeof setTimeout> | undefined;
let told = -TELL_MS;

const tell = () => {
  clearTimeout(telling);
  telling = undefined;
  told = performance.now();
  changes += 1;
  for (const changed of listeners) changed();
};

const tellSoon = () => {
  telling ??= setTimeout(tell, Math.max(0, told + TELL_MS - performance.now()));
};

const wanted = ({ project, unit, state }: Job) =>
  sameState(project, state) === undefined &&
  unit.drawings.some((d) => isKnown(project, d.name) && open(project, d.name));

const idle = () =>
  new Promise<void>((done) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(() => done(), { timeout: 100 });
    else setTimeout(done);
  });

function frameOf(side: 0 | 1, { viewport }: Drawing): Eyes {
  // A small machine takes turns in one frame for each size.
  const key = `${workers() > 1 ? side : 0}|${viewport.id}|${viewport.width}x${viewport.height}`;
  const found = eyes.get(key) ?? new Eyes();
  eyes.set(key, found);
  return found;
}

function close() {
  for (const one of eyes.values()) one.close();
  eyes.clear();
}

const say = (project: string, name: string, same: boolean) =>
  keep(project, name, { browser: thisBrowser, result: { same } });

type Page = ReturnType<typeof drawingOf>;

/** The reason a page does not load, or what is seen of it at a size. */
async function lookAt(frame: Eyes, page: Page, { viewport }: Drawing) {
  const size = { width: viewport.width, height: viewport.height };
  // A tab in the background lays out late, and a drawing competes with the reader.
  await quiet();
  const reason = page.ok ? await frame.load(page.payload, size) : page.reason;
  return reason === null ? { reason, hash: await frame.see(size) } : { reason, hash: '' };
}

type Seen = Awaited<ReturnType<typeof lookAt>>;

/** Invalidate a side if the browser changes while its fonts or pictures arrive. */
async function readSide(project: string, side: string, draw: () => Promise<Seen>): Promise<Seen> {
  const key = drawingKey(project, side);
  const hash = recalled(key);
  if (hash) return { reason: null, hash };
  const seen = await draw();
  if (seen.reason === null && key === drawingKey(project, side)) remember(key, seen.hash);
  return seen;
}

/** One drawing of both versions, kept when both were read. */
async function compareAt(project: string, [before, after]: [Page, Page], drawing: Drawing) {
  // Allocate a sandbox only after a cache miss.
  const was = () => readSide(project, drawing.was, () => lookAt(frameOf(0, drawing), before, drawing));
  const is = () => readSide(project, drawing.now, () => lookAt(frameOf(1, drawing), after, drawing));
  const [a, b] = workers() === 1 ? [await was(), await is()] : await Promise.all([was(), is()]);
  // A state that does not load in either is the same nothing.
  const loads = a.reason === null && b.reason === null;
  say(project, drawing.name, loads ? a.hash === b.hash : a.reason === b.reason);
}

/** Every size of a unit at once: they are drawn in frames of their own. */
async function compare({ project, unit }: Job) {
  const pages = [unit.from, unit.to].map(({ design, screen, state }) =>
    drawingOf(design, { screen, state, profile: unit.profile, skin: unit.skin }),
  ) as [Page, Page];
  const left = unit.drawings.filter((d) => answerOf(project, d.name) === undefined);
  const done = await Promise.allSettled(left.map((drawing) => compareAt(project, pages, drawing)));
  const failed = done.find((d) => d.status === 'rejected');
  if (failed) throw failed.reason;
}

const giveUpOn = ({ unit }: Job) => {
  for (const { name } of unit.drawings) unread.add(name);
};

let failures = 0;
/** Counted up whenever the tab is hidden: a page drawn across that may answer late, and is asked again. */
let hidden = 0;
document.addEventListener('visibilitychange', () => (hidden += document.visibilityState === 'hidden' ? 1 : 0));

async function attempt(job: Job) {
  const before = hidden;
  try {
    await compare(job);
    failures = 0;
  } catch {
    close();
    if (hidden !== before) return;
    giveUpOn(job);
    failures += 1;
    if (failures < GIVE_UP) return;
    queue.forEach(giveUpOn);
    failures = 0;
  }
}

async function pump() {
  if (going) return;
  going = true;
  clearTimeout(closing);
  // Each draw already yields to the browser. Request idle time per burst instead of per skin.
  let yieldAt = 0;
  for (;;) {
    if (performance.now() >= yieldAt) {
      await idle();
      yieldAt = performance.now() + 40;
    }
    await quiet();
    while (at < queue.length && !wanted(queue[at] as Job)) at += 1;
    const job = queue[at];
    if (!job) break;
    await attempt(job);
    tellSoon();
  }
  going = false;
  // The last is said at once.
  if (telling !== undefined) tell();
  closing = setTimeout(close, IDLE_MS);
}

/** Who asks: the variants on view, or the design's Changed. Variants are on view, so go first. */
export type Asker = 'variants' | 'design';
const asked: Record<Asker, Job[]> = { variants: [], design: [] };

/** What is to be found out now, in this order; what the same asker asked before and is not here is
    dropped. */
export function compareAll(jobs: Job[], asker: Asker) {
  asked[asker] = jobs;
  const seen = new Set<string>();
  queue = [...asked.variants, ...asked.design].filter((job) => {
    const name = job.unit.drawings[0]?.name ?? '';
    if (seen.has(name)) return false;
    seen.add(name);
    return true;
  });
  at = 0;
  if (queue.some(wanted)) void pump();
}
