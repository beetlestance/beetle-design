/* The entry: finds the command its words name, runs it, prints the answer. */
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import pkg from '../package.json' with { type: 'json' };
import { dataOf, flagOf, requestOf, type Options } from './call.js';
import { commands, type Command } from './commands.js';
import { inBrowser } from './in-browser.js';
import { designChecks } from './design-checks.js';
import { createDesign, printFile, pullDesign, putFile } from './design-folder.js';
import { Failure, wrong } from './failure.js';
import { helpOf, overview, ownHelp, ownHelpOf } from './help.js';
import { send, sendJson } from './http.js';
import { login, logout } from './login.js';
import { push } from './push.js';
import { sync } from './sync.js';
import { originOf, projectFile, settings, type Settings } from './settings.js';
import { update, versionNote } from './update.js';

const flags = ['help', 'token', 'no-browser', 'dry-run', 'keep', 'no-wait', 'json'];
const values = [
  'server',
  'project',
  'out',
  'data',
  'file',
  'if-match',
  'design',
  'format',
  'lines',
  'message',
  'agent',
  'organisation',
  'only',
];

/** Every option of every command; one the command does not take is refused in `unused`. */
function optionTypes() {
  const named = commands.flatMap(({ query = [], body }) => [...query, ...Object.keys(body?.properties ?? {})]);
  const all: Record<string, { type: 'string' | 'boolean'; short?: string }> = {};
  for (const name of [...values, ...named.map(flagOf)]) all[name] = { type: 'string' };
  for (const name of flags) all[name] = { type: 'boolean' };
  all.project = { type: 'string', short: 'p' };
  all.out = { type: 'string', short: 'o' };
  all.help = { type: 'boolean', short: 'h' };
  return all;
}

const everywhere = ['server', 'project', 'out', 'help'];
const ownOptions: Readonly<Record<string, readonly string[]>> = {
  login: ['token', 'no-browser'],
  push: ['design', 'revision', 'format', 'organisation', 'dry-run', 'keep', 'no-wait'],
  sync: ['version', 'only', 'dry-run'],
  'design create': ['message', 'organisation'],
  'design pull': ['version', 'direction'],
  'design cat': ['version', 'lines', 'direction'],
  'design put': ['message', 'agent', 'direction'],
  'design checks': ['direction', 'json'],
  api: ['data'],
};

const takenBy = ({ query = [], body, bytes, ifMatch }: Command) => [
  ...[...query, ...Object.keys(body?.properties ?? {})].map(flagOf),
  ...(body ? ['data'] : []),
  ...(bytes ? ['file'] : []),
  ...(ifMatch ? ['if-match'] : []),
];

function refuseUnused(words: string, options: Options, taken: readonly string[]): void {
  const unused = Object.keys(options).find((name) => !everywhere.includes(name) && !taken.includes(name));
  if (unused) throw wrong(`${words} does not take --${unused}. See: beetle-design ${words} --help`);
}

/** The longest run of leading words that names something, and what follows it. */
function match(positionals: readonly string[], names: readonly string[]) {
  for (const count of [2, 1]) {
    const words = positionals.slice(0, count).join(' ');
    if (positionals.length >= count && names.includes(words)) return { words, given: positionals.slice(count) };
  }
  return undefined;
}

const textOf = (options: Options, name: string) => (typeof options[name] === 'string' ? options[name] : undefined);

async function print(answer: unknown, out: string | undefined): Promise<void> {
  if (answer === undefined) return;
  const text = typeof answer === 'string' ? answer : `${JSON.stringify(answer, null, 2)}\n`;
  if (out) await writeFile(out, text);
  else process.stdout.write(text);
}

async function runEntry(command: Command, at: Settings, given: readonly string[], options: Options) {
  const response = await send(at, await requestOf(command, { given, options, project: at.project }));
  const out = textOf(options, 'out');
  if (command.file) {
    const file = out ?? command.file;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (file === '-') return void process.stdout.write(bytes);
    await writeFile(file, bytes);
    return console.error(`Wrote ${file} (${bytes.length} bytes).`);
  }
  const tag = response.headers.get('etag');
  if (command.operation.endsWith('Review') && tag) console.error(`Version for --if-match: ${tag.replaceAll('"', '')}`);
  return print(response.status === 204 ? undefined : await response.json(), out);
}

async function status(at: Settings) {
  const health = await sendJson<{ version: string }>(at, 'GET', '/health');
  const signedIn = at.token
    ? await sendJson(at, 'GET', '/projects').then(
        () => true,
        (error: unknown) => (error instanceof Failure && error.exit === 3 ? false : Promise.reject(error as Error)),
      )
    : false;
  const note = versionNote(health.version);
  if (note) console.error(note);
  const { server, project = null } = at;
  return { server, project, signedIn, installation: health.version, command: pkg.version };
}

async function init(at: Settings) {
  if (!at.project) throw wrong('init needs --project <id>.');
  const text = `${JSON.stringify({ server: at.server, project: at.project }, null, 2)}\n`;
  await writeFile(projectFile, text, { flag: 'wx' }).catch((error: NodeJS.ErrnoException) => {
    throw wrong(error.code === 'EEXIST' ? `${projectFile} is already here.` : `${projectFile}: ${error.code}`);
  });
  console.error(`Wrote ${projectFile}. It holds no secret, so it can be committed.`);
}

async function api(at: Settings, [method, path]: readonly string[], data: string | undefined) {
  if (!method || !path?.startsWith('/')) throw wrong('api needs a method and a path: api GET /projects');
  const body = data === undefined ? undefined : await dataOf(data);
  return sendJson(at, method.toUpperCase(), path.replace(/^\/api\/v1(?=\/)/, ''), body);
}

type Own = (at: Settings, given: readonly string[], options: Options) => Promise<unknown>;

const own: Readonly<Record<string, Own>> = {
  logout,
  status,
  init,
  update,
  push: (at, [path], options) =>
    push(at, path, {
      design: textOf(options, 'design'),
      revision: textOf(options, 'revision'),
      organisation: textOf(options, 'organisation'),
      format: textOf(options, 'format') ?? 'bundle',
      dryRun: options['dry-run'] === true,
      keep: options.keep === true,
      noWait: options['no-wait'] === true,
    }),
  sync: (at, given, options) =>
    sync(at, given, {
      version: textOf(options, 'version'),
      only: textOf(options, 'only'),
      dryRun: options['dry-run'] === true,
    }),
  'design create': (at, [folder], options) =>
    createDesign(at, folder, { message: textOf(options, 'message'), organisation: textOf(options, 'organisation') }),
  'design pull': (at, [folder], options) =>
    pullDesign(at, folder, { version: textOf(options, 'version') ?? 'head', direction: textOf(options, 'direction') }),
  'design cat': (at, [path], options) =>
    printFile(at, path, {
      version: textOf(options, 'version') ?? 'head',
      direction: textOf(options, 'direction'),
      lines: textOf(options, 'lines'),
    }),
  'design put': (at, given, options) =>
    putFile(at, given, {
      message: textOf(options, 'message'),
      agent: textOf(options, 'agent'),
      direction: textOf(options, 'direction'),
    }),
  'design checks': (at, [version], options) =>
    designChecks(at, version ?? 'head', { direction: textOf(options, 'direction'), json: options.json === true }),
  api: (at, given, options) => api(at, given, textOf(options, 'data')),
};

async function signIn([address]: readonly string[], options: Options) {
  const asked = address ?? textOf(options, 'server');
  const server = asked ? originOf(asked) : (await settings({})).server;
  await login(server, { token: options.token === true, browser: options['no-browser'] !== true });
}

/** Says which page does what no token may, and never tries it. */
async function sendToBrowser(first: string | undefined, options: Options): Promise<void> {
  const group = inBrowser.find(({ words }) => words === first);
  if (!group) throw wrong(`There is no command "${first}". See: beetle-design --help`);
  const at = await settings({ server: textOf(options, 'server') });
  throw new Failure(`${group.about}: only a signed-in browser may do this. Open ${at.server}${group.page}`, 3);
}

async function runNamed(words: string, given: readonly string[], options: Options): Promise<void> {
  const command = commands.find((entry) => entry.words === words);
  if (options.help) return void process.stdout.write(command ? helpOf(command) : ownHelpOf(words));
  refuseUnused(words, options, command ? takenBy(command) : (ownOptions[words] ?? []));
  if (words === 'login') return signIn(given, options);
  const at = await settings({ server: textOf(options, 'server'), project: textOf(options, 'project') });
  if (command) return runEntry(command, at, given, options);
  await print(await own[words]?.(at, given, options), textOf(options, 'out'));
}

async function run(positionals: readonly string[], options: Options): Promise<void> {
  if (!positionals.length) return void process.stdout.write(overview());
  const found = match(positionals, [...Object.keys(ownHelp), ...commands.map(({ words }) => words)]);
  return found ? runNamed(found.words, found.given, options) : sendToBrowser(positionals[0], options);
}

interface Problem {
  readonly path?: string;
  readonly line?: number;
  readonly message: string;
}

/** The sentence already holds the first problem, so they are listed only when there are more. */
function problemLines(answer: unknown): string[] {
  const problems = (answer as { problems?: readonly Problem[] } | undefined)?.problems ?? [];
  if (problems.length < 2) return [];
  return problems.map(({ path = '', line, message }) => `  ${path}${line ? `:${line}` : ''} ${message}`);
}

function report(error: unknown): void {
  if (!(error instanceof Failure)) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = (error as { code?: string }).code?.startsWith('ERR_PARSE_ARGS') ? 2 : 1;
    return;
  }
  console.error(error.message);
  for (const line of problemLines(error.answer)) console.error(line);
  process.exitCode = error.exit;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--version') return console.log(pkg.version);
  const { values: options, positionals } = parseArgs({ args, options: optionTypes(), allowPositionals: true });
  await run(positionals, options as Options);
}

// A reader that has what it wanted, such as `head`, closes the pipe: that is not a failure.
process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EPIPE') process.exit(0);
  throw error;
});

await main().catch(report);
