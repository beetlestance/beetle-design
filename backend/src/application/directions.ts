/* Directions (D5): named alternatives to a design. Starting, reading and closing them, making one the
   design's next version by whole file, and removing one that is no longer open. */
import { brokenByMerge, differingScreens, directionLimits, mergeConflicts, withChanges } from '../domain/direction.js';
import { describeProblem, designProblems, type DesignProblem } from '../domain/design.js';
import { peopleOf, type Directory } from '../domain/people.js';
import type { AuditEvent } from '../domain/audit.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { CommentCounts, DesignReviewStore } from '../ports/design-review-store.js';
import type { DesignVersion } from '../ports/design-store.js';
import type { Direction } from '../ports/direction-store.js';
import { ensureStored, storeFiles, withoutFiles } from './design.js';
import {
  directionClosed,
  findDirection,
  noDirection,
  openDirection,
  readFiles,
  type VersionFiles,
  type WorkspaceDeps,
} from './direction-files.js';
import { lockKey, type DesignLocks, type Lock } from './design-locks.js';

export interface DirectionDeps extends WorkspaceDeps {
  designReviews: Pick<DesignReviewStore, 'directionCounts'>;
  locks: Pick<DesignLocks, 'held'>;
  directory: (actors: Iterable<string>) => Promise<Directory>;
}

export type DirectionView = Direction & { comments: CommentCounts; editing: Lock[] };

/** The screens each direction changes, as this release judges it, by its head: a checkpoint never
    changes. What was stored with a head may come from an earlier rule. */
const judged = new Map<string, readonly string[]>();
const keptJudged = 500;

export async function differsOf(deps: DirectionDeps, project: string, direction: Direction): Promise<string[]> {
  const key = `${project}/${direction.head.id}`;
  let found = judged.get(key);
  if (!found) {
    const start = await readFiles(deps, { project }, direction.from.id);
    const now = await readFiles(deps, { project, direction: direction.id }, direction.head.id);
    if (!start.ok || !now.ok) return direction.differs;
    found = differingScreens(texts(start.value), texts(now.value));
    judged.set(key, found);
    const [oldest] = judged.keys();
    if (judged.size > keptJudged && oldest !== undefined) judged.delete(oldest);
  }
  return [...found];
}

/** Each direction with its comment counts and who is editing it, and the people they name. */
async function viewsOf(
  deps: DirectionDeps,
  project: string,
  directions: readonly Direction[],
  /** Whose screens are judged again: the open ones of a list, or the one asked for. */
  judge: (direction: Direction) => boolean,
) {
  const counts = await deps.designReviews.directionCounts(project);
  const now = deps.runtime.now();
  const differs: string[][] = [];
  // One at a time: each reads two sets of files.
  for (const direction of directions)
    differs.push(judge(direction) ? await differsOf(deps, project, direction) : direction.differs);
  const views: DirectionView[] = directions.map((direction, i) => ({
    ...direction,
    differs: differs[i] ?? direction.differs,
    comments: counts.get(direction.id) ?? { open: 0, fixed: 0, resolved: 0 },
    editing: deps.locks.held(lockKey(project, direction.id), now),
  }));
  const actors = new Set(directions.flatMap((d) => [d.by, d.head.by, ...(d.closed ? [d.closed.by] : [])]));
  return { views, people: peopleOf(actors, await deps.directory(actors)) };
}

export async function listDirections(deps: DirectionDeps, project: string) {
  if (!(await deps.designs.design(project))) return fail(404, 'project_not_found', 'No such design.');
  const listed = await deps.directions.list(project, directionLimits.listedClosed);
  const { views, people } = await viewsOf(deps, project, listed, (d) => d.state === 'open');
  return { ok: true as const, value: { directions: views, people } };
}

export async function readDirection(deps: DirectionDeps, project: string, id: string) {
  const found = await findDirection(deps, project, id);
  if (!found.ok) return found;
  const { views, people } = await viewsOf(deps, project, [found.value], () => true);
  return { ok: true as const, value: { direction: views[0] as DirectionView, people } };
}

export async function startDirection(
  deps: DirectionDeps,
  project: string,
  { name, sentence, by }: { name: string; sentence: string; by: string },
) {
  if (!(await deps.designs.design(project))) return fail(404, 'project_not_found', 'No such design.');
  const id = deps.runtime.newId();
  const at = deps.runtime.now().toISOString();
  const next = { id, head: deps.runtime.newId(), name, sentence, by, at };
  const result = await deps.directions.create(project, next, directionLimits.open);
  if (result === 'missing') return fail(404, 'project_not_found', 'No such design.');
  if (result === 'full')
    return fail(
      409,
      'too_many_directions',
      `A design has at most ${directionLimits.open} open directions. Close one first.`,
    );
  if (result === 'named')
    return fail(409, 'direction_name_taken', `An open direction is named ${name} already; choose another name.`);
  return readDirection(deps, project, id);
}

export async function closeDirection(deps: DirectionDeps, project: string, id: string, by: string) {
  const found = await findDirection(deps, project, id);
  if (!found.ok) return found;
  const result = await deps.directions.close(project, id, by, deps.runtime.now().toISOString());
  if (result === 'missing') return noDirection();
  if (result === 'closed') return directionClosed();
  return readDirection(deps, project, id);
}

export const headMoved = (what: string) => fail(409, 'head_moved', `${what} Nothing was changed.`);

const directionMoved = (head: string) =>
  headMoved(`The direction's head is ${head}: it changed after you saw it. Look at it again.`);

const shas = ({ files }: VersionFiles) => new Map(files.map((f) => [f.path, f.sha256]));
const texts = ({ files }: VersionFiles) => new Map(files.map((f) => [f.path, f.text]));

function conflicting(files: readonly string[]) {
  const failure = fail(
    409,
    'merge_conflict',
    `Changed in both the design and the direction since it started: ${files.join(', ')}. ` +
      'Nothing was changed. Start a new direction from the design and make the change there.',
  );
  failure.failure.problems = files.map((path) => ({ path, message: 'changed in the design and in the direction' }));
  return failure;
}

export function invalid(problems: DesignProblem[]) {
  const failure = fail(
    422,
    'design_invalid',
    `The merged design is not valid, so nothing was changed: ${problems.map(describeProblem).join('; ')}`,
  );
  failure.failure.problems = problems.slice(0, 50);
  return failure;
}

/** The design's head with the direction's changes, or why the two cannot be put together. */
async function merge(deps: DirectionDeps, project: string, direction: Direction, head: string) {
  const checkpoint = await deps.directions.version(project, direction.id, 'head');
  if (!checkpoint) return noDirection();
  if (checkpoint.id !== head) return directionMoved(checkpoint.id);
  const theirs = await readFiles(deps, { project }, 'head');
  if (!theirs.ok) return theirs;
  const start = await readFiles(deps, { project }, direction.from.id);
  if (!start.ok) return start;
  const mine = await readFiles(deps, { project, direction: direction.id }, head);
  if (!mine.ok) return mine;
  const conflicts = mergeConflicts(shas(start.value), shas(theirs.value), checkpoint.changes);
  if (conflicts.length) return conflicting(conflicts);
  const [design, changed] = [texts(theirs.value), texts(mine.value)];
  const merged = withChanges(design, checkpoint.changes, (path) => changed.get(path) ?? '');
  const files = [...merged].map(([path, text]) => ({ path, text }));
  const checks = designProblems(files);
  const problems = checks.length ? checks : brokenByMerge(merged, design, changed);
  if (problems.length) return invalid(problems);
  // The design's head or the direction's names every one of them, so none is stored again.
  const named = new Set([...shas(theirs.value).values(), ...shas(mine.value).values()]);
  return { ok: true as const, value: { files, named, designHead: theirs.value.version.id } };
}

export interface Use {
  project: string;
  id: string;
  /** The direction's head the person saw. */
  head: string;
  by: string;
}

/** Makes the direction the design's next named version and closes the other open ones. */
export async function useDirection(
  deps: DirectionDeps,
  { project, id, head, by }: Use,
): Promise<Outcome<{ direction: DirectionView; version: DesignVersion }>> {
  const found = await openDirection(deps, project, id);
  if (!found.ok) return found;
  const merged = await merge(deps, project, found.value, head);
  if (!merged.ok) return merged;
  const stored = await storeFiles(deps, merged.value.files, merged.value.named);
  const version = {
    id: deps.runtime.newId(),
    named: true,
    message: `Used the direction “${found.value.name}”: ${found.value.sentence}`,
    by,
    at: deps.runtime.now().toISOString(),
    files: stored.map(({ path, sha256, size }) => ({ path, sha256, size })),
  };
  const result = await deps.directions.use(project, [{ id, head }], { designHead: merged.value.designHead, version });
  if (result === 'missing') return noDirection();
  if (result === 'closed') return directionClosed();
  if (result === 'stale') return headMoved('The direction changed while it was being used; look at it again.');
  if (result === 'moved') return headMoved('The design changed while the direction was being used; try again.');
  await ensureStored(deps, stored);
  const [added, read] = await Promise.all([
    deps.designs.version(project, version.id),
    readDirection(deps, project, id),
  ]);
  if (!read.ok) return read;
  if (!added) return fail(404, 'project_not_found', 'No such design.');
  return { ok: true, value: { direction: read.value.direction, version: withoutFiles(added) } };
}

/** Removes a used or closed direction for good; the unused-files sweep then frees what only it held. */
export async function removeDirection(
  deps: DirectionDeps,
  project: string,
  id: string,
  record: (direction: Direction) => AuditEvent,
): Promise<Outcome<undefined>> {
  const found = await findDirection(deps, project, id);
  if (!found.ok) return found;
  const result = await deps.directions.remove(project, id, record(found.value));
  if (result === 'missing') return noDirection();
  if (result === 'open') return fail(409, 'direction_open', 'Close this direction before removing it.');
  return { ok: true, value: undefined };
}
