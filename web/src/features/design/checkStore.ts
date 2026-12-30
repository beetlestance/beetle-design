/* What to check and what was found. A job is one combination drawn by the worker; its result
   is kept (results.ts) under the stamp of what it came from, so a later version whose screen is the
   same has it too. */
import { useSyncExternalStore } from 'react';
import { thisBrowser } from '../../app/browser.js';
import {
  checkName,
  jobOf,
  planOf,
  resultOf,
  widest,
  type CheckJob,
  type CheckResult,
  type Results,
  type Viewport,
} from './checkJobs.js';
import type { Design } from './model.js';
import { askFor, isKnown, keptUnder } from './results.js';
export { jobOf, planOf, resultOf, widest, type CheckJob, type CheckResult, type Results, type Viewport };

const VERSIONS_KEPT = 4;
const none: Results = new Map();
const store = new Map<string, Results>();
export const completed = (design: Design, job: CheckJob) =>
  resultOf(store.get(design.versionId) ?? none, job) !== undefined;

const listeners = new Set<() => void>();

const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};

function keep(version: string, results: Results) {
  store.set(version, results);
  for (const old of [...store.keys()].slice(0, -VERSIONS_KEPT)) store.delete(old);
}

function put(version: string, results: Results) {
  keep(version, results);
  for (const changed of listeners) changed();
}

/** Whether it is known what was found before of this job, so that it is checked or not. */
export const known = (design: Design, job: CheckJob) =>
  design.project === undefined || isKnown(design.project, checkName(design, job));

/** Asks for what was found before of the jobs not yet answered, and takes up what has arrived. Said
    to no one: whoever asks reads the results straight after. */
export function recall(design: Design, jobs: CheckJob[]) {
  const results = store.get(design.versionId) ?? none;
  const { project } = design;
  if (project === undefined) return;
  const open = jobs.filter((job) => !results.has(job.key));
  askFor(
    project,
    open.map((job) => checkName(design, job)),
  );
  const found = open.flatMap((job) => {
    const kept = keptUnder(project, checkName(design, job));
    if (!kept || !isKnown(project, checkName(design, job))) return [];
    return [[job.key, { ...(kept.result as CheckResult), browser: kept.browser }] as const];
  });
  if (found.length > 0) keep(design.versionId, new Map([...results, ...found]));
}

/** Only what was checked is kept: the rest is tried again. */
export function record(design: Design, jobs: CheckJob[], result: CheckResult) {
  const before = store.get(design.versionId) ?? none;
  put(design.versionId, new Map([...before, ...jobs.map((job) => [job.key, result] as const)]));
}

/** "Chrome 142 on macOS and Safari 19 on iOS": the browsers that found these. */
export function foundIn(results: Iterable<CheckResult | undefined>): string {
  const browsers = new Set([...results].flatMap((r) => (r ? [r.browser ?? thisBrowser] : [])));
  return new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(browsers.size ? browsers : [thisBrowser]);
}

/** Forgets what could not be checked, so it is tried again. */
export const retry = (version: string) =>
  put(
    version,
    new Map([...(store.get(version) ?? none)].filter(([, result]) => result.reason === null || !result.loads)),
  );

export const useJobResult = (version: string, job: CheckJob) =>
  useSyncExternalStore(subscribe, () => resultOf(store.get(version) ?? none, job));

export const useResults = (version: string): Results =>
  useSyncExternalStore(subscribe, () => store.get(version) ?? none);
