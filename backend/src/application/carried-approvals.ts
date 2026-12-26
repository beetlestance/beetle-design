/* A screen's approval holds in a later version while nothing the screen is made of changed, or
   while every drawing of it was compared in a browser and found the same
   (docs/system/designs.md#approvals-that-carry). Decided here, from kept comparisons, never from
   what a page says of itself. */
import { createHash } from 'node:crypto';
import type { DesignDecision, DesignDiffersResponse } from '@beetle-design/contracts';
import { comparisonsFor } from '../domain/approval-carry.js';
import type { Files } from '../domain/handoff-parts.js';
import { looksOf } from '../domain/screen-differs.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { DesignStore, DesignVersion } from '../ports/design-store.js';
import type { ResultStore } from '../ports/result-store.js';
import type { Runtime } from '../ports/runtime.js';
import { boundedCache } from './bounded-cache.js';
import { textOf, versionPattern } from './design.js';
import { inParallel } from './in-parallel.js';

export interface CarryDeps {
  designs: Pick<DesignStore, 'design' | 'version'>;
  blobs: Pick<BlobStore, 'read' | 'put'>;
  results: Pick<ResultStore, 'find'>;
  runtime: Pick<Runtime, 'now'>;
}

/* A version's files never change, so what was made of them holds: by version ids and screen. */
const hashes = boundedCache<string, string>(100_000);
/** What a pair of versions needs for a screen: nothing, these comparisons, or nothing will do. */
type Verdict = 'holds' | 'changed' | string[];
const verdicts = boundedCache<string, Verdict>(200_000, (v) => (Array.isArray(v) ? v.length + 1 : 1));

type Version = Pick<DesignVersion, 'id' | 'seq'>;

/** The files of the versions asked for, each read once. */
function reader(deps: CarryDeps, project: string) {
  const read = new Map<string, Promise<Files>>();
  const load = async (id: string): Promise<Files> => {
    const found = await deps.designs.version(project, id);
    const files = await inParallel(found?.files ?? [], async (f) => [f.path, await textOf(deps, f.sha256)] as const);
    return new Map(files);
  };
  return (id: string) => {
    const known = read.get(id) ?? load(id);
    read.set(id, known);
    return known;
  };
}

type Read = ReturnType<typeof reader>;

/** A hash of what the screen is made of in a version. */
async function hashOf(read: Read, version: string, screen: string): Promise<string> {
  const key = `${version}|${screen}`;
  let found = hashes.get(key);
  if (found === undefined) {
    found = createHash('sha256')
      .update(looksOf(await read(version), screen))
      .digest('hex')
      .slice(0, 32);
    hashes.set(key, found);
  }
  return found;
}

async function verdictOf(read: Read, from: string, to: string, screen: string): Promise<Verdict> {
  const key = `${from}|${to}|${screen}`;
  let found = verdicts.get(key);
  if (found === undefined) {
    const at = { before: await hashOf(read, from, screen), after: await hashOf(read, to, screen) };
    const files = { before: await read(from), after: await read(to) };
    found = at.before === at.after ? 'holds' : (comparisonsFor(files, screen, at) ?? 'changed');
    verdicts.set(key, found);
  }
  return found;
}

const isSame = (body: string) => (JSON.parse(body) as { same?: unknown }).same === true;

/** The approvals made at a version before `shown`: those that would carry to it. */
async function carriedOver(deps: CarryDeps, project: string, shown: Version, decisions: readonly DesignDecision[]) {
  const seqs = new Map<string, number | undefined>();
  const earlier: DesignDecision[] = [];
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

/** Of these comparisons, those that found the two drawn the same. */
async function foundSame(deps: CarryDeps, project: string, names: string[]): Promise<Set<string>> {
  if (names.length === 0) return new Set();
  const found = await deps.results.find(project, names, deps.runtime.now());
  return new Set(found.filter((r) => isSame(r.body)).map((r) => r.name));
}

/** Of the screens approved at a version before `shown`, those whose approval does not carry to it. */
export async function lapsedApprovals(
  deps: CarryDeps,
  project: string,
  shown: Version,
  decisions: readonly DesignDecision[],
): Promise<Set<string>> {
  const read = reader(deps, project);
  const lapsed = new Set<string>();
  const needed: { screen: string; names: string[] }[] = [];
  for (const { version, screen } of await carriedOver(deps, project, shown, decisions)) {
    const verdict = await verdictOf(read, version, shown.id, screen);
    if (verdict === 'changed') lapsed.add(screen);
    else if (verdict !== 'holds') needed.push({ screen, names: verdict });
  }
  const names = needed.flatMap((n) => n.names);
  const same = await foundSame(deps, project, names);
  for (const n of needed) if (!n.names.every((name) => same.has(name))) lapsed.add(n.screen);
  return lapsed;
}

const screensIn = (files: Files) =>
  Object.keys((JSON.parse(files.get('states.json') ?? 'null') as { screens?: object } | null)?.screens ?? {});

/** The screens of `version` that may look different from `against`, with what each is made of. */
export async function differingFrom(
  deps: CarryDeps,
  project: string,
  { version, against }: { version: string; against: string },
): Promise<Outcome<DesignDiffersResponse>> {
  if (!(await deps.designs.design(project))) return fail(404, 'project_not_found', 'No such design.');
  if (!versionPattern.test(against)) return fail(400, 'invalid_request', 'Need a version id or head.');
  const [now, then] = [await deps.designs.version(project, version), await deps.designs.version(project, against)];
  if (!now || !then) return fail(404, 'version_not_found', 'No such version of this design.');
  const read = reader(deps, project);
  const before = new Set(screensIn(await read(then.id)));
  const screens: DesignDiffersResponse['screens'] = [];
  for (const screen of screensIn(await read(now.id))) {
    const after = await hashOf(read, now.id, screen);
    const was = before.has(screen) ? await hashOf(read, then.id, screen) : null;
    if (was !== after) screens.push({ screen, before: was, after });
  }
  return { ok: true, value: { screens } };
}
