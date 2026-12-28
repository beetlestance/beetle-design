/* A design's workspace (D2): which files it may hold, their limits, and the checks a version's
   files meet before they are stored. Pure: the caller reads bytes and stores them. */
import { handlerWritten } from './event-handlers.js';
import {
  checkDesignFile,
  checkDesignScreenStates,
  checkDesignStates,
  checkDesignTokens,
  type DesignFile,
  type DesignStates,
  type DesignTokens,
  kindProblems,
} from '@beetle-design/contracts';
import { flatOf, writtenAt } from '@beetle-design/contracts/folders';
import pkg from '../../package.json' with { type: 'json' };
import { styleLineRules } from './css-rules.js';
import { markupProblems as parsedMarkupProblems, type Element } from './design-html.js';
import { partProblems } from './design-parts.js';
import { folderProblems } from './folder-checks.js';
import { linkProblems } from './links.js';
import { readingOf, type Reading } from './design-reading.js';
import type { Files } from './handoff-parts.js';

/** The paths a design may hold, as `design-files-response` names them. */
export const designPathPattern =
  /^(design\.json|tokens\.json|states\.json|flows\.json|content\.schema\.json|fixtures\/[a-z0-9][a-z0-9-]{0,39}\.json|styles\/[a-z0-9][a-z0-9-]{0,39}\.css|components\/([a-z0-9][a-z0-9-]{0,39}\/)?[a-z0-9][a-z0-9-]{0,39}\.html|layouts\/[a-z0-9][a-z0-9-]{0,39}\.html|locales\/[a-z]{2,3}(-[a-z0-9]{2,8})?\/[a-z0-9][a-z0-9-]{0,39}\.json|assets\/[a-z0-9][a-z0-9-]{0,39}\.(svg|webp|png)|screens\/[a-z0-9][a-z0-9-]{0,39}\.html|screens\/[a-z0-9][a-z0-9-]{0,39}\/(index\.html|states\.json|(views|dialogs)\/[a-z0-9][a-z0-9-]{0,39}\.html|data\/[a-z0-9][a-z0-9-]{0,39}\.json))$/;

export const designLimits = {
  files: 2000,
  fileBytes: 256 * 1024,
  totalBytes: 4 * 1024 * 1024,
} as const;

/** One file of a version as text. */
export interface DesignText {
  path: string;
  text: string;
}

/** Why a version's files were refused: the file (and line, when one is to blame) and the rule. */
export interface DesignProblem {
  /** The operation to blame, when an edit was refused. */
  operation?: number;
  path: string;
  line?: number;
  message: string;
}

const required = ['design.json', 'tokens.json', 'content.schema.json'] as const;

const idOf = (path: string, folder: string, ext: string) =>
  path.startsWith(`${folder}/`) && path.endsWith(ext) ? path.slice(folder.length + 1, -ext.length) : undefined;

function parseJson(file: DesignText, problems: DesignProblem[]): unknown {
  try {
    return JSON.parse(file.text) as unknown;
  } catch {
    problems.push({ path: file.path, message: 'is not valid JSON' });
    return undefined;
  }
}

const tooManyStates = /^\/screens\/(\S+)\/states must NOT have more than (\d+) items$/;

/** The schema's words for too many states say neither which screen nor which installation: an
    older one takes fewer. */
const inWords = (error: string) =>
  error.replace(
    tooManyStates,
    `screen $1 has more than $2 states, the most this installation (Beetle Design ${pkg.version}) takes for one screen`,
  );

function checked<T>(
  file: DesignText | undefined,
  check: (v: unknown) => { ok: true; value: T } | { ok: false; errors: string[] },
  problems: DesignProblem[],
): T | undefined {
  if (!file) return undefined;
  const value = parseJson(file, problems);
  if (value === undefined) return undefined;
  const result = check(value);
  if (result.ok) return result.value;
  for (const error of result.errors.slice(0, 5)) problems.push({ path: file.path, message: inWords(error) });
  return undefined;
}

/** No scripts but the runtime: no script elements, event handler attributes, frames or links out. */
const unsafeMarkup = new RegExp(
  `<\\s*(script|iframe|object|embed|link|meta|base|form)\\b|${handlerWritten}|javascript:`,
  'i',
);

/** What one rule found in a file. A line rule stops once the list is full. */
export interface Finding {
  line?: number;
  message: string;
  capped: boolean;
}

/** Answers what `make` answers for this file, from an earlier check of the same content if it can. */
export type Keep = (file: DesignText, make: () => Finding[]) => Finding[];

function lineFindings(file: DesignText, rule: RegExp, message: string): Finding[] {
  const lines = file.text.split('\n');
  const found: Finding[] = [];
  for (let i = 0; i < lines.length && found.length < 50; i++)
    if (rule.test(lines[i] ?? '')) found.push({ line: i + 1, message, capped: true });
  return found;
}

function sizeProblems(files: readonly DesignText[], problems: DesignProblem[]): void {
  if (files.length > designLimits.files) problems.push({ path: '/', message: `more than ${designLimits.files} files` });
  let total = 0;
  for (const file of files) {
    const bytes = new TextEncoder().encode(file.text).length;
    total += bytes;
    if (!designPathPattern.test(file.path)) problems.push({ path: file.path, message: 'is not a path a design holds' });
    if (bytes > designLimits.fileBytes) problems.push({ path: file.path, message: 'is larger than 256 KiB' });
  }
  if (total > designLimits.totalBytes) problems.push({ path: '/', message: 'the files are larger than 4 MiB' });
  const has = (path: string) => files.some((f) => f.path === path);
  for (const path of required) if (!has(path)) problems.push({ path, message: 'is missing' });
  // Screens kept as folders say their own states.
  if (!has('states.json') && !files.some((f) => /^screens\/[^/]+\/states\.json$/.test(f.path)))
    problems.push({ path: 'states.json', message: 'is missing' });
}

const markupFindings = (file: DesignText, parse: (text: string) => Element[]): Finding[] => [
  ...lineFindings(file, unsafeMarkup, 'has a script, handler, frame or link; designs carry no scripts'),
  ...parsedMarkupProblems(file.text, parse).map((p) => ({ ...p, capped: false })),
];

/** Fixtures and the content schema are JSON objects, and the schema's `x-kind`s name kinds. */
function jsonFindings(file: DesignText): Finding[] {
  const problems: DesignProblem[] = [];
  const value = parseJson(file, problems);
  if (value !== undefined) {
    if (typeof value !== 'object' || value === null || Array.isArray(value))
      problems.push({ path: file.path, message: 'must be a JSON object' });
    else if (file.path === 'content.schema.json')
      for (const message of kindProblems(value).slice(0, 5)) problems.push({ path: file.path, message });
  }
  return problems.map(({ message }) => ({ message, capped: false }));
}

/** Every rule one file's content breaks by itself, whatever the other files hold. */
function fileFindings(file: DesignText, parse: (text: string) => Element[]): Finding[] {
  const found: Finding[] = [];
  if (file.path.startsWith('styles/'))
    for (const [rule, message] of styleLineRules) found.push(...lineFindings(file, rule, message));
  if (file.path.endsWith('.html')) found.push(...markupFindings(file, parse));
  if (/^(fixtures|locales)\/|\/data\/|^content\.schema\.json$/.test(file.path)) found.push(...jsonFindings(file));
  if (/^assets\/.*\.(webp|png)$/.test(file.path) && !/^[A-Za-z0-9+/\s]+={0,2}\s*$/.test(file.text))
    found.push({ message: 'is not a picture as base64 text', capped: false });
  return found;
}

function* contentProblems(
  files: readonly DesignText[],
  problems: DesignProblem[],
  { parse, keep }: { parse: (text: string) => Element[]; keep: Keep },
): Generator<void, void> {
  for (const file of files) {
    for (const { capped, line, message } of keep(file, () => fileFindings(file, parse))) {
      if (capped && problems.length >= 50) continue;
      problems.push({ path: file.path, ...(line !== undefined && { line }), message });
    }
    yield;
  }
}

interface Parsed {
  design: DesignFile;
  tokens: DesignTokens;
  states: DesignStates;
}

function referenceProblems(files: readonly DesignText[], parsed: Parsed, problems: DesignProblem[]): void {
  const { design, tokens, states } = parsed;
  const screens = new Set(files.flatMap((f) => /^screens\/([^/]+?)(?:\.html|\/index\.html)$/.exec(f.path)?.[1] ?? []));
  const fixtures = new Set(files.flatMap((f) => idOf(f.path, 'fixtures', '.json') ?? []));
  const profiles = new Set(design.profiles.map((p) => p.id));
  if (!screens.has(design.entry))
    problems.push({ path: 'design.json', message: `entry screen ${design.entry} has no file` });
  const flat = Object.keys(states.screens).filter((id) => files.some((f) => f.path === `screens/${id}.html`));
  // A screen kept as a folder has its own data, so a profile only those claim needs no file.
  const reads = (id: string) => screens.size === 0 || flat.some((s) => states.screens[s]?.profiles.includes(id));
  for (const id of profiles)
    if (!fixtures.has(id) && (flat.length === screens.size || reads(id)))
      problems.push({ path: `fixtures/${id}.json`, message: 'is missing for a profile' });
  for (const skin of design.skins)
    if (!tokens.skins[skin.id]) problems.push({ path: 'tokens.json', message: `has no values for skin ${skin.id}` });
  stateProblems(screens, profiles, states, problems);
}

/** states.json, with the states of screens kept as folders, each checked in its own file. */
function statesOf(files: Files, problems: DesignProblem[]): DesignStates | undefined {
  const root = files.get('states.json');
  const own =
    root === undefined ? { screens: {} } : checked({ path: 'states.json', text: root }, checkDesignStates, problems);
  const screens: DesignStates['screens'] = { ...own?.screens };
  let whole = own !== undefined;
  for (const [path, text] of files) {
    const id = /^screens\/([^/]+)\/states\.json$/.exec(path)?.[1];
    if (id === undefined) continue;
    const said = checked({ path, text }, checkDesignScreenStates, problems);
    if (!said) whole = false;
    else if (Object.hasOwn(screens, id))
      problems.push({ path, message: `repeats screen ${id}, which states.json has` });
    else screens[id] = { profiles: said.profiles, states: said.states.map(({ id: state }) => ({ id: state })) };
  }
  return whole ? { screens } : undefined;
}

function stateProblems(
  screens: ReadonlySet<string>,
  profiles: ReadonlySet<string>,
  states: DesignStates,
  problems: DesignProblem[],
): void {
  const say = (message: string) => problems.push({ path: 'states.json', message });
  for (const id of screens) if (!states.screens[id]) say(`has no entry for screen ${id}`);
  for (const [id, screen] of Object.entries(states.screens)) {
    if (!screens.has(id)) say(`names screen ${id}, which has no file`);
    for (const p of screen.profiles) if (!profiles.has(p)) say(`screen ${id} claims unknown profile ${p}`);
    const ids = screen.states.map((s) => s.id);
    if (new Set(ids).size !== ids.length) say(`screen ${id} repeats a state`);
  }
}

/** Every problem with a version's files; empty when they may be stored. It pauses between steps,
    so that whoever runs it may let other work in. */
export function* designChecks(
  files: readonly DesignText[],
  keep: Keep = (_file, make) => make(),
): Generator<void, DesignProblem[]> {
  const problems: DesignProblem[] = [];
  const byPath = new Map(files.map((f) => [f.path, f]));
  if (byPath.size !== files.length) problems.push({ path: '/', message: 'a path appears twice' });
  sizeProblems(files, problems);
  yield;
  const written = new Map(files.map((f) => [f.path, f.text]));
  const flat = flatOf(written);
  const reading = readingOf(flat);
  yield* contentProblems(files, problems, { parse: reading.parse, keep });
  const design = checked(byPath.get('design.json'), checkDesignFile, problems);
  const tokens = checked(byPath.get('tokens.json'), checkDesignTokens, problems);
  const states = statesOf(written, problems);
  if (design && tokens && states) referenceProblems(files, { design, tokens, states }, problems);
  yield;
  if (flat !== written && problems.length === 0) yield* folderProblems({ files: written, reading }, problems);
  // Read only when every file parses.
  if (problems.length === 0) yield* readProblems(files, flat === written ? undefined : flat, problems, reading);
  return problems.slice(0, 50);
}

/** What the files say together. A design with folders is judged as it is read, and a problem is told
    where it was written. */
function* readProblems(
  files: readonly DesignText[],
  flat: Files | undefined,
  problems: DesignProblem[],
  reading: Reading,
): Generator<void, void> {
  const texts = flat ? [...flat].map(([path, text]) => ({ path, text })) : files;
  yield* partProblems(texts, problems, reading);
  if (problems.length === 0) yield* linkProblems(texts, problems, reading);
  if (flat) problems.splice(0, problems.length, ...problems.map((p) => ({ ...p, ...writtenAt(flat, p.path, p.line) })));
}

/** One line per problem, for logs and error messages. */
export const describeProblem = (p: DesignProblem): string =>
  `${p.path}${p.line === undefined ? '' : `:${p.line}`} ${p.message}`;
