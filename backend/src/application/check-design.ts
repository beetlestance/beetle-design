/* The whole-design check run a step at a time, so that other requests are answered while it runs.
   What a file's content alone breaks is kept by its hash, so a file no save has changed is not
   judged again. */
import { createHash } from 'node:crypto';
import { setImmediate } from 'node:timers/promises';
import { designChecks, type DesignProblem, type DesignText, type Finding, type Keep } from '../domain/design.js';
import { boundedCache, entryBytes, megabytes } from './bounded-cache.js';

const findings = boundedCache<string, Finding[]>(
  megabytes(2),
  (found, key) => entryBytes(key) + JSON.stringify(found).length * 2,
);

/** The rules depend on the file's folder and ending as well as on its content. */
const rulesFor = (path: string) => (path === 'content.schema.json' ? path : path.replace(/[^/]*(?=\.)/, ''));

const keep: Keep = ({ path, text }, make) => {
  const key = `${rulesFor(path)} ${createHash('sha256').update(text).digest('base64')}`;
  const found = findings.get(key) ?? make();
  findings.set(key, found);
  return found;
};

/** How long steps run together before others get a turn. */
const turnMs = 15;

/** Every problem with a version's files; empty when they may be stored. */
export async function checkDesign(files: readonly DesignText[]): Promise<DesignProblem[]> {
  const steps = designChecks(files, keep);
  let since = performance.now();
  for (let step = steps.next(); ; step = steps.next()) {
    if (step.done) return step.value;
    if (performance.now() - since < turnMs) continue;
    await setImmediate();
    since = performance.now();
  }
}
