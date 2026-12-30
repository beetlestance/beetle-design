/* Help, written from the command table, so it cannot name a command that is not there. */
import { commands, type Command } from './commands.js';
import { inBrowser } from './in-browser.js';
import { flagOf, operationOf } from './call.js';

/** The commands that do more than one request, by their words. */
export const ownHelp: Readonly<Record<string, { use: string; about: string; more?: readonly string[] }>> = {
  login: {
    use: 'login [address] [--token] [--no-browser]',
    about: 'Sign in through your browser',
    more: ['--token reads a token from standard input instead: pbpaste | beetle-design login --token'],
  },
  logout: { use: 'logout', about: 'Forget the token on this computer' },
  status: { use: 'status', about: 'The installation, project and sign-in a command here would use' },
  init: { use: 'init --project <id>', about: 'Name this folder’s installation and project in .beetle-design' },
  push: {
    use: 'push <.zip or bundle folder> [--design v3] [--revision <label>] [--format bundle|playwright]',
    about: 'Upload screenshots, then wait until they are published',
    more: [
      '--design    the named version of the design they were built from',
      '--organisation <id>  where a new project goes (ids: beetle-design organisations)',
      '--dry-run   check a .zip and publish nothing; with --keep, publish <id> publishes it',
      '--no-wait   answer once it is sent',
    ],
  },
  sync: {
    use: 'sync [folder] [--dry-run] [--version v30] [--only tokens|components]',
    about: 'Write the approved design’s tokens and component styles into this app',
    more: [
      'The approved design is the newest named version; --version names another.',
      'folder: given, else "folder" in .beetle-design, else design',
      '--dry-run   write nothing, list what differs and exit 1 when anything does',
      '--only tokens      tokens.css alone',
      '--only components  components/<name>.css alone, one for each component, pattern and layout with a <style>',
    ],
  },
  'design create': {
    use: 'design create <folder> [--message <text>] [--organisation <id>]',
    about: 'Create a design from the files in a folder',
  },
  'design pull': {
    use: 'design pull <folder> [--version head] [--direction <id>]',
    about: 'Write a design’s files to an empty folder',
  },
  'design cat': {
    use: 'design cat <path> [--lines 12-40] [--version head] [--direction <id>]',
    about: 'Print one file of a design, or some lines of it',
  },
  'design put': {
    use: 'design put <path> <local file> [--message <text>] [--agent <name>] [--direction <id>]',
    about: 'Put one file from disk into a design, new or in place of the one there',
  },
  'design checks': {
    use: 'design checks [version] [--direction <id>] [--json]',
    about: 'What the Checks page lists for a version, the worst first',
    more: [
      'version: an id, or head (the default)',
      'Nothing is drawn for it: states never checked are counted apart, and opening Checks finishes them.',
      '--json   the answer as the API gives it',
    ],
  },
  api: {
    use: 'api <METHOD> <path> [--data <json, @file or ->]',
    about: 'Any request, such as: api GET /projects',
  },
  update: { use: 'update', about: 'Replace this command with the installation’s own version' },
};

const general = `Everywhere:
  --server <address>    The installation (or BEETLE_DESIGN_URL)
  -p, --project <id>    The project (or BEETLE_DESIGN_PROJECT, or .beetle-design in this folder)
  -o, --out <file>      Write the answer to a file
  --help, --version

BEETLE_DESIGN_TOKEN holds a token where nobody can sign in, such as CI.
Answers are JSON on standard output; messages go to standard error.
Exit: 0 done, 1 refused or not reached, 2 written wrongly, 3 sign in first.`;

const table = (rows: readonly (readonly [string, string])[]) => {
  const width = Math.max(...rows.map(([words]) => words.length)) + 2;
  return rows.map(([words, about]) => `  ${words.padEnd(width)}${about}`).join('\n');
};

const useOf = ({ words, args = [], defaults = {} }: Command) =>
  [words, ...args.map((name) => (name in defaults ? `[${name}]` : `<${name}>`))].join(' ');

export function overview(): string {
  const own = Object.entries(ownHelp).map(([words, { about }]) => [words, about] as const);
  const rest = commands.map((command) => [useOf(command), command.about] as const);
  const browser = inBrowser.map(({ words, about }) => [words, about] as const);
  return `beetle-design <command> [options]

${table(own)}

One request each:
${table(rest)}

Only in a signed-in browser (the command says where):
${table(browser)}

${general}

beetle-design <command> --help says what a command takes.
`;
}

const meaning = (field: unknown): string => {
  const { type, enum: choices, description } = field as { type?: string; enum?: unknown[]; description?: string };
  if (choices) return choices.join(' or ');
  const kind = type === 'string' ? 'text' : `JSON ${type ?? 'value'}, or @file`;
  return description ? `${kind}: ${description}` : kind;
};

export function helpOf(command: Command): string {
  const { method, path } = operationOf(command.operation);
  const required = new Set(command.body?.required ?? []);
  const options = [
    ...(command.query ?? []).map((name) => [`--${flagOf(name)}`, 'In the query'] as const),
    ...Object.entries(command.body?.properties ?? {}).map(
      ([name, field]) => [`--${flagOf(name)}`, `${required.has(name) ? '(needed) ' : ''}${meaning(field)}`] as const,
    ),
    ...(command.body ? [['--data', 'The whole body: JSON, @file, or - for standard input'] as const] : []),
    ...(command.bytes ? [['--file', 'The bytes to send, or - for standard input'] as const] : []),
    ...(command.ifMatch ? [['--if-match', 'The version that reading it printed'] as const] : []),
  ];
  return `beetle-design ${useOf(command)}

${command.about}.
${method} /api/v1${path}
${options.length ? `\n${table(options)}\n` : ''}`;
}

export const ownHelpOf = (words: string): string => {
  const { use, about, more = [] } = ownHelp[words] as (typeof ownHelp)[string];
  return `beetle-design ${use}\n\n${about}.\n${more.length ? `\n${more.map((line) => `  ${line}`).join('\n')}\n` : ''}`;
};
