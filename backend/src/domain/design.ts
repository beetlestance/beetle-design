/* A design's workspace (D2): which files it may hold, their limits, and the checks a version's
   files meet before they are stored. Pure: the caller reads bytes and stores them. */
import { handlerWritten } from './event-handlers.js';
import {
  checkDesignFile,
  checkDesignStates,
  checkDesignTokens,
  type DesignFile,
  type DesignStates,
  type DesignTokens,
  kindProblems,
} from '@beetle-design/contracts';
import pkg from '../../package.json' with { type: 'json' };
import { styleLineRules } from './css-rules.js';
import { markupProblems as parsedMarkupProblems } from './design-html.js';
import { partProblems } from './design-parts.js';
import { linkProblems } from './links.js';

/** The paths a design may hold, as `design-files-response` names them. */
export const designPathPattern =
  /^(design\.json|tokens\.json|states\.json|flows\.json|content\.schema\.json|fixtures\/[a-z0-9][a-z0-9-]{0,39}\.json|styles\/[a-z0-9][a-z0-9-]{0,39}\.css|components\/[a-z0-9][a-z0-9-]{0,39}\.html|screens\/[a-z0-9][a-z0-9-]{0,39}\.html)$/;

export const designLimits = {
  files: 600,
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

const required = ['design.json', 'tokens.json', 'states.json', 'content.schema.json'] as const;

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

function lineProblems(file: DesignText, rule: RegExp, message: string, problems: DesignProblem[]): void {
  const lines = file.text.split('\n');
  for (let i = 0; i < lines.length && problems.length < 50; i++)
    if (rule.test(lines[i] ?? '')) problems.push({ path: file.path, line: i + 1, message });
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
  for (const path of required) if (!files.some((f) => f.path === path)) problems.push({ path, message: 'is missing' });
}

function markupProblems(file: DesignText, problems: DesignProblem[]): void {
  lineProblems(file, unsafeMarkup, 'has a script, handler, frame or link; designs carry no scripts', problems);
  for (const p of parsedMarkupProblems(file.text)) problems.push({ path: file.path, ...p });
}

/** Fixtures and the content schema are JSON objects, and the schema's `x-kind`s name kinds. */
function jsonProblems(file: DesignText, problems: DesignProblem[]): void {
  const value = parseJson(file, problems);
  if (value === undefined) return;
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    problems.push({ path: file.path, message: 'must be a JSON object' });
  else if (file.path === 'content.schema.json')
    for (const message of kindProblems(value).slice(0, 5)) problems.push({ path: file.path, message });
}

function contentProblems(files: readonly DesignText[], problems: DesignProblem[]): void {
  for (const file of files) {
    if (file.path.startsWith('styles/')) {
      for (const [rule, message] of styleLineRules) lineProblems(file, rule, message, problems);
    }
    if (file.path.endsWith('.html')) markupProblems(file, problems);
    if (file.path.startsWith('fixtures/') || file.path === 'content.schema.json') jsonProblems(file, problems);
  }
}

interface Parsed {
  design: DesignFile;
  tokens: DesignTokens;
  states: DesignStates;
}

function referenceProblems(files: readonly DesignText[], parsed: Parsed, problems: DesignProblem[]): void {
  const { design, tokens, states } = parsed;
  const screens = new Set(files.flatMap((f) => idOf(f.path, 'screens', '.html') ?? []));
  const fixtures = new Set(files.flatMap((f) => idOf(f.path, 'fixtures', '.json') ?? []));
  const profiles = new Set(design.profiles.map((p) => p.id));
  if (!screens.has(design.entry))
    problems.push({ path: 'design.json', message: `entry screen ${design.entry} has no file` });
  for (const id of profiles)
    if (!fixtures.has(id)) problems.push({ path: `fixtures/${id}.json`, message: 'is missing for a profile' });
  for (const skin of design.skins)
    if (!tokens.skins[skin.id]) problems.push({ path: 'tokens.json', message: `has no values for skin ${skin.id}` });
  stateProblems(screens, profiles, states, problems);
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

/** Every problem with a version's files; empty when they may be stored. */
export function designProblems(files: readonly DesignText[]): DesignProblem[] {
  const problems: DesignProblem[] = [];
  const byPath = new Map(files.map((f) => [f.path, f]));
  if (byPath.size !== files.length) problems.push({ path: '/', message: 'a path appears twice' });
  sizeProblems(files, problems);
  contentProblems(files, problems);
  const design = checked(byPath.get('design.json'), checkDesignFile, problems);
  const tokens = checked(byPath.get('tokens.json'), checkDesignTokens, problems);
  const states = checked(byPath.get('states.json'), checkDesignStates, problems);
  if (design && tokens && states) referenceProblems(files, { design, tokens, states }, problems);
  // Read only when every file parses.
  if (problems.length === 0) partProblems(files, problems);
  if (problems.length === 0) linkProblems(files, problems);
  return problems.slice(0, 50);
}

/** One line per problem, for logs and error messages. */
export const describeProblem = (p: DesignProblem): string =>
  `${p.path}${p.line === undefined ? '' : `:${p.line}`} ${p.message}`;
