#!/usr/bin/env node
/* beetle-design: the client for an installation. */
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { readBeetleLab } from './adapters/beetle-lab/index.js';
import { readBundle } from './adapters/bundle.js';
import { readPlaywright } from './adapters/playwright/index.js';
import { client, InstallationError } from './client.js';
import type { LocalBundle } from './local-bundle.js';
import { bundleLine, describe, push } from './push.js';
import { pullReview, pushReview } from './review.js';
import pkg from '../package.json' with { type: 'json' };

const usage = `Usage:
  beetle-design push bundle <folder> --to <url> [--project <id>]
  beetle-design push beetle-lab <web/visual folder> --to <url> [--boards <folder>] [--revision <label>] [--project <id>]
  beetle-design push playwright <folder> --to <url> [--revision <label>] [--project <id>]
  beetle-design review pull --to <url> --project <id> [--revision <id>] [--file <path>]
  beetle-design review push --to <url> --project <id> [--revision <id>] [--file <path>]

Options:
  --dry-run          build and check the bundle, print its counts, send nothing (--to not needed)
  --token-file <f>   read the push token from a file instead of BEETLE_DESIGN_TOKEN
  --file <path>      review only: where review.json is (default ./review.json); its ETag goes to <path>.etag
  --revision <x>     review: a revision id or latest (default); beetle-lab, playwright: the revision label

Create a push token on the installation with: docker compose run --rm setup token`;

const options = {
  to: { type: 'string' },
  project: { type: 'string' },
  boards: { type: 'string' },
  revision: { type: 'string' },
  file: { type: 'string' },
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
  if (adapter === 'playwright')
    return readPlaywright(folder, {
      generator: `beetle-design ${pkg.version} (playwright adapter)`,
      ...(values.revision ? { revision: values.revision } : {}),
    });
  return readBeetleLab(folder, {
    generator: `beetle-design ${pkg.version} (beetle-lab adapter)`,
    ...(values.boards ? { boards: values.boards } : {}),
    ...(values.revision ? { revision: values.revision } : {}),
  });
}

const adapters = ['bundle', 'beetle-lab', 'playwright'];

function usageProblem(values: { help?: boolean; to?: string; 'dry-run'?: boolean }, positionals: string[]) {
  const [command, adapter = '', folder] = positionals;
  if (values.help || command !== 'push' || !folder || (!values.to && !values['dry-run'])) return usage;
  if (!adapters.includes(adapter)) return `Unknown adapter "${adapter}". Available: ${adapters.join(', ')}.`;
  return undefined;
}

type Values = ReturnType<
  typeof parseArgs<{ args: string[]; allowPositionals: true; options: typeof options }>
>['values'];

async function review(values: Values, action: string | undefined): Promise<number> {
  if (values.help || (action !== 'pull' && action !== 'push') || !values.to || !values.project) {
    console.error(usage);
    return values.help ? 0 : 2;
  }
  const api = client(new URL(values.to), await token(values['token-file']));
  const target = { project: values.project, revision: values.revision ?? 'latest', file: values.file ?? 'review.json' };
  await (action === 'pull' ? pullReview : pushReview)(api, target, (line) => console.log(line));
  return 0;
}

async function run(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options });
  if (positionals[0] === 'review') return review(values, positionals[1]);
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
