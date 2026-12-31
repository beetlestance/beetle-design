import { setImmediate } from 'node:timers/promises';
import { keepVersion, preparePreview, reusePreview, type Target } from './preview.js';
import { each, openLanes, sharing } from './lanes.js';
import { design } from './inputs.js';
import { checkDesignDiffersResponse, checkDesignResults, type DesignResults } from '@beetle-design/contracts';
import type { Channel } from '@beetle-design/contracts/render';
import { drawingOf, planOf, type Drawing, type Unit } from '../../web/renderer.js';
import { DrawingFailed } from './chrome.js';
import { clocked, count, timed } from './meter.js';
import { equivalent } from './images.js';
import { digest } from './digest.js';
import { openFirst } from './open-screens.js';
import { surface, surfaceKey, type Open, type Session } from './surface.js';
type Step = { unit: Unit; drawing: Drawing; group: Unit[] };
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
function* batches(value: unknown, project: string) {
  const plan = clocked('plan', () => planned(value));
  counted(plan);
  let steps: Step[] = [];
  for (const [, screen] of openFirst(project, plan.screens, ([id]) => id))
    for (const groups of screen.states.values()) {
      for (const group of groups)
        for (const unit of group)
          for (const drawing of unit.drawings) {
            steps.push({ unit, drawing, group });
            if (steps.length === 128) {
              yield steps;
              steps = [];
            }
          }
    }
  if (steps.length) yield steps;
}

type Side = 'from' | 'to';
/** One side of a step: what its page is drawn from, and the name of that. */
function sideOf({ unit, drawing: { viewport } }: Step, side: Side) {
  const { profile, skin } = unit;
  const at: Target = { ...unit[side], profile, skin, viewport };
  return clocked('payload', () => {
    const page = drawingOf(at.design, at);
    if (!page.ok) throw new DrawingFailed('Invalid page');
    return { at, payload: page.payload, inputs: surfaceKey(page.payload, viewport, at) };
  });
}

async function image(session: Session, { at, payload, inputs }: ReturnType<typeof sideOf>, side: Side) {
  session.signal.throwIfAborted();
  return surface(session, payload, at.viewport, side, inputs);
}

/** Whether a state looks the same in both versions. Where nothing its drawing reads has changed,
    nothing is drawn. */
async function verdict(use: ReturnType<typeof sharing>, step: Step) {
  const from = sideOf(step, 'from');
  const to = sideOf(step, 'to');
  return use(async (session) => {
    if (from.inputs === to.inputs) {
      count('sameInputs');
      reusePreview(session, to.at, to.inputs);
      return true;
    }
    // One page draws both, the version's own last: it still shows if its picture is asked for. Most
    // differ by what was read alone. Their pictures are taken with their checks, on one drawing.
    return session.exclusive(async () => {
      const before = await image(session, from, 'from');
      // Drawn once for a version, and held against every later one: pixels may be asked for each time.
      if (before.fresh) await before.pixels();
      const after = await image(session, to, 'to');
      const same = await equivalent(before, after);
      if (session.images.available(after.id)) await preparePreview(session, to.at, after);
      reusePreview(session, from.at, from.inputs);
      return same;
    });
  });
}

type Answers = DesignResults['results'];
async function known(wire: Channel, steps: Step[]) {
  const found = await timed('backend', async () => {
    await wire.send({ names: steps.map((s) => s.drawing.name) });
    return checkDesignResults(await wire.read());
  });
  if (!found.ok) throw new Error('Invalid answers');
  return new Map(found.value.results.map((r) => [r.name, 'same' in r.result && r.result.same]));
}

function missing(steps: Step[], existing: Map<string, boolean>, settled: Set<Unit[]>) {
  for (const { group, drawing } of steps) if (existing.get(drawing.name) === false) settled.add(group);
  // One drawing of each state before the second of any: most often the first settles it, and drawn side
  // by side they would all be drawn.
  const drawn = new Map<Unit[], number>();
  const left = steps
    .filter(({ drawing }) => !existing.has(drawing.name))
    .sort((a, b) => a.drawing.viewport.width - b.drawing.viewport.width)
    .map((step) => {
      const turn = drawn.get(step.group) ?? 0;
      drawn.set(step.group, turn + 1);
      return { step, turn };
    });
  return left.sort((a, b) => a.turn - b.turn).map(({ step }) => step);
}
function reader(use: ReturnType<typeof sharing>, signal: AbortSignal) {
  let failures = 0;
  return async (step: Step) => {
    try {
      const same = await verdict(use, step);
      failures = 0;
      count(same ? 'same' : 'different');
      return { same };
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

async function start(open: Open) {
  const sessions = await openLanes(open);
  const [{ setup, signal }] = sessions as [Session];
  return {
    width: sessions.length,
    browser: 'worker/' + digest(setup).slice(0, 40),
    read: reader(sharing(sessions), signal),
  };
}

export async function compare(wire: Channel, open: Open, value: unknown) {
  // States that need no more drawings: known to differ, or not loading.
  const settled = new Set<Unit[]>();
  const { flush, tell } = telling(wire);
  let started: Awaited<ReturnType<typeof start>> | undefined;
  for (const steps of batches(value, String((value as unknown[])[3]))) {
    const existing = await known(wire, steps);
    count('drawingsKnown', existing.size);
    const left = missing(steps, existing, settled);
    if (!left.length) continue;
    const { width, browser, read } = (started ??= await start(open));
    await each(left, width, async (step) => {
      // Let a request that came meanwhile have its turn: most steps may draw nothing.
      await setImmediate();
      if (settled.has(step.group)) return count('drawingsSkipped');
      const answer = await read(step);
      if (!answer) return;
      const { same } = answer;
      if (!same) settled.add(step.group);
      if (same !== undefined) await tell({ name: step.drawing.name, browser, result: { same } });
    });
    await flush();
  }
  await wire.send('done');
}
