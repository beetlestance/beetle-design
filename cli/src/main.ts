#!/usr/bin/env node
/* beetle-design: the client for an installation. */
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { readBeetleLab } from './adapters/beetle-lab/index.js';
import { readBundle } from './adapters/bundle.js';
import { client, InstallationError } from './client.js';
import type { LocalBundle } from './local-bundle.js';
import { bundleLine, describe, push } from './push.js';
import pkg from '../package.json' with { type: 'json' };

const usage = `Usage:
  beetle-design push bundle <folder> --to <url> [--project <id>]
  beetle-design push beetle-lab <web/visual folder> --to <url> [--boards <folder>] [--revision <label>] [--project <id>]

Options:
  --dry-run          build and check the bundle, print its counts, send nothing (--to not needed)
  --token-file <f>   read the push token from a file instead of BEETLE_DESIGN_TOKEN

Create a push token on the installation with: docker compose run --rm setup token`;

const options = {
  to: { type: 'string' },
  project: { type: 'string' },
  boards: { type: 'string' },
  revision: { type: 'string' },
  'token-file': { type: 'string' },
  'dry-run': { type: 'boolean' },
  help: { type: 'boolean' },
} as const;

async function token(file: string | undefined): Promise<string> {
  const value = file ? (await readFile(file, 'utf8')).trim() : process.env.BEETLE_DESIGN_TOKEN?.trim();
  if (!value) throw new Error('No push token: set BEETLE_DESIGN_TOKEN or pass --token-file.');
  return value;
}

function load(adapter: string, folder: string, values: { boards?: string; revision?: string }): Promise<LocalBundle> {
  if (adapter === 'bundle') return readBundle(folder);
  return readBeetleLab(folder, {
    generator: `beetle-design ${pkg.version} (beetle-lab adapter)`,
    ...(values.boards ? { boards: values.boards } : {}),
    ...(values.revision ? { revision: values.revision } : {}),
  });
}

function usageProblem(values: { help?: boolean; to?: string; 'dry-run'?: boolean }, positionals: string[]) {
  const [command, adapter = '', folder] = positionals;
  if (values.help || command !== 'push' || !folder || (!values.to && !values['dry-run'])) return usage;
  if (adapter !== 'bundle' && adapter !== 'beetle-lab')
    return `Unknown adapter "${adapter}". Available: bundle, beetle-lab.`;
  return undefined;
}

async function run(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options });
  const problem = usageProblem(values, positionals);
  if (problem) {
    console.error(problem);
    return values.help ? 0 : 2;
  }
  const bundle = await load(positionals[1] as string, positionals[2] as string, values);
  if (values['dry-run']) {
    for (const line of [bundleLine(bundle), ...(bundle.notes ?? [])]) console.log(line);
    console.log('Dry run: nothing was sent.');
    return 0;
  }
  const api = client(new URL(values.to as string), await token(values['token-file']));
  console.log(describe(await push(api, bundle, (line) => console.log(line), values.project)));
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
