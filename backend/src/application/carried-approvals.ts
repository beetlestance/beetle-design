/* A state's approval holds in a later version while nothing its screen is made of changed, or
   while every drawing of the state was compared in a browser and found the same
   (docs/system/designs.md#approvals-that-carry). Decided here, from kept comparisons, never from
   what a page says of itself. */
import { setImmediate } from 'node:timers/promises';
import { heldName, type DesignDiffersResponse } from '@beetle-design/contracts';
import { stateHashes } from './state-fingerprints.js';
import { comparisonsFor } from '../domain/approval-carry.js';
import { stateKey, type StateDecision } from '../domain/design-review.js';
import type { Files } from '../domain/handoff-parts.js';
import { looksOf, newMemo, readVersion, type Memo, type Version as ReadVersion } from '../domain/screen-differs.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { DesignStore, DesignVersion } from '../ports/design-store.js';
import type { ResultStore } from '../ports/result-store.js';
import type { Runtime } from '../ports/runtime.js';
import { boundedCache, entryBytes, megabytes, sharedCache } from './bounded-cache.js';
import { comparisonOf, hashOfLooks } from './screen-comparison.js';
import { textOf, versionPattern } from './design.js';
import { findDirection, readFiles, type Place, type WorkspaceDeps } from './direction-files.js';
import { inParallel } from './in-parallel.js';

export interface CarryDeps {
  designs: Pick<DesignStore, 'design' | 'version'>;
  blobs: Pick<BlobStore, 'read' | 'put'>;
  results: Pick<ResultStore, 'find'>;
  runtime: Pick<Runtime, 'now'>;
}

/* A version's files never change, so what was made of them holds: by version ids, screen and state. */
const hashes = sharedCache<string>(megabytes(4), (_, key) => entryBytes(key) + 50);
/** What a pair of versions needs for a screen's state: nothing, these comparisons, or nothing will do. */
type Verdict = 'holds' | 'changed' | string[];
const verdicts = boundedCache<string, Verdict>(megabytes(10), (v, key) =>
  Array.isArray(v) ? v.reduce((sum, name) => sum + 30 + name.length, entryBytes(key)) : entryBytes(key),
);

type Version = Pick<DesignVersion, 'id' | 'seq'>;

/** The files of the versions asked for, each read once, with what has been made of their texts:
    most files are the same from one version to the next, so each is parsed once for all of them. */
export function reader(deps: CarryDeps, project: string) {
  const read = new Map<string, Promise<Files>>();
  const memo = newMemo();
  const load = async (id: string): Promise<Files> => {
    const found = await deps.designs.version(project, id);
    const files = await inParallel(found?.files ?? [], async (f) => [f.path, await textOf(deps, f.sha256)] as const);
    return new Map(files);
  };
  const files = (id: string) => {
    const known = read.get(id) ?? load(id);
    read.set(id, known);
    return known;
  };
  return Object.assign(files, { memo });
}

type Read = ReturnType<typeof reader>;

/* What is made of a version's files for every screen, for as long as they are held. */
const readVersions = new WeakMap<Files, ReadVersion>();

export function versionOf(files: Files, memo: Memo): ReadVersion {
  const version = readVersions.get(files) ?? readVersion(files, memo);
  readVersions.set(files, version);
  return version;
}

type DifferDeps = CarryDeps & WorkspaceDeps;

/** Keeps a screen's hash that a comparison of two versions made. */
export const knownHash = (version: string, screen: string, hash: string) => hashes.set(`${version}|${screen}`, hash);

/** A hash of what the screen is made of in a version. Other requests are answered before each one
    that has to be made. */
export async function hashOf(read: Read, version: string, screen: string): Promise<string> {
  return hashes(`${version}|${screen}`, async () => {
    const files = await read(version);
    await setImmediate();
    const look = looksOf(versionOf(files, read.memo), screen);
    const hash = hashOfLooks(look);
    stateHashes(hash, () => look, read.memo);
    return hash;
  });
}

async function verdictOf(
  read: Read,
  { from, to }: { from: string; to: string },
  { screen, state }: { screen: string; state: string },
): Promise<Verdict> {
  const key = `${from}|${to}|${screen}|${state}`;
  let found = verdicts.get(key);
  if (found === undefined) {
    const at = { before: await hashOf(read, from, screen), after: await hashOf(read, to, screen) };
    const files = { before: await read(from), after: await read(to) };
    const fingerprint = (side: 'before' | 'after') =>
      stateHashes(at[side], () => looksOf(versionOf(files[side], read.memo), screen), read.memo).get(state);
    const before = at.before === at.after ? undefined : fingerprint('before');
    const holds = at.before === at.after || (before !== undefined && before === fingerprint('after'));
    found = holds ? 'holds' : (comparisonsFor(files, { screen, state }, at) ?? 'changed');
    verdicts.set(key, found);
  }
  return found;
}

const isSame = (body: string) => (JSON.parse(body) as { same?: unknown }).same === true;

/** The approvals made at a version before `shown`: those that would carry to it. */
export async function carriedOver(
  deps: CarryDeps,
  project: string,
  shown: Version,
  decisions: readonly StateDecision[],
) {
  const seqs = new Map<string, number | undefined>();
  const earlier: StateDecision[] = [];
  for (const decision of decisions) {
    const { version } = decision;
    if (decision.decision !== 'approved' || version === shown.id) continue;
    if (!seqs.has(version)) seqs.set(version, (await deps.designs.version(project, version))?.seq);
    const seq = seqs.get(version);
    // An approval made at a later version is not one carried here.
    if (seq !== undefined && seq < shown.seq) earlier.push(decision);
  }
  return earlier;
}

/** What the kept comparisons of these names found: the same or not; nothing for one not kept. One
    not made by the rule of today that was found the same by the one before is still the same. */
export async function findings(deps: CarryDeps, project: string, names: string[]): Promise<Map<string, boolean>> {
  if (names.length === 0) return new Map();
  const held = new Map(names.map((name) => [heldName(name), name]));
  const found = await deps.results.find(project, [...names, ...held.keys()], deps.runtime.now());
  const out = new Map(found.filter((r) => !held.has(r.name)).map((r) => [r.name, isSame(r.body)]));
  for (const r of found) {
    const name = held.get(r.name);
    if (name !== undefined && !out.has(name) && isSame(r.body)) out.set(name, true);
  }
  return out;
}

/** States, each as `screen/state`. */
export interface Lapsed {
  /** Those whose approval does not hold at the version. */
  lapsed: Set<string>;
  /** Those of them that only wait for a comparison nobody has made yet. */
  pending: Set<string>;
}

/** Of the states approved at a version before `shown`, those whose approval does not carry to it. */
export async function lapsedApprovals(
  deps: CarryDeps,
  project: string,
  shown: Version,
  decisions: readonly StateDecision[],
): Promise<Lapsed> {
  const read = reader(deps, project);
  const out: Lapsed = { lapsed: new Set(), pending: new Set() };
  const needed: { key: string; names: string[] }[] = [];
  for (const { version, screen, state } of await carriedOver(deps, project, shown, decisions)) {
    const verdict = await verdictOf(read, { from: version, to: shown.id }, { screen, state });
    const key = stateKey(screen, state);
    if (verdict === 'changed') out.lapsed.add(key);
    else if (verdict !== 'holds') needed.push({ key, names: verdict });
  }
  const same = await findings(
    deps,
    project,
    needed.flatMap((n) => n.names),
  );
  for (const { key, names } of needed) {
    if (names.every((name) => same.get(name) === true)) continue;
    out.lapsed.add(key);
    if (!names.some((name) => same.get(name) === false)) out.pending.add(key);
  }
  return out;
}

/** The version compared, the design's own or a direction's checkpoint, and how to read it. */
async function nowOf(deps: DifferDeps, read: Read, { project, direction }: Place, version: string) {
  if (direction === undefined) {
    const found = await deps.designs.version(project, version);
    if (!found) return fail(404, 'version_not_found', 'No such version of this design.');
    return { ok: true as const, value: { id: found.id, files: () => filesOf(read(found.id)) } };
  }
  if (!versionPattern.test(version)) return fail(400, 'invalid_request', 'Need a version id or head.');
  const found = await findDirection(deps, project, direction);
  if (!found.ok) return found;
  const checkpoint = await deps.directions.version(project, direction, version);
  if (!checkpoint) return fail(404, 'version_not_found', 'No such version of this direction.');
  const files = async (): Promise<Outcome<Files>> => {
    const all = await readFiles(deps, { project, direction }, checkpoint.id);
    return all.ok ? { ok: true, value: new Map(all.value.files.map((f) => [f.path, f.text])) } : all;
  };
  return { ok: true as const, value: { id: checkpoint.id, files } };
}

const filesOf = async (files: Promise<Files>): Promise<Outcome<Files>> => ({ ok: true, value: await files });

/** The screens of `version` that may look different from `against`, with what each is made of.
    With a direction, `version` is that direction's; `against` is always the design's. */
export async function differingFrom(
  deps: DifferDeps,
  place: Place,
  { version, against, states }: { version: string; against: string; states?: boolean },
): Promise<Outcome<DesignDiffersResponse>> {
  const { project } = place;
  if (!(await deps.designs.design(project))) return fail(404, 'project_not_found', 'No such design.');
  if (!versionPattern.test(against)) return fail(400, 'invalid_request', 'Need a version id or head.');
  const then = await deps.designs.version(project, against);
  if (!then) return fail(404, 'version_not_found', 'No such version of this design.');
  const read = reader(deps, project);
  const now = await nowOf(deps, read, place, version);
  if (!now.ok) return now;
  const found = await comparisonOf(`${project}|${then.id}|${now.value.id}`, async () => {
    const after = await now.value.files();
    return after.ok ? { ok: true, value: [await read(then.id), after.value] as const } : after;
  });
  if (!found.ok) return found;
  // Earlier clients validate a closed response schema.
  const screens = states
    ? found.value.screens
    : found.value.screens.map(({ screen, before, after, moved }) => ({
        screen,
        before,
        after,
        ...(moved ? { moved } : {}),
      }));
  return { ok: true, value: { screens } };
}
