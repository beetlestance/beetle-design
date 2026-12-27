import { design } from './inputs.js';
import { checkDesignDiffersResponse, checkDesignResults, type DesignResults } from '@beetle-design/contracts';
import type { Channel } from '@beetle-design/contracts/render';
import { drawingOf, planOf, type Drawing, type Unit } from '../../web/renderer.js';
import { together } from './analysis.js';
import { DrawingFailed } from './chrome.js';
import { clocked, count, timed } from './meter.js';
import { digest, equivalent } from './images.js';
import { address, surface, type Session } from './surface.js';
type Step = { unit: Unit; drawing: Drawing; group: Unit[] };
function planned(value: unknown) {
  if (!Array.isArray(value) || value.length !== 4) throw new Error('Invalid job');
  const changes = checkDesignDiffersResponse(value[2]);
  if (!changes.ok) throw new Error('Invalid screens');
  return planOf(design(value[1]), design(value[0]), changes.value.screens);
}
/** What the job was asked for. A state that differs without a drawing is not among them. */
function counted({ screens }: ReturnType<typeof planOf>) {
  for (const { states } of screens.values())
    for (const groups of states.values()) {
      count('states');
      for (const unit of groups.flat()) count('drawings', unit.drawings.length);
    }
}
function* batches(value: unknown) {
  const plan = clocked('plan', () => planned(value));
  counted(plan);
  let steps: Step[] = [];
  for (const screen of plan.screens.values())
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

async function image(session: Session, { unit, drawing }: Step, side: 'from' | 'to', previous?: string) {
  session.signal.throwIfAborted();
  const { design, screen, state } = unit[side];
  const page = clocked('payload', () => drawingOf(design, { screen, state, profile: unit.profile, skin: unit.skin }));
  if (!page.ok) throw new Error('Invalid page');
  const image = await surface(session, page.payload, drawing.viewport, side, previous);
  const key = address(session, design.versionId, {
    screen: screen.id,
    state: state.id,
    profile: unit.profile,
    skin: unit.skin,
    viewport: drawing.viewport.id,
  });
  session.images.remember(key, image.id);
  return image;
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
  return steps
    .filter(({ drawing }) => !existing.has(drawing.name))
    .sort((a, b) => a.drawing.viewport.width - b.drawing.viewport.width);
}
function reader() {
  let failures = 0;
  return async (session: Session, step: Step) => {
    try {
      const before = await image(session, step, 'from');
      const after = await image(session, step, 'to', before.hash);
      const oldWasFresh = before.fresh;
      const same = await equivalent(before, after);
      // Hydrating an old hash-only hit can put the old version back on screen.
      const current = after.fresh && (oldWasFresh || !before.fresh);
      const checks = current
        ? await together(session, step.unit, step.drawing).catch(() => {
            session.signal.throwIfAborted();
            console.warn('Check deferred until the missing results pass');
            count('checksDeferred');
            return undefined;
          })
        : undefined;
      failures = 0;
      count(same ? 'same' : 'different');
      if (checks) count('checked');
      return { same, checks };
    } catch (error) {
      session.signal.throwIfAborted();
      // No result for a state that does not load. Its other drawings would fail too, one browser
      // each, so they are left out; every other state can still finish.
      count(error instanceof DrawingFailed ? 'notLoading' : 'failed');
      if (error instanceof DrawingFailed) return { same: undefined, checks: undefined };
      if (++failures >= 3) throw error;
      return undefined;
    }
  };
}
export async function compare(wire: Channel, open: () => Promise<Session>, value: unknown) {
  const read = reader();
  // States that need no more drawings: known to differ, or not loading.
  const settled = new Set<Unit[]>();
  let session: Session | undefined;
  let results: Answers = [];
  let analyses: Answers = [];
  const flush = async () => {
    if (!results.length) return;
    await timed('backend', () => wire.send({ results }));
    results = [];
    if (analyses.length) {
      await timed('backend', () => wire.send({ analysis: { results: analyses } }));
      analyses = [];
    }
  };
  const drawn = new Set<string>();
  const drawing = ({ place }: Unit) => {
    if (!drawn.has(place)) count('statesDrawn');
    drawn.add(place);
  };
  let last = Date.now();
  const due = () => results.length >= 40 || Date.now() - last >= 2000;
  const skipped = (group: Unit[]) => {
    if (settled.has(group)) count('drawingsSkipped');
    return settled.has(group);
  };
  for (const steps of batches(value)) {
    const existing = await known(wire, steps);
    count('drawingsKnown', existing.size);
    for (const step of missing(steps, existing, settled)) {
      const {
        group,
        drawing: { name },
      } = step;
      if (skipped(group)) continue;
      session ??= await open();
      const browser = 'worker/' + digest(session.setup).slice(0, 40);
      const current = session;
      drawing(step.unit);
      const answer = await current.exclusive(() => read(current, step));
      if (!answer) continue;
      const { same, checks } = answer;
      if (checks) analyses.push(...checks.results);
      if (!same) settled.add(group);
      if (same === undefined) continue;
      results.push({ name, browser, result: { same } });
      if (due()) {
        await flush();
        last = Date.now();
      }
    }
    await flush();
  }
  await wire.send('done');
}
