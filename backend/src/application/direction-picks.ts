/* The next version made from picks (domain/picks.ts): one step, all or none. A dry run answers what
   the step would also change, or why it cannot be taken, and writes nothing. */
import type { DesignPicksRequest, DesignPicksResponse } from '@beetle-design/contracts';
import { brokenByMerge, mergeConflicts } from '../domain/direction.js';
import { designProblems } from '../domain/design.js';
import { alsoChanged, clashes, takenFrom, withTaken, type Picked, type Taken } from '../domain/picks.js';
import { fail, type Outcome } from '../domain/upload.js';
import { ensureStored, storeFiles, withoutFiles } from './design.js';
import { noDirection, openDirection, readFiles, type VersionFiles } from './direction-files.js';
import { differsOf, headMoved, invalid, type DirectionDeps } from './directions.js';

type Shas = Map<string, string>;

const shas = ({ files }: VersionFiles): Shas => new Map(files.map((f) => [f.path, f.sha256]));
const texts = ({ files }: VersionFiles) => new Map(files.map((f) => [f.path, f.text]));

/** A picked direction as read, with the blobs it started from and has now. */
interface Read extends Picked {
  head: string;
  start: Shas;
  shas: Shas;
}

interface Wanted {
  id: string;
  screens: Set<string>;
  /** The head the person saw, when they said. */
  seen: string | undefined;
}

async function readPicked(deps: DirectionDeps, project: string, { id, screens, seen }: Wanted): Promise<Outcome<Read>> {
  const found = await openDirection(deps, project, id);
  if (!found.ok) return found;
  const { name, from, head } = found.value;
  if (seen !== undefined && seen !== head.id) return headMoved(`“${name}” changed after you saw it. Look at it again.`);
  const differs = await differsOf(deps, project, found.value);
  const other = [...screens].filter((screen) => !differs.includes(screen));
  if (other.length)
    return fail(400, 'invalid_request', `“${name}” does not change: ${other.join(', ')}. Nothing was changed.`);
  const checkpoint = await deps.directions.version(project, id, head.id);
  if (!checkpoint) return noDirection();
  const start = await readFiles(deps, { project }, from.id);
  if (!start.ok) return start;
  const mine = await readFiles(deps, { project, direction: id }, head.id);
  if (!mine.ok) return mine;
  const value = { id, name, screens, changes: checkpoint.changes, head: head.id };
  return { ok: true, value: { ...value, files: texts(mine.value), start: shas(start.value), shas: shas(mine.value) } };
}

async function readAll(deps: DirectionDeps, project: string, { picks, heads }: DesignPicksRequest) {
  const wanted = new Map<string, Set<string>>();
  for (const [screen, id] of Object.entries(picks)) wanted.set(id, (wanted.get(id) ?? new Set()).add(screen));
  const read: Read[] = [];
  // One at a time: each reads two sets of files.
  for (const [id, screens] of wanted) {
    const one = await readPicked(deps, project, { id, screens, seen: heads?.[id] });
    if (!one.ok) return one;
    read.push(one.value);
  }
  return { ok: true as const, value: read };
}

function refused(code: string, message: string, problems: { path: string; message: string }[]) {
  const failure = fail(409, code, `${message} Nothing was changed.`);
  failure.failure.problems = problems.slice(0, 50);
  return failure;
}

const listed = (problems: { path: string; message: string }[]) =>
  problems.map((p) => `${p.path} ${p.message}`).join('; ');

/** Two picks that cannot both be had, or a pick and a change the design made since. */
function conflictsOf(design: Shas, read: readonly Read[], taken: readonly Taken[]) {
  const between = clashes(taken).map(({ path, names }) => ({
    path,
    message: `changed differently by ${names.map((name) => `“${name}”`).join(' and ')}`,
  }));
  if (between.length)
    return refused('picks_conflict', `These picks cannot be put together: ${listed(between)}.`, between);
  const since = read.flatMap((from) => {
    const mine = taken.filter((t) => t.from.id === from.id).map((t) => t.change);
    return mergeConflicts(from.start, design, mine).map((path) => ({
      path,
      message: `changed in the design and in “${from.name}”`,
    }));
  });
  return since.length ? refused('merge_conflict', `Changed since it started: ${listed(since)}.`, since) : undefined;
}

/** The design's head with the picks in it, or why they cannot be put together. */
async function merge(deps: DirectionDeps, project: string, request: DesignPicksRequest) {
  const design = await readFiles(deps, { project }, 'head');
  if (!design.ok) return design;
  const designHead = design.value.version.id;
  if (designHead !== request.base)
    return headMoved(`The design's head is ${designHead}: it changed after you saw it. Look at it again.`);
  const read = await readAll(deps, project, request);
  if (!read.ok) return read;
  const theirs = texts(design.value);
  const taken = takenFrom(theirs, read.value);
  const conflict = conflictsOf(shas(design.value), read.value, taken);
  if (conflict) return conflict;
  const merged = withTaken(theirs, taken);
  const files = [...merged].map(([path, text]) => ({ path, text }));
  const checks = designProblems(files);
  const problems = checks.length ? checks : brokenByMerge(merged, theirs, ...read.value.map((r) => r.files));
  if (problems.length) return invalid(problems);
  // The design's head or a direction's names every one of them, so none is stored again.
  const named = new Set([shas(design.value), ...read.value.map((r) => r.shas)].flatMap((of) => [...of.values()]));
  const also = alsoChanged(theirs, read.value, taken);
  return { ok: true as const, value: { files, named, designHead, read: read.value, also } };
}

const titled = (id: string) => id.charAt(0).toUpperCase() + id.slice(1).replaceAll('-', ' ');

function messageOf(picks: DesignPicksRequest['picks'], read: readonly Read[]): string {
  const names = new Map(read.map((r) => [r.id, r.name]));
  const said = Object.entries(picks).map(([screen, id]) => `${titled(screen)} from “${names.get(id as string)}”`);
  const message = `Made from picks: ${said.join(', ')}`;
  return message.length > 500 ? `${message.slice(0, 499)}…` : message;
}

export interface UsePicks {
  request: DesignPicksRequest;
  by: string;
}

/** Makes the picks the design's next named version and closes the other open directions. */
export async function useDirectionPicks(
  deps: DirectionDeps,
  project: string,
  { request, by }: UsePicks,
): Promise<Outcome<DesignPicksResponse>> {
  const merged = await merge(deps, project, request);
  if (!merged.ok) return merged;
  const { files, named, designHead, read, also } = merged.value;
  if (request.dryRun) return { ok: true, value: { version: null, also } };
  const stored = await storeFiles(deps, files, named);
  const version = {
    id: deps.runtime.newId(),
    named: true,
    message: messageOf(request.picks, read),
    by,
    at: deps.runtime.now().toISOString(),
    files: stored.map(({ path, sha256, size }) => ({ path, sha256, size })),
  };
  const used = read.map(({ id, head }) => ({ id, head }));
  const result = await deps.directions.use(project, used, { designHead, version });
  if (result !== 'used') return headMoved('The design or a variant changed while this was being made; try again.');
  await ensureStored(deps, stored);
  const added = await deps.designs.version(project, version.id);
  if (!added) return fail(404, 'project_not_found', 'No such design.');
  return { ok: true, value: { version: withoutFiles(added) as NonNullable<DesignPicksResponse['version']>, also } };
}
