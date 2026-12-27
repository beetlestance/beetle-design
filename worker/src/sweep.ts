/** Fill gaps left by early comparison exits, new screens and first saves. */
import type { Channel } from '@beetle-design/contracts/render';
import type { DesignAnalysisRequest, DesignResults } from '@beetle-design/contracts';
import type { Unit } from '../../web/renderer.js';
import { identify } from './inputs.js';
import { run } from './analysis.js';
import { version } from './preview.js';
import { count, timed } from './meter.js';
import type { Session } from './surface.js';

type Group = Pick<Unit['to'], 'design' | 'screen'> & { profile: string };
type Job = { names: string[]; request: DesignAnalysisRequest; load: string };
function* checks({ design, screen, profile }: Group, stamp: string) {
  const { skins, viewports } = design.file;
  const wide = viewports.reduce((a, b) => (b.width > a.width ? b : a));
  for (const viewport of viewports)
    for (const skin of skins) {
      const colourOnly = skin !== skins[0];
      if (colourOnly && viewport !== wide) continue;
      for (const state of screen.states) {
        const suffix = [stamp, state.id, skin.id, viewport.id, colourOnly ? 'colour' : ''].join('|');
        const names = ['c|' + suffix];
        if (viewport === wide && profile === screen.profiles[0]) names.push('u|' + suffix);
        yield {
          names,
          load: ['c', stamp, state.id, 'load'].join('|'),
          request: {
            kind: 'check',
            screen: screen.id,
            state: state.id,
            profile,
            skin: skin.id,
            viewport: viewport.id,
            colourOnly,
          },
        } satisfies Job;
      }
    }
}

/** Whether a check is still to be made: its state loads, and an answer is missing. */
function wanted({ load, names }: Job, known: Map<string, boolean>) {
  count('checks');
  const loads = known.get(load) === true;
  const missing = names.some((n) => !known.has(n));
  if (!loads) count('notLoading');
  else if (!missing) count('checksKnown');
  return loads && missing;
}

async function complete(wire: Channel, session: Session, group: Group, jobs: Job[]) {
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
  for (const job of jobs) {
    session.signal.throwIfAborted();
    if (!wanted(job, known)) continue;
    try {
      const answer = await run(session, design, job.request);
      count('checked');
      results.push(...answer.results.filter((r) => !r.name.endsWith('|load')));
    } catch {
      session.signal.throwIfAborted();
      count('failed');
      console.warn('Check incomplete. A later request can retry it.');
      // Checks that keep failing must not leave the backend hearing nothing.
      await wire.send({ results: [] });
    }
    if (due()) await flush();
  }
  await flush();
}

export async function sweep(wire: Channel, open: () => Promise<Session>, job: unknown[]) {
  const design = await version(wire, JSON.stringify([job[3], job[1], null]));
  const session = await open();
  for (const screen of design.screens) count('states', screen.states.length);
  for (const screen of design.screens)
    for (const profile of screen.profiles) {
      const group = { design, screen, profile };
      const stamp = await session.exclusive(() => identify(session, group, profile));
      let jobs: Job[] = [];
      for (const next of checks(group, stamp)) {
        jobs.push(next);
        if (jobs.length === 40) {
          await complete(wire, session, group, jobs);
          jobs = [];
        }
      }
      if (jobs.length) await complete(wire, session, group, jobs);
    }
  await wire.send('done');
}
