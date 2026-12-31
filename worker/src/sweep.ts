/** Run missing Checks and Styles in use after comparisons finish. */
import type { Channel } from '@beetle-design/contracts/render';
import type { DesignResults } from '@beetle-design/contracts';
import { ANSWER_MS, isBoard, type Unit } from '../../web/renderer.js';
import { identify } from './inputs.js';
import { run, measure, checkNames, withParts } from './analysis.js';
import { version, drawPreview, reusePreview, type Target } from './preview.js';
import { count, timed, checkWidth } from './meter.js';
import type { Session } from './surface.js';

type Group = Pick<Unit['to'], 'design' | 'screen'> & { profile: string; serial: boolean };
type Job = { names: string[]; at: Target; colourOnly: boolean; load: string };
function* checks(session: Session, { design, screen, profile }: Group, stamp: string) {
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
          names: checkNames(at, stamp, colourOnly),
          load: ['c', stamp, state.id, 'load'].join('|'),
        } satisfies Job;
      }
    }
}

/** Whether a check is still to be made: its state loads, and an answer is missing. */
function wanted(session: Session, { load, names, at }: Job, known: Map<string, boolean>) {
  count('checks');
  const loads = known.get(load) === true;
  const missing = names.some((n) => !known.has(n));
  if (!loads) count('notLoading');
  else if (!missing) {
    count('checksKnown');
    reusePreview(session, at);
  }
  return loads && missing;
}

async function nextBatch(sessions: Session[], group: Group, pending: Job[], offset: number) {
  const width = group.serial ? 1 : checkWidth(pending.length - offset);
  if (group.serial) count('slowScreenBatches');
  const started = performance.now();
  sessions[0]!.signal.throwIfAborted();
  const answers = await Promise.allSettled(
    pending.slice(offset, offset + width).map(({ at, colourOnly }, index) => {
      const lane = sessions[index]!;
      // Only a screen's drawing is a side of a comparison.
      return lane.exclusive(() => measure(lane, at, colourOnly, !isBoard(at.screen.id)));
    }),
  );
  sessions[0]!.signal.throwIfAborted();
  // If a pair used half the check deadline or failed, leave the other
  // page free for interactive work for the rest of this screen/profile.
  if (width === 2 && (performance.now() - started >= ANSWER_MS / 2 || answers.some((a) => a.status === 'rejected')))
    group.serial = true;
  return answers;
}

async function complete(wire: Channel, sessions: Session[], group: Group, jobs: Job[]) {
  const session = sessions[0]!;
  const names = [...new Set(jobs.flatMap((j) => [j.load, ...j.names]))];
  const entries = await timed('backend', async () => {
    await wire.send({ names });
    return wire.read();
  });
  if (!Array.isArray(entries)) throw new Error('Invalid answers');
  const known = new Map<string, boolean>(entries);
  const { design, screen, profile } = group;
  let results: DesignResults['results'] = [];
  let sent = Date.now();
  const flush = async () => {
    if (results.length) await timed('backend', () => wire.send({ results }));
    results = [];
    sent = Date.now();
  };
  const due = () => results.length >= 12 || Date.now() - sent >= 2000;
  if (jobs.some((j) => !known.has(j.load))) {
    const loads = await run(session, design, { kind: 'coverage', screen: screen.id, profile });
    for (const r of loads.results) if ('loads' in r.result) known.set(r.name, r.result.loads);
    results.push(...loads.results);
    await flush();
  }
  const pending = jobs.filter((job) => wanted(session, job, known));
  for (let i = 0; i < pending.length;) {
    const answers = await nextBatch(sessions, group, pending, i);
    i += answers.length;
    for (const answer of answers) {
      if (answer.status === 'fulfilled') {
        count('checked');
        results.push(...answer.value.results.filter((r) => !r.name.endsWith('|load')));
      } else {
        count('failed');
        console.warn('Check incomplete. A later request can retry it.');
        await wire.send({ results: [] });
      }
    }
    if (due()) await flush();
  }
  await flush();
}

/** The pictures Matrix shows, after every check: a release that draws differently leaves none that fit. */
async function pictures(wire: Channel, sessions: Session[], design: Target['design']) {
  let said = Date.now();
  const { skins, viewports } = design.file;
  for (const screen of design.screens)
    for (const profile of screen.profiles)
      for (const viewport of viewports)
        for (const { id: skin } of skins)
          for (let i = 0; i < screen.states.length; i += sessions.length) {
            // Each capture reserves its own page through the same scheduler as Checks.
            const batch = screen.states.slice(i, i + sessions.length);
            await Promise.all(
              batch.map((state, index) =>
                drawPreview(sessions[index]!, { design, screen, state, profile, skin, viewport }),
              ),
            );
            // Nothing else is said meanwhile, and the backend gives up a silent worker.
            if (Date.now() - said < 20_000) continue;
            await wire.send({ results: [] });
            said = Date.now();
          }
}

export async function sweep(wire: Channel, open: (page?: 'secondary') => Promise<Session>, job: unknown[]) {
  const design = await version(wire, JSON.stringify([job[3], job[1], null]));
  const session = await open();
  const sessions = [session, await open('secondary')];
  for (const screen of design.screens) count('states', screen.states.length);
  // The screens, then the components drawn from their samples, each on its own page.
  const parts = await session.exclusive(() => withParts(session, design));
  const checked = [design, parts].flatMap((of) => of.screens.map((screen) => ({ design: of, screen })));
  for (const { design: of, screen } of checked)
    for (const profile of screen.profiles) {
      const group = { design: of, screen, profile, serial: false };
      const stamp = await session.exclusive(() => identify(session, group, profile));
      let jobs: Job[] = [];
      for (const next of checks(session, group, stamp)) {
        jobs.push(next);
        if (jobs.length === 40) {
          await complete(wire, sessions, group, jobs);
          jobs = [];
        }
      }
      if (jobs.length) await complete(wire, sessions, group, jobs);
    }
  await timed('matrix', () => pictures(wire, sessions, design));
  await wire.send('done');
}
