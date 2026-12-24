/* Keeping the command at its installation's version. Homebrew owns the file it installed, so there
   the command names Homebrew's own way instead of writing over it. */
import { rename, writeFile } from 'node:fs/promises';
import pkg from '../package.json' with { type: 'json' };
import { Failure } from './failure.js';
import { send } from './http.js';
import type { Settings } from './settings.js';

/** This file, with links followed: Homebrew links its programs out of a folder named Cellar. */
const file = import.meta.filename;
const fromHomebrew = file.includes('/Cellar/');
const upgrade = 'brew upgrade beetle-design';

/** What to say when the installation has another version, if anything. */
export function versionNote(installation: string): string | undefined {
  if (installation === pkg.version) return undefined;
  if (!fromHomebrew) return 'The versions differ: beetle-design update';
  const newer = pkg.version.localeCompare(installation, undefined, { numeric: true }) > 0;
  return newer
    ? 'This command is newer than the installation, which may refuse what it does not know yet.'
    : `This command is older than the installation: ${upgrade}`;
}

export async function update(at: Settings): Promise<void> {
  if (fromHomebrew) throw new Failure(`Homebrew installed this command: ${upgrade}`);
  const text = await (await send({ ...at, token: undefined }, { method: 'GET', path: '/api/v1/cli' })).text();
  if (!text.startsWith('#!/usr/bin/env node\n')) throw new Failure(`${at.server} did not answer with the command.`);
  await writeFile(`${file}.next`, text, { mode: 0o755 });
  await rename(`${file}.next`, file);
  console.error(`Updated ${file}.`);
}
