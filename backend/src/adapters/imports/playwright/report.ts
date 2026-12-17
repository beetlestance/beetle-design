/* Playwright's JSON reporter output (`--reporter=json`): suites per spec file, nested describe
   suites, specs with one test per project, and each result's attachments. */
import { readFile, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  readAttachments,
  isObject,
  str,
  type Counts,
  type Json,
  type PendingScan,
  type PendingShot,
} from './attachments.js';
import { plural, type Capture, type Evidence, type Fixme, type Found, type Run, type TestRef } from './capture.js';
import { fileInside } from './files.js';
import { readScan } from './scan-file.js';

const maxReportBytes = 256 * 1024 * 1024;

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

interface State {
  results: string;
  runs: Run[];
  fixmes: Fixme[];
  skipped: TestRef[];
  shots: PendingShot[];
  scans: PendingScan[];
  counts: Counts;
}

/** The reason a skipped test gives with `test.fixme(…, 'reason')`, if it is a fixme. */
function fixmeReason(test: Json, last: unknown): string | undefined {
  const annotations = [...list(test.annotations), ...(isObject(last) ? list(last.annotations) : [])];
  const fixme = annotations.find((a) => isObject(a) && a.type === 'fixme') as Json | undefined;
  if (!fixme) return undefined;
  return str(fixme.description).trim() || 'no reason given';
}

function readTest(test: unknown, spec: { file: string; titlePath: string[] }, state: State): void {
  if (!isObject(test)) return;
  const ref: TestRef = { ...spec, project: str(test.projectName) };
  const last = list(test.results).at(-1);
  if (test.status === 'skipped' || !isObject(last) || last.status === 'skipped') {
    const reason = fixmeReason(test, last);
    if (reason) state.fixmes.push({ ...ref, reason });
    state.skipped.push(ref);
    return;
  }
  state.runs.push({ ...ref, failed: last.status !== 'passed' });
  const { shots, scans } = readAttachments(list(last.attachments), ref, state.counts);
  state.shots.push(...shots);
  state.scans.push(...scans);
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
export async function locate(root: string, base: string, recorded: string, label: string): Promise<string> {
  const path = isAbsolute(recorded) ? recorded : resolve(root, recorded);
  try {
    return await fileInside(root, path, label);
  } catch (error) {
    for (const moved of movedPaths(root, base, path)) {
      if (moved === path) continue;
      const found = await fileInside(root, moved, label).catch(() => undefined);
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
    counts.partial ? `Left out ${plural(counts.partial, 'failed comparison')} with only a diff image.` : '',
    counts.jpeg ? `Left out ${plural(counts.jpeg, 'JPEG screenshot')}; Beetle Design takes PNG only.` : '',
    counts.inline ? `Left out ${plural(counts.inline, 'PNG attachment')} stored inside the report, not as files.` : '',
  ].filter(Boolean);
}

type Locate = (recorded: string, label: string) => Promise<string>;

async function captureOf(shot: PendingShot, find: Locate): Promise<Capture> {
  const evidence: Evidence = {};
  const { actual, diff } = shot.evidence;
  if (actual) evidence.actual = await find(actual, `${shot.label} (-actual.png)`);
  if (diff) evidence.diff = await find(diff, `${shot.label} (-diff.png)`);
  return {
    ...shot.ref,
    name: shot.name,
    label: shot.label,
    source: await find(shot.path, shot.label),
    ...(actual || diff ? { evidence } : {}),
    scans: shot.scans,
  };
}

/** Reads each scan and links it to its screenshot: the one it names (`shot`), else the one before it. */
async function linkScans(scans: readonly PendingScan[], find: Locate): Promise<number> {
  let orphans = 0;
  for (const pending of scans) {
    const scan = await readScan(pending, find);
    const named = isObject(scan.results) ? str(scan.results.shot).replace(/\.png$/, '') : '';
    const target = (named && pending.siblings.find((s) => s.name === named)) || pending.previous;
    if (target) target.scans.push(scan);
    else orphans++;
  }
  return orphans;
}

/** Screenshots, scans and test runs from a JSON report inside `root` (a real path). */
export async function readReport(root: string, results: string): Promise<Found> {
  const file = await fileInside(root, join(root, results), `The results file ${results}`);
  const report = await parse(file, results);
  const state: State = {
    results,
    runs: [],
    fixmes: [],
    skipped: [],
    shots: [],
    scans: [],
    counts: { jpeg: 0, inline: 0, partial: 0 },
  };
  for (const suite of report.suites as unknown[])
    readSuite(suite, [], isObject(suite) ? str(suite.file) || str(suite.title) : '', state);
  const configFile = isObject(report.config) ? str(report.config.configFile) : '';
  const base = configFile ? dirname(configFile) : '';
  const find: Locate = (recorded, label) => locate(root, base, recorded, label);
  const orphans = await linkScans(state.scans, find);
  const captures: Capture[] = [];
  for (const shot of state.shots) captures.push(await captureOf(shot, find));
  const notes = notesOf(state.counts);
  if (orphans) notes.push(`Left out ${plural(orphans, 'accessibility scan')} attached before any screenshot.`);
  return {
    captures,
    runs: state.runs,
    fixmes: state.fixmes,
    skipped: state.skipped,
    input: results,
    inputs: [file],
    notes,
  };
}
