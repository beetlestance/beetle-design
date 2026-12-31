/** Run missing Checks and Styles in use after comparisons finish. */
import type { Channel } from '@beetle-design/contracts/render';
import type { DesignResults } from '@beetle-design/contracts';
import { isBoard, loadName, type Unit } from '../../web/renderer.js';
import { measure, checkNames, withParts } from './analysis.js';
import { version, drawPreview, reusePreview, type Target } from './preview.js';
import { count, timed } from './meter.js';
import { each, openLanes, sharing } from './lanes.js';
import { openFirst, openness } from './open-screens.js';
import type { Open, Session } from './surface.js';

type Group = Pick<Unit['to'], 'design' | 'screen'> & { profile: string };
type Job = { names: string[]; at: Target; colourOnly: boolean; load: string };
type Results = DesignResults['results'];

/** Batches at work at once, of a screen each where they can be, so that no page waits for a small one's
    last check. */
const GROUPS = 4;
/** Checks whose names are asked for together. */
const ASKED = 40;

function* checks(session: Session, { design, screen, profile }: Group): Generator<Job> {
  const { skins, viewports } = design.file;
  const wide = viewports.reduce((a, b) => (b.width > a.width ? b : a));
  for (const viewport of viewports)
    for (const skin of skins) {
      const colourOnly = skin !== skins[0];
      for (const state of screen.states) {
        const at = { design, screen, state, profile, skin: skin.id, viewport };
        // Matrix also needs narrow views of secondary themes, even though
        // the colour check only runs at the widest viewport.
        if (colourOnly && viewport !== wide) {
          reusePreview(session, at);
          continue;
        }
        yield {
          at,
          colourOnly,
          names: checkNames(at, colourOnly),
          load: loadName(design, at),
        };
      }
    }
}

function* inBatches(jobs: Iterable<Job>) {
  let batch: Job[] = [];
  for (const job of jobs) {
    batch.push(job);
    if (batch.length < ASKED) continue;
    yield batch;
    batch = [];
  }
  if (batch.length) yield batch;
}

/** What is said to the backend: one question at a time, and results a batch at a time. */
function speaking(wire: Channel) {
  let results: Results = [];
  let sent = Date.now();
  let asking: Promise<unknown> = Promise.resolve();
  const flush = async () => {
    const batch = results;
    results = [];
    sent = Date.now();
    if (batch.length) await timed('backend', () => wire.send({ results: batch }));
  };
  const question = async (names: string[]) => {
    await wire.send({ names });
    const entries = await wire.read();
    if (!Array.isArray(entries)) throw new Error('Invalid answers');
    return new Map<string, boolean>(entries);
  };
  return {
    flush,
    ask(names: string[]) {
      const answer = asking.then(() => timed('backend', () => question(names)));
      asking = answer.catch(() => undefined);
      return answer;
    },
    async tell(more: Results) {
      results.push(...more);
      if (results.length >= ASKED || Date.now() - sent >= 2000) await flush();
    },
    /** Nothing else may be said for long, and the backend gives up a silent worker. */
    async beat() {
      if (Date.now() - sent < 20_000) return;
      sent = Date.now();
      await wire.send({ results: [] });
    },
  };
}

interface Sweep {
  /** Reads the components' pages, and links pictures. */
  reader: Session;
  lane: ReturnType<typeof sharing>;
  width: number;
  backend: ReturnType<typeof speaking>;
}

/** Whether a check is still to be made: an answer is missing, and its state is not known not to load. */
function wanted(session: Session, { load, names, at }: Job, known: Map<string, boolean>) {
  count('checks');
  const loads = known.get(load) !== false;
  const missing = !known.has(load) || names.some((n) => !known.has(n));
  if (!loads) count('notLoading');
  else if (!missing) {
    count('checksKnown');
    reusePreview(session, at);
  }
  return loads && missing;
}

async function checked({ lane, backend }: Sweep, { at, colourOnly, load }: Job, known: Map<string, boolean>) {
  // Another size of a state found not to load meanwhile.
  if (known.get(load) === false) return;
  const answer = await lane((session) =>
    // Only a screen's drawing is a side of a comparison.
    session.exclusive(() => measure(session, at, colourOnly, !isBoard(at.screen.id))),
  );
  count('checked');
  // That it loads is said once, by the first of its checks to end.
  const told = known.has(load);
  for (const { name, result } of answer.results) if (name === load) known.set(load, 'loads' in result && result.loads);
  await backend.tell(answer.results.filter((r) => r.name !== load || !told));
}

async function complete(sweeping: Sweep, jobs: Job[]) {
  const { reader, backend, width } = sweeping;
  const known = await backend.ask([...new Set(jobs.flatMap((j) => [j.load, ...j.names]))]);
  const again: Job[] = [];
  const attempt = (failed: (job: Job) => void) => async (job: Job) => {
    try {
      await checked(sweeping, job, known);
    } catch {
      reader.signal.throwIfAborted();
      failed(job);
    }
  };
  const pending = jobs.filter((job) => wanted(reader, job, known));
  await each(
    pending,
    width,
    attempt((job) => again.push(job)),
  );
  // One that failed beside others is tried once more by itself.
  await each(
    again,
    1,
    attempt(() => {
      count('failed');
      console.warn('Check incomplete. A later request can retry it.');
    }),
  );
}

/** Some of the checks, a batch at a time. */
interface Line {
  /** Without one it is of every screen. */
  screen?: string;
  batches: Iterator<Job[]>;
  /** Its batches at work. */
  going: number;
}

/** What goes first: a screen someone has open, then the line of every screen, then screens in their
    order, those with nothing at work before those with. */
const rank = (project: string, { screen, going }: Line) => {
  if (screen === undefined) return 1;
  return openness(project, screen) || (going > 0 ? -1 : 0);
};

/** The next batch, chosen when one is wanted: a screen may be opened while the pass goes on. */
function* inTurn(project: string, lines: Line[]): Generator<{ line: Line; jobs: Job[] }> {
  while (lines.length > 0) {
    const ranks = lines.map((line) => rank(project, line));
    const at = ranks.indexOf(Math.max(...ranks));
    const line = lines[at] as Line;
    const next = line.batches.next();
    if (next.done) lines.splice(at, 1);
    else yield { line, jobs: next.value };
  }
}

async function completeBatch(sweeping: Sweep, { line, jobs }: { line: Line; jobs: Job[] }) {
  line.going += 1;
  await complete(sweeping, jobs);
  line.going -= 1;
  await sweeping.backend.beat();
}

function* places(design: Target['design'], project: string): Generator<Target> {
  const { skins, viewports } = design.file;
  for (const screen of openFirst(project, design.screens, (s) => s.id))
    for (const profile of screen.profiles)
      for (const viewport of viewports)
        for (const { id: skin } of skins)
          for (const state of screen.states) yield { design, screen, state, profile, skin, viewport };
}

export async function sweep(wire: Channel, open: Open, job: unknown[]) {
  const project = String(job[3]);
  const design = await version(wire, JSON.stringify([job[3], job[1], null]));
  const reader = await open('first');
  const sessions = await openLanes(open);
  const backend = speaking(wire);
  const sweeping = { reader, backend, lane: sharing(sessions), width: sessions.length };
  for (const screen of design.screens) count('states', screen.states.length);
  // The screens, then the components drawn from their samples, each on its own page.
  const parts = await reader.exclusive(() => withParts(reader, design));
  const groups = [design, parts].flatMap((of) =>
    of.screens.flatMap((screen) => screen.profiles.map((profile) => ({ design: of, screen, profile }))),
  );
  // One state of every screen before the rest of any: what is wrong with a piece they share shows at once.
  const firsts = groups.flatMap((group) => checks(reader, group).next().value ?? []);
  const lines = [
    { batches: inBatches(firsts), going: 0 },
    ...groups.map((group) => ({ screen: group.screen.id, batches: inBatches(checks(reader, group)), going: 0 })),
  ];
  await each(inTurn(project, lines), GROUPS, (batch) => completeBatch(sweeping, batch));
  await backend.flush();
  // The pictures Matrix shows, after every check: a release that draws differently leaves none that fit.
  await timed('matrix', () =>
    each(places(design, project), sweeping.width, async (at) => {
      await sweeping.lane((session) => drawPreview(session, at));
      await backend.beat();
    }),
  );
  await wire.send('done');
}
