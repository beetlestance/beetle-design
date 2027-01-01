import { setImmediate } from 'node:timers/promises';
import { keepVersion, preparePreview, reusePreview } from './preview.js';
import { each, openLanes, sharing } from './lanes.js';
import { design } from './inputs.js';
import { checkDesignDiffersResponse, type DesignResults } from '@beetle-design/contracts';
import type { Channel } from '@beetle-design/contracts/render';
import { planOf, type Unit } from '../../web/renderer.js';
import { sideOf, sortScreen, type Side, type Step } from './by-source.js';
import { DrawingFailed } from './chrome.js';
import { clocked, count, timed } from './meter.js';
import { equivalent } from './images.js';
import { digest } from './digest.js';
import { openFirst } from './open-screens.js';
import { surface, type Open, type Session } from './surface.js';
function planned(value: unknown) {
  if (!Array.isArray(value) || value.length !== 4) throw new Error('Invalid job');
  const changes = checkDesignDiffersResponse(value[2]);
  if (!changes.ok) throw new Error('Invalid screens');
  const now = design(value[1]);
  // Its checks come next, and read the same version.
  keepVersion(String(value[3]), now);
  return planOf(now, design(value[0]), changes.value.screens);
}
/** What the job was asked for. A state that differs without a drawing is not among them. */
function counted({ screens }: ReturnType<typeof planOf>) {
  for (const { states } of screens.values())
    for (const groups of states.values()) {
      count('states');
      for (const unit of groups.flat()) count('drawings', unit.drawings.length);
    }
}
/** In the order they are drawn: a screen somebody has open first, looked for anew before each. */
function* batches(project: string, screens: Map<string, Step[]>) {
  let steps: Step[] = [];
  for (const [, left] of openFirst(project, screens, ([id]) => id))
    for (const step of left)
      if (steps.push(step) === 128) {
        yield steps;
        steps = [];
      }
  if (steps.length) yield steps;
}

async function image(session: Session, { at, payload, inputs }: ReturnType<typeof sideOf>, side: Side) {
  session.signal.throwIfAborted();
  return surface(session, payload, at.viewport, side, inputs);
}

/** Whether a state looks the same in both versions, and if so whether what changed in it is hidden.
    A state already known to hide a change is not asked again. */
async function verdict(use: ReturnType<typeof sharing>, step: Step, asks: boolean) {
  const from = sideOf(step, 'from');
  const to = sideOf(step, 'to');
  return use((session) =>
    // One page draws both, the version's own last: it still shows if its picture is asked for. Most
    // differ by what was read alone. Their pictures are taken with their checks, on one drawing.
    session.exclusive(async () => {
      const before = await image(session, from, 'from');
      // Drawn once for a version, and held against every later one: pixels may be asked for each time.
      if (before.fresh) await before.pixels();
      const after = await image(session, to, 'to');
      const same = await equivalent(before, after);
      if (session.images.available(after.id)) await preparePreview(session, to.at, after);
      reusePreview(session, from.at, from.inputs);
      if (!same) return { same };
      // The later version is still on the page; the earlier one is drawn for this only the first time.
      const hidden = asks && (await after.styles()) !== (await before.styles());
      return hidden ? { same, hidden } : { same };
    }),
  );
}

type Answers = DesignResults['results'];
/** One drawing of each state before the second of any: most often the first settles it, and drawn side
    by side they would all be drawn. */
function byTurns(steps: Step[]) {
  const drawn = new Map<Unit[], number>();
  return [...steps]
    .sort((a, b) => a.drawing.viewport.width - b.drawing.viewport.width)
    .map((step) => {
      const turn = drawn.get(step.group) ?? 0;
      drawn.set(step.group, turn + 1);
      return { step, turn };
    })
    .sort((a, b) => a.turn - b.turn)
    .map(({ step }) => step);
}
function reader(use: ReturnType<typeof sharing>, signal: AbortSignal) {
  let failures = 0;
  return async (step: Step, asks: boolean) => {
    try {
      const answer = await verdict(use, step, asks);
      failures = 0;
      count(answer.same ? 'same' : 'different');
      if (answer.hidden) count('hidden');
      return answer;
    } catch (error) {
      signal.throwIfAborted();
      // No result for a state that does not load. Its other drawings would fail too, one page
      // each, so they are left out; every other state can still finish.
      count(error instanceof DrawingFailed ? 'notLoading' : 'failed');
      if (error instanceof DrawingFailed) return { same: undefined };
      if (++failures >= 3) throw error;
      return undefined;
    }
  };
}

/** Sends results a batch at a time. */
function telling(wire: Channel) {
  let results: Answers = [];
  let last = Date.now();
  const flush = async () => {
    const batch = results;
    results = [];
    last = Date.now();
    if (batch.length) await timed('backend', () => wire.send({ results: batch }));
  };
  return {
    flush,
    async tell(result: Answers[number]) {
      results.push(result);
      if (results.length >= 40 || Date.now() - last >= 2000) await flush();
    },
  };
}

/** Every screen sorted by what its drawings read, before anything is drawn: what the page lists while
    the rest goes on. */
async function sorted(wire: Channel, screens: ReturnType<typeof planOf>['screens'], job: Sorting) {
  const drawn = new Map<string, Step[]>();
  const same: Step[] = [];
  for (const [id, plan] of openFirst(job.project, screens, ([screen]) => screen)) {
    const found = await sortScreen(wire, plan, job);
    await job.flush();
    if (found.drawn.length) drawn.set(id, found.drawn);
    same.push(...found.same);
  }
  return { drawn, same };
}
type Sorting = Parameters<typeof sortScreen>[2] & { project: string; flush: () => Promise<void> };

/** Gives the version the pictures of the earlier one where a state reads the same. */
async function keepPictures(session: Session, steps: Step[]) {
  for (const step of steps) {
    await setImmediate();
    session.signal.throwIfAborted();
    const { at, inputs } = sideOf(step, 'to');
    reusePreview(session, at, inputs);
  }
}

export async function compare(wire: Channel, open: Open, value: unknown) {
  const project = String((value as unknown[])[3]);
  const plan = clocked('plan', () => planned(value));
  counted(plan);
  const sessions = await openLanes(open);
  const [session] = sessions as [Session];
  const browser = 'worker/' + digest(session.setup).slice(0, 40);
  const read = reader(sharing(sessions), session.signal);
  // States that need no more drawings: known to differ, or not loading.
  const settled = new Set<Unit[]>();
  const hidden = new Set<Unit[]>();
  const { flush, tell: send } = telling(wire);
  const tell = (name: string, result: object) => send({ name, browser, result } as Answers[number]);
  const { drawn, same } = await sorted(wire, plan.screens, { project, tell, hidden, flush });
  for (const steps of batches(project, drawn)) {
    await each(byTurns(steps), sessions.length, async (step) => {
      // Let a request that came meanwhile have its turn.
      await setImmediate();
      if (settled.has(step.group)) return count('drawingsSkipped');
      const answer = await read(step, !hidden.has(step.group));
      if (!answer) return;
      if (!answer.same) settled.add(step.group);
      if ('hidden' in answer) hidden.add(step.group);
      if (answer.same !== undefined) await tell(step.drawing.name, answer);
    });
    await flush();
  }
  await keepPictures(session, same);
  await wire.send('done');
}
