/* Read only blobs not present in an earlier manifest of the same project.
   The target manifest remains authoritative for removals and renames. */
import type { DesignFilesResponse } from '@beetle-design/contracts';
import { fail, type Outcome } from '../domain/upload.js';
import { textOf, versionPattern, type DesignDeps } from './design.js';
import { inParallel } from './in-parallel.js';

export async function missingFiles(
  deps: DesignDeps,
  project: string,
  id: string,
  since: unknown,
  markup: boolean,
): Promise<Outcome<DesignFilesResponse>> {
  if (!versionPattern.test(id) || typeof since !== 'string' || !/^[a-f0-9]{32}$/.test(since))
    return fail(400, 'invalid_request', 'Need a version and a base version id.');
  if (!(await deps.designs.design(project))) return fail(404, 'project_not_found', 'No such design.');
  const target = await deps.designs.version(project, id);
  if (!target) return fail(404, 'version_not_found', 'No such version of this design.');
  const base = await deps.designs.version(project, since);
  const known = new Set(base?.files.filter((f) => !markup || f.path.endsWith('.html')).map((f) => f.sha256));
  const { files: manifest, ...version } = target;
  const reused: NonNullable<DesignFilesResponse['reused']> = [];
  const missing = manifest.filter(({ path, sha256 }) => {
    if (!known.has(sha256)) {
      known.add(sha256);
      return true;
    }
    reused.push({ path, sha256 });
    return false;
  });
  const files = await inParallel(missing, async ({ path, sha256 }) => ({
    path,
    sha256,
    text: await textOf(deps, sha256),
  }));
  return { ok: true, value: { version, files, reused } };
}
