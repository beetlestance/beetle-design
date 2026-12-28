/* `sync`: the files an app takes from the approved design. It sums what the folder holds, asks the
   installation which version each sum is from, then writes what differs, or with --dry-run only says.
   Nothing else is written, and only a file the design once wrote and no longer has is removed. */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { checkDesignAppFilesResponse, type DesignAppFilesResponse } from '@beetle-design/contracts';
import { Failure, wrong } from './failure.js';
import { sendJson } from './http.js';
import type { Settings } from './settings.js';
import { appPath, heldIn, targetIn, type Held } from './sync-folder.js';

interface Options {
  version?: string | undefined;
  only?: string | undefined;
  dryRun: boolean;
}

interface Difference {
  path: string;
  /** What is said of it, such as `edited here`. */
  says: string;
  action: 'write' | 'remove' | 'none';
  text?: string;
}

type Known = DesignAppFilesResponse['known'][number];

const number = (version: string) => Number(version.slice(1));

/** Why a file the design has is not the asked version's. */
function saidOf(held: Held | undefined, known: Known | undefined, answer: DesignAppFilesResponse): string {
  if (!held) return 'missing';
  if (!known) return 'edited here';
  const { from, changedIn, format } = known;
  const wanted = answer.version.name;
  if (number(from) > number(wanted)) return `from ${from}, not ${wanted}’s`;
  if (number(from) < number(wanted) && changedIn) return `from ${from}, changed in ${changedIn}`;
  return format < answer.format ? `from ${from}, in an older format` : `from ${from}, not ${wanted}’s`;
}

function differences(held: readonly Held[], answer: DesignAppFilesResponse): Difference[] {
  const knownOf = (file: Held) => answer.known.find((k) => k.path === file.path && k.sha256 === file.sha256);
  const byPath = new Map(held.map((file) => [file.path, file]));
  const wanted = answer.files.flatMap(({ path, sha256, text }): Difference[] => {
    const there = byPath.get(path);
    if (there?.sha256 === sha256) return [];
    return [{ path, says: saidOf(there, there && knownOf(there), answer), action: 'write', text }];
  });
  const designs = new Set(answer.files.map((file) => file.path));
  const others = held
    .filter((file) => !designs.has(file.path))
    .map((file): Difference => {
      return knownOf(file)
        ? { path: file.path, says: 'no longer in the design', action: 'remove' }
        : { path: file.path, says: 'not the design’s', action: 'none' };
    });
  return [...wanted, ...others];
}

async function ask(at: Settings, version: string | undefined, held: readonly Held[]) {
  if (!at.project) throw wrong('Name the project with --project, or run beetle-design init.');
  const files = held.flatMap(({ path, sha256 }) => (appPath.test(path) && sha256 ? [{ path, sha256 }] : []));
  const path = `/projects/${encodeURIComponent(at.project)}/design/app-files`;
  const answered = checkDesignAppFilesResponse(
    await sendJson<unknown>(at, 'POST', path, { ...(version && { version }), files }),
  );
  if (!answered.ok) throw new Failure(`${at.server} did not answer as Beetle Design does.`);
  // Never outside the folder, whatever the installation answers.
  const odd = answered.value.files.find((file) => !appPath.test(file.path));
  if (odd) throw new Failure(`Refused an odd path: ${odd.path}`);
  return answered.value;
}

/** Every target is checked before the first is written, so a refusal leaves the folder as it was. */
async function apply(folder: string, changes: readonly Difference[]): Promise<void> {
  const targets = await Promise.all(
    changes.filter((c) => c.action !== 'none').map(async (c) => ({ ...c, file: await targetIn(folder, c.path) })),
  );
  for (const { action, file, text } of targets) {
    if (action === 'remove') await rm(file);
    else {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, text as string);
    }
  }
}

const done = { write: ', written', remove: ', removed', none: '' };

function report(found: readonly Difference[], { dryRun, name, shown }: Said): number {
  for (const { path, says, action } of found) console.error(`${path}: ${says}${dryRun ? '' : done[action]}`);
  const differs = found.filter((difference) => difference.action !== 'none').length;
  const files = `${differs} ${differs === 1 ? 'file' : 'files'}`;
  if (!differs) console.error(`${shown} matches ${name}.`);
  else if (dryRun)
    console.error(`${files} in ${shown} ${differs === 1 ? 'differs' : 'differ'} from ${name}. Nothing written.`);
  else console.error(`${shown} now matches ${name}: ${files} changed.`);
  return differs;
}

interface Said {
  dryRun: boolean;
  name: string;
  shown: string;
}

export async function sync(at: Settings, given: readonly string[], { version, only, dryRun }: Options) {
  if (given.length > 1) throw wrong(`sync takes one folder, not also "${given[1]}".`);
  if (only !== undefined && only !== 'tokens') throw wrong('--only is tokens.');
  if (version !== undefined && !/^(v[1-9]\d{0,5}|[0-9a-f]{32})$/.test(version))
    throw wrong('--version is a named version, such as v3, or its id.');
  const { folder, held } = await heldIn(at, given[0], only === 'tokens');
  const answer = await ask(at, version, held);
  const found = differences(held, answer);
  if (!dryRun) await apply(folder, found);
  const shown = relative('.', folder) || '.';
  const { name } = answer.version;
  const differs = report(found, { dryRun, name, shown: join(shown, '/') });
  // The line for CI: a difference fails it.
  if (dryRun && differs) process.exitCode = 1;
  const files = found.map(({ path, says, action }) => ({ path, says, action }));
  return { version: name, folder: shown, dryRun, differences: differs, files };
}
