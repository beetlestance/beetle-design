#!/usr/bin/env node
/* beetle-design: the client for an installation. */
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { readBundle } from './adapters/bundle.js';
import { client, InstallationError } from './client.js';
import { describe, push } from './push.js';

const usage = `Usage:
  beetle-design push bundle <folder> --to <url> [--project <id>] [--token-file <path>]

The push token comes from BEETLE_DESIGN_TOKEN or --token-file; create one on the
installation with: docker compose run --rm setup token`;

async function token(file: string | undefined): Promise<string> {
  const value = file ? (await readFile(file, 'utf8')).trim() : process.env.BEETLE_DESIGN_TOKEN?.trim();
  if (!value) throw new Error('No push token: set BEETLE_DESIGN_TOKEN or pass --token-file.');
  return value;
}

async function run(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      to: { type: 'string' },
      project: { type: 'string' },
      'token-file': { type: 'string' },
      help: { type: 'boolean' },
    },
  });
  const [command, adapter, folder] = positionals;
  if (values.help || command !== 'push' || !folder || !values.to) {
    console.error(usage);
    return values.help ? 0 : 2;
  }
  if (adapter !== 'bundle') {
    console.error(`Unknown adapter "${adapter}". Available now: bundle.`);
    return 2;
  }
  const api = client(new URL(values.to), await token(values['token-file']));
  const result = await push(api, await readBundle(folder), (line) => console.log(line), values.project);
  console.log(describe(result));
  return 0;
}

run(process.argv.slice(2)).then(
  (code) => (process.exitCode = code),
  (error: unknown) => {
    const prefix = error instanceof InstallationError ? `Refused (${error.code}): ` : 'Failed: ';
    console.error(prefix + (error instanceof Error ? error.message : String(error)));
    process.exitCode = 1;
  },
);
