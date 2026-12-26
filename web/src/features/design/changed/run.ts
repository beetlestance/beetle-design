/* Draws what is not known yet, one pair at a time in idle moments while the tab is looked at and
   the reader is still (../quiet.ts): the earlier version in one hidden frame and the later in another. What is found is kept (../results.ts),
   so no version pair is drawn twice. */
import { thisBrowser } from '../../../app/browser.js';
import { drawingOf } from '../model.js';
import { quiet } from '../quiet.js';
import { isKnown, keep, keptUnder, sendWaiting } from '../results.js';
import { background, count, yieldWork } from '../background.js';
import { coordinated, drawingKey, recalled, remember } from './fingerprints.js';
import { Eyes } from './eyes.js';
import type { Drawing, Plan, Unit } from './plan.js';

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
  let pending = false;
  let failed = false;
  for (const unit of units) {
    for (const { name } of unit.drawings) {
      const answer = answerOf(project, name);
      if (answer === false) return false;
      if (answer === true) continue;
      if (unread.has(name)) failed = true;
      else pending = true;
    }
  }
  if (pending) return undefined;
  return failed ? null : true;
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
  priority: number;
  /** Every unit of the same state: one difference settles it. */
  state: readonly Unit[];
}

interface Step {
  job: Job;
  drawing: Drawing;
}

// Resizing a sandbox waits for a browser layout. Keep the viewport steady
// across nearby states, without delaying progress until the last screen.
const BATCH_STATES = 16;
function* steps(jobs: Job[]): Generator<Step> {
  const states = new Set<Job['state']>();
  const sizes = new Map<string, Step[]>();
  let priority: number | undefined;
  for (const job of jobs) {
    if (job.priority !== priority || (states.size >= BATCH_STATES && !states.has(job.state))) {
      for (const group of sizes.values()) yield* group;
      sizes.clear();
      states.clear();
    }
    priority = job.priority;
    states.add(job.state);
    for (const drawing of job.unit.drawings) {
      const { width, height } = drawing.viewport;
      const size = width + 'x' + height;
      const group = sizes.get(size) ?? [];
      group.push({ job, drawing });
      sizes.set(size, group);
    }
  }
  for (const group of sizes.values()) yield* group;
}

let pending = steps([]);
let current: Step | undefined;
let going = false;
let active: { id: string; abort: AbortController } | undefined;
const identity = ({ project, unit }: Job) => JSON.stringify([project, unit.drawings[0]?.name]);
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

const wanted = ({ job: { project, state }, drawing: { name } }: Step) =>
  isKnown(project, name) && open(project, name) && sameState(project, state) === undefined;

const say = (project: string, name: string, same: boolean) =>
  keep(project, name, { browser: thisBrowser, result: { same } });

type Page = ReturnType<typeof drawingOf>;

/** The reason a page does not load, or what is seen of it at a size. */
async function lookAt(frame: Eyes, page: Page, { viewport }: Drawing) {
  const size = { width: viewport.width, height: viewport.height };
  // A tab in the background lays out late, and a drawing competes with the reader.
  const reason = page.ok ? await frame.load(page.payload, size) : page.reason;
  return reason === null ? { reason, hash: await frame.see(size) } : { reason, hash: '' };
}

async function readSide(project: string, side: string, page: Page, drawing: Drawing, signal: AbortSignal) {
  const key = drawingKey(project, side);
  const hash = recalled(key);
  if (hash) {
    count('drawing hit');
    return { reason: null, hash };
  }
  const valid = () => key === drawingKey(project, side);
  const seen = await coordinated(key, signal, valid, () =>
    background(
      'compare',
      Eyes,
      async (frame) => {
        const start = performance.now();
        const answer = await lookAt(frame, page, drawing);
        count('drawing read', performance.now() - start);
        return answer;
      },
      signal,
    ),
  );
  if (seen.reason === null && valid()) remember(key, seen.hash);
  return seen;
}

// When the runtime omits state, only the opening target distinguishes two
// states of this same screen. Keep the server verdict names state-specific.
function sideOf(unit: Unit, drawing: Drawing, page: Page, side: 'before' | 'after') {
  const original = side === 'before' ? drawing.was : drawing.now;
  if (!page.ok || page.payload.state !== undefined) return original;
  const { open, screenPath } = page.payload;
  return JSON.stringify(['shared', unit.hashes[side], screenPath, open, unit.profile, unit.skin, drawing.viewport.id]);
}

// Stop at the first difference. Never leave sibling draws running after a failed attempt.
async function compare({ job: { project, unit }, drawing }: Step, signal: AbortSignal) {
  const [before, after] = [unit.from, unit.to].map(({ design, screen, state }) =>
    drawingOf(design, { screen, state, profile: unit.profile, skin: unit.skin }),
  ) as [Page, Page];
  const [a, b] = await Promise.all([
    readSide(project, sideOf(unit, drawing, before, 'before'), before, drawing, signal),
    readSide(project, sideOf(unit, drawing, after, 'after'), after, drawing, signal),
  ]);
  signal.throwIfAborted();
  const same = a.reason === null && b.reason === null ? a.hash === b.hash : a.reason === b.reason;
  say(project, drawing.name, same);
}

const giveUpOn = ({ unit }: Job) => {
  for (const { name } of unit.drawings) unread.add(name);
};

let failures = 0;
/** Counted up whenever the tab is hidden: a page drawn across that may answer late, and is asked again. */
let hidden = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hidden++;
    active?.abort.abort();
  }
});

async function attempt(step: Step) {
  const { job } = step;
  const before = hidden;
  const abort = new AbortController();
  active = { id: identity(job), abort };
  try {
    await compare(step, abort.signal);
    failures = 0;
  } catch {
    if (abort.signal.aborted) return;
    abort.abort();
    if (hidden !== before) return;
    giveUpOn(job);
    failures += 1;
    if (failures < GIVE_UP) return;
    asked.variants.forEach(giveUpOn);
    asked.design.forEach(giveUpOn);
    failures = 0;
  } finally {
    active = undefined;
  }
}

async function pump() {
  if (going) return;
  going = true;

  // Yield even when a large run consists entirely of cache hits.
  let yieldAt = 0;
  for (;;) {
    if (performance.now() >= yieldAt) {
      await yieldWork();
      yieldAt = performance.now() + 5;
    }
    await quiet();
    // Recheck each drawing after every await. A sibling may already
    // have settled the state, or the selected draft may have changed.
    current ??= pending.next().value;
    if (!current) break;
    if (!wanted(current)) {
      current = undefined;
      continue;
    }
    const { job } = current;
    await attempt(current);
    tellSoon();
    // The state on view is waited for: its approval carries once the installation has these.
    if (job.priority < 0 && sameState(job.project, job.state) !== undefined) sendWaiting();
  }
  going = false;
  // The last is said, and sent, at once.
  if (telling !== undefined) tell();
  sendWaiting();
}

/** Who asks: the variants on view, or the design's Changed. Variants are on view, so go first. */
export type Asker = 'variants' | 'design';
const asked: Record<Asker, Job[]> = { variants: [], design: [] };

/** What is to be found out now, in this order; what the same asker asked before and is not here is
    dropped. */
export function compareAll(jobs: Job[], asker: Asker) {
  asked[asker] = jobs;
  const seen = new Set<string>();
  function unique(job: Job) {
    const name = identity(job);
    if (seen.has(name)) return false;
    seen.add(name);
    return true;
  }
  const variants = asked.variants.filter(unique);
  const design = asked.design.filter(unique);
  if (active && !seen.has(active.id)) active.abort.abort();
  current = undefined;
  pending = ordered(variants, design);
  if (seen.size) void pump();
}

function* ordered(variants: Job[], design: Job[]) {
  yield* steps(variants);
  yield* steps(design);
}
