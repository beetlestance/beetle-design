/* One place to read and to store files: a design's versions, or one of its directions', whose
   checkpoints hold only what changed since the version it started from. */
import { changedSince, withChanges } from '../domain/direction.js';
import type { DesignText } from '../domain/design.js';
import { differingSteps } from '../domain/screen-pair.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { DesignFileRef, DesignVersion } from '../ports/design-store.js';
import type { Direction, DirectionRefusal, DirectionStore } from '../ports/direction-store.js';
import {
  ensureStored,
  readDesignFiles,
  storeFiles,
  designManifest,
  openManifest,
  type Manifest,
  versionPattern,
  withoutFiles,
  type DesignDeps,
} from './design.js';
import { inTurns } from './in-turns.js';

export interface WorkspaceDeps extends DesignDeps {
  directions: DirectionStore;
}

/** The design of a project, or the direction of it named. */
export interface Place {
  project: string;
  direction?: string | undefined;
}

export type VersionFiles = { version: DesignVersion; files: (DesignFileRef & { text: string })[] };

export const noDirection = () => fail(404, 'direction_not_found', 'No such direction of this design.');
export const directionClosed = () =>
  fail(409, 'direction_closed', 'This direction is closed: it can be read, not changed.');

export async function findDirection(deps: WorkspaceDeps, project: string, id: string): Promise<Outcome<Direction>> {
  if (!(await deps.designs.design(project))) return fail(404, 'project_not_found', 'No such design.');
  const found = await deps.directions.get(project, id);
  return found ? { ok: true, value: found } : noDirection();
}

/** A direction to write to: it exists and is open. */
export async function openDirection(deps: WorkspaceDeps, project: string, id: string): Promise<Outcome<Direction>> {
  const found = await findDirection(deps, project, id);
  if (!found.ok || found.value.state === 'open') return found;
  return directionClosed();
}

export async function readManifest(deps: WorkspaceDeps, at: Place, versionId: string): Promise<Outcome<Manifest>> {
  const { project, direction } = at;
  if (direction === undefined) return designManifest(deps, project, versionId);
  if (!versionPattern.test(versionId)) return fail(400, 'invalid_request', 'Need a version id or head.');
  const found = await findDirection(deps, project, direction);
  if (!found.ok) return found;
  const checkpoint = await deps.directions.version(project, direction, versionId);
  const start = await deps.designs.version(project, found.value.from.id);
  if (!checkpoint || !start) return fail(404, 'version_not_found', 'No such version of this direction.');
  const { changes, ...version } = checkpoint;
  const refs = withChanges(new Map(start.files.map((f) => [f.path, f])), changes, (path, sha256) => ({ path, sha256 }));
  return { ok: true, value: { version, files: [...refs.values()] } };
}

/** Every file of a version (an id or `head`) of the place, as text. */
export async function readFiles(deps: WorkspaceDeps, at: Place, versionId: string): Promise<Outcome<VersionFiles>> {
  const manifest = await readManifest(deps, at, versionId);
  return manifest.ok ? { ok: true, value: await openManifest(deps, manifest.value) } : manifest;
}

export interface NextCheckpoint {
  files: readonly DesignText[];
  message: string | null;
  by: string;
}

/** Stores checked files as the direction's checkpoint after `base`, keeping what differs from the
    version it started from. */
export async function storeInDirection(
  deps: WorkspaceDeps,
  project: string,
  { direction, base }: { direction: Direction; base: string },
  next: NextCheckpoint,
): Promise<DesignVersion | DirectionRefusal> {
  const start = await readDesignFiles(deps, project, direction.from.id);
  if (!start.ok) return 'missing';
  const before = await deps.directions.version(project, direction.id, base);
  const named = [...start.value.files, ...(before?.changes ?? [])].flatMap((f) => f.sha256 ?? []);
  const stored = await storeFiles(deps, next.files, new Set(named));
  const changes = changedSince(
    new Map(start.value.files.map((f) => [f.path, f.sha256])),
    new Map(stored.map((f) => [f.path, f.sha256])),
  );
  const differs = await inTurns(
    differingSteps(
      new Map(start.value.files.map((f) => [f.path, f.text])),
      new Map(next.files.map((f) => [f.path, f.text])),
    ),
  );
  const changed = new Set(changes.map((c) => c.path));
  const written = stored.filter((f) => changed.has(f.path));
  const sizes = new Map(written.map((f) => [f.path, f.size]));
  const id = deps.runtime.newId();
  const result = await deps.directions.append(project, direction.id, base, {
    id,
    message: next.message,
    by: next.by,
    at: deps.runtime.now().toISOString(),
    changes: changes.map((c) => ({ ...c, size: sizes.get(c.path) ?? 0 })),
    differs,
  });
  if (result !== 'appended') return result;
  await ensureStored(deps, written);
  const version = await deps.directions.version(project, direction.id, id);
  return version ? withoutFiles(version) : 'missing';
}
