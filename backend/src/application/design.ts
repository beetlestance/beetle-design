/* Designs (D2): reading a design's versions and a version's files, and storing a new version.
   A version's files are checked as a whole (domain/design.ts) before any of them is stored. */
import { checkDesignStates } from '@beetle-design/contracts';
import { describeProblem, type DesignText } from '../domain/design.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { DesignFileRef, DesignStore, DesignVersion } from '../ports/design-store.js';
import type { Runtime } from '../ports/runtime.js';
import { blobLock } from './blob-lock.js';
import { boundedCache, megabytes } from './bounded-cache.js';
import type { DesignLocks, Lock } from './design-locks.js';
import { inParallel } from './in-parallel.js';
import { checkDesign } from './check-design.js';

export interface DesignDeps {
  designs: DesignStore;
  blobs: Pick<BlobStore, 'read' | 'put'>;
  runtime: Runtime;
  /** Who is editing which screen; absent where nobody edits (the sample's install). */
  locks?: Pick<DesignLocks, 'held'>;
}

export const versionPattern = /^([0-9a-f]{32}|head)$/;
const listed = 200;
const missing = () => fail(404, 'project_not_found', 'No such design.');

export interface DesignOverview {
  project: { id: string; name: string };
  head: DesignVersion;
  versions: DesignVersion[];
  total: number;
  editing: Lock[];
}

/** The newest versions, one of them a named one when the design has any: the page opens at it, however
    many drafts were saved since. */
async function listedVersions(designs: DesignStore, projectId: string) {
  const { versions, total } = await designs.versions(projectId, listed);
  if (total <= versions.length || versions.some((v) => v.name !== null)) return { versions, total };
  const named = (await designs.named(projectId)).at(-1);
  const found = named && (await designs.version(projectId, named.id));
  if (!found) return { versions, total };
  // A listed version carries no files.
  const version: DesignVersion & { files?: unknown } = { ...found };
  delete version.files;
  return { versions: [...versions.slice(0, -1), version], total };
}

/** The design's head and its newest versions. */
export async function readDesign(deps: DesignDeps, projectId: string): Promise<Outcome<DesignOverview>> {
  const project = await deps.designs.design(projectId);
  if (!project) return missing();
  const { versions, total } = await listedVersions(deps.designs, projectId);
  const head = versions[0];
  if (!head) return missing();
  const editing = deps.locks?.held(projectId, deps.runtime.now()) ?? [];
  return { ok: true, value: { project, head, versions, total, editing } };
}

/* File texts by hash: versions share most files, and a blob never changes. */
const texts = boundedCache<string, string>(megabytes(32), (text) => text.length * 2);
const decoder = new TextDecoder('utf-8', { fatal: true });

export async function textOf(deps: Pick<DesignDeps, 'blobs'>, sha256: string): Promise<string> {
  const cached = texts.get(sha256);
  if (cached !== undefined) return cached;
  const text = decoder.decode(await deps.blobs.read(sha256));
  texts.set(sha256, text);
  return text;
}

// The card draws only the first screen with its first profile. Keep the original file hashes.
async function previewRefs(deps: DesignDeps, files: readonly DesignFileRef[]) {
  const states = files.find((file) => file.path === 'states.json');
  if (!states) return files;
  const parsed = checkDesignStates(JSON.parse(await textOf(deps, states.sha256)));
  const entry = parsed.ok && Object.entries(parsed.value.screens)[0];
  if (!entry) return files;
  const [screen, info] = entry;
  return files.filter(({ path }) => {
    if (path.startsWith('screens/')) return path === `screens/${screen}.html`;
    if (path.startsWith('fixtures/')) return path === `fixtures/${info.profiles[0]}.json`;
    return path !== 'flows.json';
  });
}

/** A version's files, optionally restricted to Home's live preview. */
export async function readDesignFiles(
  deps: DesignDeps,
  projectId: string,
  versionId: string,
  preview = false,
): Promise<Outcome<{ version: DesignVersion; files: (DesignFileRef & { text: string })[] }>> {
  if (!versionPattern.test(versionId)) return fail(400, 'invalid_request', 'Need a version id or head.');
  if (!(await deps.designs.design(projectId))) return missing();
  const found = await deps.designs.version(projectId, versionId);
  if (!found) return fail(404, 'version_not_found', 'No such version of this design.');
  const { files, ...version } = found;
  const out = await inParallel(preview ? await previewRefs(deps, files) : files, async (file) => ({
    ...file,
    text: await textOf(deps, file.sha256),
  }));
  return { ok: true, value: { version, files: out } };
}

/** A version's row without its file list. */
export const withoutFiles = ({ id, seq, name, message, createdAt, by }: DesignVersion): DesignVersion => ({
  id,
  seq,
  name,
  message,
  createdAt,
  by,
});

type Stored = DesignFileRef & { size: number; bytes: Uint8Array; named: boolean };

/** The hash the blob store files these bytes under. */
const hashOf = async (bytes: Uint8Array<ArrayBuffer>) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

/** Stores each file's bytes in the blob store (content addressed); answers the refs with sizes.
    A hash in `named` is one a version or checkpoint the new one is based on names: stored already,
    and kept from the unused-files sweep as long as that one exists, which the commit requires.
    Such a file costs no storage call, here or in `ensureStored`. */
export async function storeFiles(
  deps: DesignDeps,
  files: readonly DesignText[],
  named: ReadonlySet<string> = new Set(),
): Promise<Stored[]> {
  const stored = await inParallel(files, async ({ path, text }) => {
    const bytes = new TextEncoder().encode(text);
    const sha256 = await hashOf(bytes);
    if (!named.has(sha256)) await deps.blobs.put(bytes);
    return { path, sha256, size: bytes.length, bytes, named: named.has(sha256) };
  });
  return stored.sort((a, b) => (a.path < b.path ? -1 : 1));
}

const refs = (files: readonly Stored[]) => files.map(({ path, sha256, size }) => ({ path, sha256, size }));

/** Once the version names its blobs the unused-files sweep leaves them; one it deleted between
    the store and the commit is written again, under its hash's lock. */
export async function ensureStored(deps: DesignDeps, files: readonly Stored[]): Promise<void> {
  const added = files.filter((file) => !file.named);
  // put writes only when the stored bytes are missing.
  await inParallel(added, (file) => blobLock(file.sha256, () => deps.blobs.put(file.bytes)));
}

/** Stores checked files as the version after `base`; answers the new version. */
export async function storeChecked(
  deps: DesignDeps,
  projectId: string,
  base: string,
  next: { files: readonly DesignText[]; named: boolean; message: string | null; by: string },
): Promise<DesignVersion | 'stale' | 'missing'> {
  const before = await deps.designs.version(projectId, base);
  const files = await storeFiles(deps, next.files, new Set(before?.files.map((f) => f.sha256)));
  const id = deps.runtime.newId();
  const at = deps.runtime.now().toISOString();
  const result = await deps.designs.append(projectId, base, {
    id,
    named: next.named,
    message: next.message,
    by: next.by,
    at,
    files: refs(files),
  });
  if (result !== 'appended') return result;
  await ensureStored(deps, files);
  const stored = await deps.designs.version(projectId, id);
  if (!stored) return 'missing';
  return withoutFiles(stored);
}

export interface NewDesign {
  id: string;
  name: string;
  files: readonly DesignText[];
  message: string | null;
  by: string;
  /** The organisation a new project goes into; null takes the oldest. */
  organisation: string | null;
}

/** Creates a design from checked files as its first named version, v1. */
export async function createDesign(
  deps: DesignDeps,
  design: NewDesign,
): Promise<Outcome<'created' | 'taken' | 'elsewhere'>> {
  const problems = await checkDesign(design.files);
  if (problems.length)
    return fail(422, 'design_invalid', `The design's files were refused: ${problems.map(describeProblem).join('; ')}`);
  const files = await storeFiles(deps, design.files);
  const at = deps.runtime.now().toISOString();
  const id = deps.runtime.newId();
  const result = await deps.designs.create(
    { id: design.id, name: design.name, organisation: design.organisation },
    { id, named: true, message: design.message, by: design.by, at, files: refs(files) },
  );
  if (result === 'created') await ensureStored(deps, files);
  return { ok: true, value: result };
}

/** Adds a named version after the head when the files differ from it. */
export async function nameNewVersion(
  deps: DesignDeps,
  projectId: string,
  next: Omit<NewDesign, 'id' | 'name' | 'organisation'>,
): Promise<Outcome<'appended' | 'current' | 'stale' | 'missing'>> {
  const problems = await checkDesign(next.files);
  if (problems.length)
    return fail(422, 'design_invalid', `The design's files were refused: ${problems.map(describeProblem).join('; ')}`);
  const head = await deps.designs.version(projectId, 'head');
  if (!head) return { ok: true, value: 'missing' };
  const files = await storeFiles(deps, next.files, new Set(head.files.map((f) => f.sha256)));
  const same = (a: DesignFileRef[], b: DesignFileRef[]) =>
    a.length === b.length && a.every((f, i) => f.path === b[i]?.path && f.sha256 === b[i]?.sha256);
  if (same(files, head.files)) return { ok: true, value: 'current' };
  const at = deps.runtime.now().toISOString();
  const result = await deps.designs.append(projectId, head.id, {
    id: deps.runtime.newId(),
    named: true,
    message: next.message,
    by: next.by,
    at,
    files: refs(files),
  });
  if (result === 'appended') await ensureStored(deps, files);
  return { ok: true, value: result };
}
