/* What the renderer found on a design, kept so that nobody finds it again: checks, Break UI runs and
   comparisons, each under a name that stands for everything it came from. The names and what they
   mean are the page's; the installation bounds them and hands them back. */
import type { DesignResults } from '@beetle-design/contracts';
import { fail, type Outcome } from '../domain/upload.js';
import type { ResultStore, StoredResult } from '../ports/result-store.js';
import type { DesignDeps } from './design.js';

export interface ResultDeps extends DesignDeps {
  results: ResultStore;
}

export const resultLimits = {
  /** In one write. */
  batch: 200,
  /** Characters of one result as JSON. Break UI's of a screen with hundreds of states is the largest. */
  one: 2 * 1024 * 1024,
  /** Of one project. */
  rows: 30_000,
  bytes: 64 * 1024 * 1024,
  /** Days a result nobody reads or writes is kept. */
  days: 180,
} as const;

const missing = () => fail(404, 'project_not_found', 'No such design.');
const refused = (message: string) => fail(422, 'result_refused', message);

// Older public clients could send any s| name, even for a future comparison
// generation. Only worker submissions are kept in this private namespace.
export const storageName = (name: string) => name.replace(/^s\|/, 'w|').replace(/^([cubd]\|)/, 'worker:$1');
export const resultName = (name: string) => name.replace(/^w\|/, 's|').replace(/^worker:/, '');
type Item = DesignResults['results'][number];

export async function findDesignResults(
  deps: ResultDeps,
  project: string,
  names: readonly string[],
): Promise<Outcome<DesignResults>> {
  if (!(await deps.designs.design(project))) return missing();
  const comparing = names.some((n) => n.startsWith('s|')) && deps.results.render?.pending(project);
  const found = await deps.results.find(
    project,
    [...new Set(names)].filter((n) => !n.startsWith('w|') && !n.startsWith('worker:')).map(storageName),
    deps.runtime.now(),
  );
  const results = found.map(({ name, browser, body }) => ({
    name: resultName(name),
    browser,
    result: JSON.parse(body) as object,
  }));
  return { ok: true, value: { results: results as Item[], ...(comparing ? { comparing } : {}) } };
}

export async function keepDesignResults(
  deps: ResultDeps,
  project: string,
  { results }: DesignResults,
): Promise<Outcome<undefined>> {
  if (results.length > resultLimits.batch) return refused(`Send at most ${resultLimits.batch} results at once.`);
  const byName = new Map<string, StoredResult>();
  for (const { name, browser, result } of results) {
    const body = JSON.stringify(result);
    if (body.length > resultLimits.one) return refused(`The result of ${name.slice(0, 100)} is too large to keep.`);
    byName.set(name, { name: storageName(name), browser, body });
  }
  if (byName.size === 0) return { ok: true, value: undefined };
  const now = deps.runtime.now();
  const usedSince = new Date(now.getTime() - resultLimits.days * 86_400_000).toISOString();
  const limits = { rows: resultLimits.rows, bytes: resultLimits.bytes, usedSince };
  const done = await deps.results.keep(project, [...byName.values()], { now, limits });
  return done === 'missing' ? missing() : { ok: true, value: undefined };
}
