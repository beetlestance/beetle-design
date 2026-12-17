/* Playwright's JSON reporter output (`--reporter=json`): suites per spec file, nested describe
   suites, specs with one test per project, and each result's attachments. */
import { readFile, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { plural, type Capture, type Found, type Run } from './capture.js';
import { fileInside } from './files.js';
import { idFrom } from './ids.js';

const maxReportBytes = 256 * 1024 * 1024;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const str = (value: unknown): string => (typeof value === 'string' ? value : '');

interface Counts {
  jpeg: number;
  inline: number;
  compare: number;
}

interface Pending {
  capture: Omit<Capture, 'source'>;
  path: string;
}

interface State {
  results: string;
  runs: Run[];
  pending: Pending[];
  counts: Counts;
}

type Kind = { variant: string; path: string } | keyof Counts | undefined;

/** What an attachment is: a screenshot to keep (with its variant), one to count and leave out, or neither. */
function classify(attachment: Json): Kind {
  const type = str(attachment.contentType);
  const name = str(attachment.name);
  if (type === 'image/jpeg') return 'jpeg';
  if (type !== 'image/png') return undefined;
  if (/-(expected|diff)\.png$/.test(name)) return 'compare';
  const path = str(attachment.path);
  if (!path) return 'inline';
  const stem = name.replace(/\.png$/, '').replace(/-actual$/, '');
  return { path, variant: name === 'screenshot' || !stem ? '' : idFrom([stem], 40, 'shot') };
}

function readTest(test: unknown, spec: { file: string; titlePath: string[] }, state: State): void {
  if (!isObject(test)) return;
  const project = str(test.projectName);
  const last = list(test.results).at(-1);
  if (test.status === 'skipped' || !isObject(last) || last.status === 'skipped') return;
  state.runs.push({ ...spec, project, failed: last.status !== 'passed' });
  for (const attachment of list(last.attachments)) {
    const kind = isObject(attachment) ? classify(attachment) : undefined;
    if (typeof kind === 'string') state.counts[kind]++;
    if (typeof kind !== 'object') continue;
    const label = `Attachment "${str((attachment as Json).name)}" of "${spec.titlePath.join(' › ')}" (${project || 'no project'})`;
    state.pending.push({ capture: { ...spec, project, variant: kind.variant, label }, path: kind.path });
  }
}

function readSuite(suite: unknown, titles: string[], file: string, state: State): void {
  if (!isObject(suite)) throw new Error(`${state.results}: a suite in ${file || 'the report'} is not an object.`);
  for (const spec of list(suite.specs)) {
    if (!isObject(spec) || !str(spec.title))
      throw new Error(`${state.results}: a test in ${file} has no title; is this Playwright's JSON report?`);
    const titlePath = [...titles, str(spec.title)];
    for (const test of list(spec.tests)) readTest(test, { file, titlePath }, state);
  }
  for (const child of list(suite.suites)) readSuite(child, [...titles, str((child as Json)?.title)], file, state);
}

/** The places a recorded attachment path may have moved to: below the config's folder, then the
    same path with its leading folders dropped one at a time, under the folder that holds the
    report. A report made in a container records `/repo/web/visual/dist/results/x.png`, and an
    archive of `dist/` holds it as `results/x.png` beside `report.json`. */
function movedPaths(root: string, base: string, path: string): string[] {
  const rel = base ? relative(base, path) : '';
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return [];
  const parts = rel.split(sep);
  return parts.map((_, i) => join(root, ...parts.slice(i)));
}

/** Where an attachment is: its recorded path, or the first moved place that is a file inside root. */
async function locate(root: string, base: string, pending: Pending): Promise<string> {
  const path = isAbsolute(pending.path) ? pending.path : resolve(root, pending.path);
  try {
    return await fileInside(root, path, pending.capture.label);
  } catch (error) {
    for (const moved of movedPaths(root, base, path)) {
      if (moved === path) continue;
      const found = await fileInside(root, moved, pending.capture.label).catch(() => undefined);
      if (found) return found;
    }
    throw error;
  }
}

/** Whether a JSON file is a Playwright JSON report (an object with a `suites` list). */
export async function isReport(file: string): Promise<boolean> {
  return parse(file, file).then(
    () => true,
    () => false,
  );
}

async function parse(file: string, results: string): Promise<Json> {
  if ((await stat(file)).size > maxReportBytes)
    throw new Error(`${results} is larger than 256 MiB; split the run with --shard.`);
  let report: unknown;
  try {
    report = JSON.parse(await readFile(file, 'utf8'));
  } catch (cause) {
    throw new Error(`Cannot read ${results} as JSON: ${(cause as Error).message}`, { cause });
  }
  if (!isObject(report) || !Array.isArray(report.suites))
    throw new Error(`${results} is not a Playwright JSON report: it has no "suites" list.`);
  return report;
}

function notesOf(counts: Counts): string[] {
  return [
    counts.compare
      ? `Left out ${plural(counts.compare, 'expected or diff image')} of screenshot comparisons; the actual images are kept.`
      : '',
    counts.jpeg ? `Left out ${plural(counts.jpeg, 'JPEG screenshot')}; Beetle Design takes PNG only.` : '',
    counts.inline ? `Left out ${plural(counts.inline, 'PNG attachment')} stored inside the report, not as files.` : '',
  ].filter(Boolean);
}

/** Screenshots and test runs from a JSON report inside `root` (a real path). */
export async function readReport(root: string, results: string): Promise<Found> {
  const file = await fileInside(root, join(root, results), `The results file ${results}`);
  const report = await parse(file, results);
  const state: State = { results, runs: [], pending: [], counts: { jpeg: 0, inline: 0, compare: 0 } };
  for (const suite of report.suites as unknown[])
    readSuite(suite, [], isObject(suite) ? str(suite.file) || str(suite.title) : '', state);
  const configFile = isObject(report.config) ? str(report.config.configFile) : '';
  const base = configFile ? dirname(configFile) : '';
  const captures: Capture[] = [];
  for (const pending of state.pending) captures.push({ ...pending.capture, source: await locate(root, base, pending) });
  return { captures, runs: state.runs, input: results, inputs: [file], notes: notesOf(state.counts) };
}
