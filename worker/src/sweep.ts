/** Run missing Checks and Styles in use after comparisons finish. */
import type { Channel } from '@beetle-design/contracts/render';
import type { DesignResults } from '@beetle-design/contracts';
import { isBoard, loadName, type Unit } from '../../web/renderer.js';
import { measure, checkNames, readied, withParts } from './analysis.js';
import { version, drawPreview, reusePreview, type Target } from './preview.js';
import { count, timed } from './meter.js';
import { each, openLanes, sharing } from './lanes.js';
import { openFirst } from './open-screens.js';
import { waitingLines } from './lines.js';
import type { Open, Session } from './surface.js';

type Group = Pick<Unit['to'], 'design' | 'screen'> & { profile: string };
type Job = { names: string[]; at: Target; colourOnly: boolean; load: string };
type Lines = ReturnType<typeof waitingLines<Job>>;
type Results = DesignResults['results'];

/** Checks whose names are asked for together. */
const ASKED = 100;
/** Results told together. */
const TOLD = 40;

function* checks({ design, screen, profile }: Group): Generator<Job> {
  const { skins, viewports } = design.file;
  const wide = viewports.reduce((a, b) => (b.width > a.width ? b : a));
  for (const viewport of viewports)
    for (const skin of skins) {
      const colourOnly = skin !== skins[0];
      for (const state of screen.states) {
        const at = { design, screen, state, profile, skin: skin.id, viewport };
        // The colour check only runs at the widest viewport.
        if (colourOnly && viewport !== wide) continue;
        yield {
          at,
          colourOnly,
          names: checkNames(at, colourOnly),
          load: loadName(design, at),
        };
      }
    }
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
      if (results.length >= TOLD || Date.now() - sent >= 2000) await flush();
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
  /** Reads the version's screens and components, on one page. */
  reader: Session;
  lane: ReturnType<typeof sharing>;
  width: number;
  backend: ReturnType<typeof speaking>;
  /** Every name asked for so far that has a result, and of a state whether it loads. */
  known: Map<string, boolean>;
}

/** Whether a check is still to be made: an answer is missing, and its state is not known not to load. */
function wanted({ load, names }: Job, known: Map<string, boolean>) {
  count('checks');
  const loads = known.get(load) !== false;
  const missing = !known.has(load) || names.some((n) => !known.has(n));
  if (!loads) count('notLoading');
  else if (!missing) count('checksKnown');
  return loads && missing;
}

async function checked({ reader, lane, backend, known }: Sweep, { at, colourOnly, load }: Job) {
  // Another size of a state found not to load meanwhile.
  if (known.get(load) === false) return;
  await readied(reader, at);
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

/** Asks which results are missing, some checks at a time, and puts those checks in line. */
async function lookUp({ backend, known, reader }: Sweep, lines: Lines, all: Iterable<{ screen?: string; job: Job }>) {
  let some: { screen?: string; job: Job }[] = [];
  const ask = async () => {
    const asked = some;
    some = [];
    const names = new Set(asked.flatMap(({ job }) => [job.load, ...job.names]));
    // What a check has found meanwhile stays.
    for (const [name, loads] of await backend.ask([...names])) if (!known.has(name)) known.set(name, loads);
    for (const { screen, job } of asked) if (wanted(job, known)) lines.add(screen, job);
  };
  for (const one of all) {
    reader.signal.throwIfAborted();
    some.push(one);
    if (some.length >= ASKED) await ask();
  }
  if (some.length) await ask();
}

/** Makes the checks in line, a few more at once than there are pages, so that none waits for the next. */
async function makeAll(sweeping: Sweep, lines: Lines) {
  const { reader, backend, width } = sweeping;
  const again: Job[] = [];
  const attempt = async (job: Job, failed: () => void) => {
    try {
      await checked(sweeping, job);
    } catch {
      reader.signal.throwIfAborted();
      failed();
    }
    await backend.beat();
  };
  const work = async () => {
    for (let next = await lines.next(); next; next = await lines.next()) {
      const { line, job } = next;
      line.going += 1;
      await attempt(job, () => again.push(job));
      line.going -= 1;
    }
  };
  await Promise.all(Array.from({ length: width + 2 }, work));
  // One that failed beside others is tried once more by itself.
  for (const job of again)
    await attempt(job, () => {
      count('failed');
      console.warn('Check incomplete. A later request can retry it.');
    });
}

/** One state of every screen before the rest of any: what is wrong with a piece they share shows at once. */
function* inOrder(project: string, groups: Group[]): Generator<{ screen?: string; job: Job }> {
  const rest = groups.map((group) => ({ screen: group.screen.id, jobs: checks(group) }));
  for (const { jobs } of rest) {
    const first = jobs.next();
    if (!first.done) yield { job: first.value };
  }
  for (const { screen, jobs } of openFirst(project, rest, (one) => one.screen))
    for (const job of jobs) yield { screen, job };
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
  const sweeping: Sweep = { reader, backend, lane: sharing(sessions), width: sessions.length, known: new Map() };
  for (const screen of design.screens) count('states', screen.states.length);
  // The screens, then the components drawn from their samples, each on its own page.
  const parts = await reader.exclusive(() => withParts(reader, design));
  const groups = [design, parts].flatMap((of) =>
    of.screens.flatMap((screen) => screen.profiles.map((profile) => ({ design: of, screen, profile }))),
  );
  const lines = waitingLines<Job>(project);
  await Promise.all([
    lookUp(sweeping, lines, inOrder(project, groups)).finally(() => lines.end()),
    makeAll(sweeping, lines),
  ]);
  await backend.flush();
  // The pictures come after every check: of the components those there are, and all that Matrix shows. A
  // release that draws differently leaves none that fit.
  await timed('matrix', async () => {
    for (const at of places(parts, project)) reusePreview(reader, at);
    await each(places(design, project), sweeping.width, async (at) => {
      await sweeping.lane((session) => drawPreview(session, at));
      await backend.beat();
    });
  });
  await wire.send('done');
}
