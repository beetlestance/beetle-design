import {
  checkDesignFilesResponse,
  checkDesignDiffersResponse,
  checkDesignResults,
  type DesignResults,
} from '@beetle-design/contracts';
import type { Channel } from '@beetle-design/contracts/render';
import { drawingOf, parseDesign, planOf, type Drawing, type Unit } from '../../web/renderer.js';
import { type archive, digest, equivalent } from './images.js';
import type { chrome } from './chrome.js';

type Step = { unit: Unit; drawing: Drawing; group: Unit[] };
type Session = {
  browser: Awaited<ReturnType<typeof chrome>>;
  setup: string;
  images: ReturnType<typeof archive>;
  signal: AbortSignal;
};

function design(value: unknown) {
  const files = checkDesignFilesResponse(value);
  if (!files.ok) throw new Error('Invalid version');
  const result = parseDesign(files.value);
  if (!result.ok) throw new Error('Invalid design');
  return result.design;
}

function planned(value: unknown) {
  if (!Array.isArray(value) || value.length !== 4) throw new Error('Invalid job');
  const changes = checkDesignDiffersResponse(value[2]);
  if (!changes.ok) throw new Error('Invalid screens');
  return planOf(design(value[1]), design(value[0]), changes.value.screens);
}
function* batches(value: unknown) {
  const plan = planned(value);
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

function image(session: Session, { unit, drawing }: Step, side: 'from' | 'to', previous?: string) {
  session.signal.throwIfAborted();
  const { design, screen, state } = unit[side];
  const page = drawingOf(design, { screen, state, profile: unit.profile, skin: unit.skin });
  if (!page.ok) throw new Error('Invalid page');
  const { width, height } = drawing.viewport;
  const key = JSON.stringify([
    width,
    height,
    Object.entries(page.payload).map(([name, value]) => [name, inputHash(value)]),
  ]);
  const draw = () => session.browser.draw(side, page.payload, { width, height });
  return session.images(key, session.setup, draw, session.browser.capture, previous);
}

// Reuse identical frame inputs, including across different screen hashes.
// Keep every CSS rule, opening target, state selector, component and fixture.
// The large dictionaries are immutable and shared across a version's pages.
const hashes = new WeakMap<object, string>();
function inputHash(value: unknown) {
  if (value === null || typeof value !== 'object') return digest(JSON.stringify(value));
  const hash = hashes.get(value) ?? digest(JSON.stringify(value));
  hashes.set(value, hash);
  return hash;
}

type Answers = DesignResults['results'];
async function known(wire: Channel, steps: Step[]) {
  await wire.send({ names: steps.map((s) => s.drawing.name) });
  const found = checkDesignResults(await wire.read());
  if (!found.ok) throw new Error('Invalid answers');
  return new Map(found.value.results.map((r) => [r.name, 'same' in r.result && r.result.same]));
}

function missing(steps: Step[], existing: Map<string, boolean>, different: Set<Unit[]>) {
  for (const { group, drawing } of steps) if (existing.get(drawing.name) === false) different.add(group);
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
      const same = await equivalent(before, after);
      failures = 0;
      return same;
    } catch (error) {
      session.signal.throwIfAborted();
      if (++failures >= 3) throw error;
      // No result for an incomplete drawing. Other states can still finish.
      return undefined;
    }
  };
}
export async function compare(wire: Channel, open: () => Promise<Session>, value: unknown) {
  const read = reader();
  const different = new Set<Unit[]>();
  let session: Session | undefined;
  let results: Answers = [];
  const flush = async () => {
    if (!results.length) return;
    await wire.send({ results });
    results = [];
  };
  let last = Date.now();
  const due = () => results.length >= 100 || Date.now() - last >= 2000;
  for (const steps of batches(value)) {
    const existing = await known(wire, steps);
    for (const step of missing(steps, existing, different)) {
      const {
        group,
        drawing: { name },
      } = step;
      if (different.has(group)) continue;
      session ??= await open();
      const browser = 'worker/' + digest(session.setup).slice(0, 40);
      const same = await read(session, step);
      if (same === false) different.add(group);
      if (same !== undefined) results.push({ name, browser, result: { same } });
      if (due()) {
        await flush();
        last = Date.now();
      }
    }
    await flush();
  }
  await wire.send('done');
}
