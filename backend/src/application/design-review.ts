/* Comments, decisions (D2 step 4) and sorted content breaks (D4) on a design: small operations per item. The installation
   stamps ids, times and authors, and checks each anchor against the version it names. */
import type {
  DesignComment,
  DesignCommentRequest,
  DesignDecision,
  DesignDecisionRequest,
  DesignReviewResponse,
  DesignSorted,
  DesignSortRequest,
} from '@beetle-design/contracts';
import {
  anchorProblems,
  commentSteps,
  designReviewLimits,
  isUnfixed,
  mayRewrite,
  missingIn,
  reviewActors,
  screenStatuses,
  sortProblems,
  onScreen,
  statesOf,
  stepComment,
  type CommentStep,
} from '../domain/design-review.js';
import { elementsOf } from '../domain/design-html.js';
import { describeProblem, type DesignProblem } from '../domain/design.js';
import { peopleOf, type Directory } from '../domain/people.js';
import type { Actor } from '../domain/review.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { DesignVersion } from '../ports/design-store.js';
import type { DesignReviewStore, Removing } from '../ports/design-review-store.js';
import type { ResultStore } from '../ports/result-store.js';
import { boundedCache } from './bounded-cache.js';
import { lapsedApprovals } from './carried-approvals.js';
import {
  directionClosed,
  findDirection,
  noDirection,
  readFiles,
  type Place,
  type WorkspaceDeps,
} from './direction-files.js';
import { partsOf, type Parts } from '../domain/handoff-parts.js';

export interface DesignReviewDeps extends WorkspaceDeps {
  designReviews: DesignReviewStore;
  results: ResultStore;
  directory: (actors: Iterable<string>) => Promise<Directory>;
}

const missing = () => fail(404, 'project_not_found', 'No such design.');

const refused = (error: 'comment_refused' | 'decision_refused' | 'sort_refused', problems: DesignProblem[]) => {
  // A problem with no place in the request says only its message.
  const said = problems.map((p) => (p.path === '/' ? p.message : describeProblem(p)));
  const failure = fail(422, error, `Nothing was changed: ${said.join('; ')}`);
  failure.failure.problems = problems;
  return failure;
};

const unknownVersion = (version: string, { direction }: Place) => ({
  path: '/',
  message: `version ${version} is not a version of this ${direction === undefined ? 'design' : 'direction'}`,
});

/** Why the place is not there: not a design, or no such direction of it. */
async function absent(deps: DesignReviewDeps, { project, direction }: Place) {
  if (direction === undefined) return (await deps.designs.design(project)) ? undefined : missing();
  const found = await findDirection(deps, project, direction);
  return found.ok ? undefined : found;
}

/* Element ids by a file's hash: a file never changes, and the panel asks every few seconds. */
const elementIds = boundedCache<string, ReadonlySet<string>>(100_000, (ids) => ids.size + 1);

function idsIn(files: readonly { path: string; sha256: string; text: string }[]) {
  return (path: string): ReadonlySet<string> => {
    const file = files.find((f) => f.path === path);
    if (!file) return new Set();
    const cached = elementIds.get(file.sha256);
    if (cached) return cached;
    const ids = new Set(elementsOf(file.text).flatMap((e) => (e.id === undefined ? [] : [e.id])));
    elementIds.set(file.sha256, ids);
    return ids;
  };
}

/** What each screen draws by address, read when a comment first asks. */
function addressesIn(files: ReadonlyMap<string, string>) {
  const read = new Map<string, Parts['addresses']>();
  return (screen: string): Parts['addresses'] => {
    const known = read.get(screen) ?? partsOf(files, screen).addresses;
    read.set(screen, known);
    return known;
  };
}

/** What the head version says of the comments: each screen's status, and those no screen shows. */
async function atHead(
  deps: DesignReviewDeps,
  at: Place,
  review: Pick<DesignReviewResponse, 'comments' | 'decisions'>,
): Promise<Outcome<Pick<DesignReviewResponse, 'statuses' | 'gone' | 'lapsed'> & { screens: Set<string> }>> {
  const read = await readFiles(deps, at, 'head');
  if (!read.ok) return read;
  const { files } = read.value;
  const texts = new Map(files.map((f) => [f.path, f.text]));
  const screens = screensIn(texts);
  const places = { elements: idsIn(files), drawn: addressesIn(texts) };
  const gone = review.comments.flatMap((c) => {
    const missing = missingIn(screens, places, c);
    return missing ? [{ comment: c.id, missing }] : [];
  });
  return { ok: true, value: { screens, gone, ...(await standing(deps, at, review, read.value.version)) } };
}

const screensIn = (files: ReadonlyMap<string, string>) =>
  new Set(Object.keys((JSON.parse(files.get('states.json') ?? '{}') as { screens?: object }).screens ?? {}));

/** Each screen's status at a version: an approval that does not carry there counts for nothing. */
async function standing(
  deps: DesignReviewDeps,
  at: Place,
  review: Pick<DesignReviewResponse, 'comments' | 'decisions'>,
  version: DesignVersion,
): Promise<Pick<DesignReviewResponse, 'statuses' | 'lapsed'>> {
  const read = await readFiles(deps, at, version.id);
  const screens = read.ok ? screensIn(new Map(read.value.files.map((f) => [f.path, f.text]))) : new Set<string>();
  // A direction takes no decision.
  const decisions = at.direction === undefined ? review.decisions : [];
  const { lapsed } = await lapsedApprovals(deps, at.project, version, decisions);
  const holding = review.decisions.filter((d) => !lapsed.has(d.screen));
  return {
    statuses: screenStatuses(screens, review.comments, holding),
    lapsed: [...lapsed].filter((id) => screens.has(id)).sort(),
  };
}

/** The comments, decisions and sorted breaks of the design, or a direction's comments, optionally one
    screen's, with each screen's status and the people they name. */
export async function readDesignReview(
  deps: DesignReviewDeps,
  at: Place,
  { screen, you, version }: { screen: string | undefined; you: string; version?: string | undefined },
): Promise<Outcome<DesignReviewResponse>> {
  const gone = await absent(deps, at);
  if (gone) return gone;
  const review = await deps.designReviews.read(at.project, at.direction);
  const head = await atHead(deps, at, review);
  if (!head.ok) return head;
  // An older version is asked for by the page that shows it: approvals stand as they do there.
  const older = version === undefined ? undefined : await readFiles(deps, at, version);
  const stands = older?.ok ? await standing(deps, at, review, older.value.version) : head.value;
  const here = <T extends { screen: string }>(list: T[]) =>
    screen === undefined ? list : list.filter((x) => x.screen === screen);
  const comments = screen === undefined ? review.comments : review.comments.filter((c) => onScreen(c, screen));
  const decisions = here(review.decisions);
  const sorted = here(review.sorted);
  const shown = new Set(comments.map((c) => c.id));
  const actors = reviewActors(comments, decisions, sorted);
  const people = peopleOf(actors, await deps.directory(actors));
  const statuses = Object.fromEntries(
    Object.entries(stands.statuses).filter(([id]) => screen === undefined || id === screen),
  );
  const lapsed = stands.lapsed.filter((id) => screen === undefined || id === screen);
  const value = { comments, decisions, sorted, statuses, lapsed, people, you };
  return { ok: true, value: { ...value, gone: head.value.gone.filter((g) => shown.has(g.comment)) } };
}

/** The files of a version of the place; undefined when it has no such version. */
async function versionFiles(deps: DesignReviewDeps, at: Place, version: string) {
  const read = await readFiles(deps, at, version);
  return read.ok ? new Map(read.value.files.map((f) => [f.path, f.text])) : undefined;
}

export async function addDesignComment(
  deps: DesignReviewDeps,
  at: Place,
  actor: Actor,
  request: DesignCommentRequest,
): Promise<Outcome<DesignComment>> {
  const gone = await absent(deps, at);
  if (gone) return gone;
  const files = await versionFiles(deps, at, request.version);
  if (!files) return refused('comment_refused', [unknownVersion(request.version, at)]);
  const problems = anchorProblems(files, request);
  if (problems.length) return refused('comment_refused', problems);
  const comment: DesignComment = {
    id: `c${deps.runtime.newId().slice(0, 12)}`,
    ...request,
    status: 'open',
    at: deps.runtime.now().toISOString(),
    by: actor.name,
  };
  const added = await deps.designReviews.add(at.project, comment, designReviewLimits.comments, at.direction);
  if (added === 'missing') return at.direction === undefined ? missing() : noDirection();
  if (added === 'closed') return directionClosed();
  if (added === 'full')
    return refused('comment_refused', [
      { path: '/', message: `there are ${designReviewLimits.comments} comments here already` },
    ]);
  return { ok: true, value: comment };
}

const noComment = () => fail(404, 'comment_not_found', 'No such comment here.');
const notAuthor = () => fail(403, 'not_author', 'Only its author edits or deletes a comment.');
const comment422 = (message: string) => refused('comment_refused', [{ path: '/', message }]);

/** Why the step was not this writer's to take on this comment. */
function stepRefusal(comment: DesignComment, kind: CommentStep['kind'] | 'delete', by: string) {
  const rewrite = kind === 'edit' || kind === 'delete';
  if (rewrite && comment.by !== by) return notAuthor();
  const done = kind === 'delete' ? 'deleted' : commentSteps[kind];
  if (kind === 'resolve' && isUnfixed(comment))
    return comment422(
      `comment ${comment.id} is ${comment.status}; only its author or an Admin, signed in, resolves it before it is fixed`,
    );
  return comment422(`comment ${comment.id} is ${comment.status}; it cannot be ${done}`);
}

/** Why a fix cannot say this: a version the place does not have, or a spot that version lacks. */
async function fixRefusal(deps: DesignReviewDeps, at: Place, step: CommentStep) {
  if (step.kind !== 'fix') return undefined;
  const files = await versionFiles(deps, at, step.version);
  if (!files) return refused('comment_refused', [unknownVersion(step.version, at)]);
  const problems = step.place ? anchorProblems(files, step.place) : [];
  return problems.length ? refused('comment_refused', problems) : undefined;
}

/** Marks a comment fixed, resolved or reopened, or rewrites its words. */
export async function changeDesignComment(
  deps: DesignReviewDeps,
  at: Place,
  { id, step }: { id: string; step: CommentStep },
  actor: Actor,
): Promise<Outcome<DesignComment>> {
  if (step.kind === 'fix' && !actor.fixes) return fail(403, 'agent_only', 'Only an agent does that, with its token.');
  const gone = (await absent(deps, at)) ?? (await fixRefusal(deps, at, step));
  if (gone) return gone;
  const when = deps.runtime.now().toISOString();
  const result = await deps.designReviews.change(
    at.project,
    id,
    (c) => stepComment(c, step, actor, when),
    at.direction,
  );
  if (result.kind === 'missing') return noComment();
  if (result.kind === 'closed') return directionClosed();
  if (result.kind === 'refused') return stepRefusal(result.comment, step.kind, actor.name);
  return { ok: true, value: result.comment };
}

/** Deletes the writer's own comment while it is not fixed or resolved. */
export async function deleteDesignComment(
  deps: DesignReviewDeps,
  at: Place,
  { id, record }: { id: string; record: Removing['record'] },
  actor: Actor,
): Promise<Outcome<undefined>> {
  const gone = await absent(deps, at);
  if (gone) return gone;
  const removing = { allowed: (c: DesignComment) => mayRewrite(c, actor), record };
  const result = await deps.designReviews.remove(at.project, id, removing, at.direction);
  if (result.kind === 'missing') return noComment();
  if (result.kind === 'closed') return directionClosed();
  if (result.kind === 'refused') return stepRefusal(result.comment, 'delete', actor.name);
  return { ok: true, value: undefined };
}

/** Why what is said of a screen cannot name that comment. */
async function notOnScreen(
  deps: DesignReviewDeps,
  project: string,
  screen: string,
  id: string | undefined,
): Promise<DesignProblem | undefined> {
  if (id === undefined) return undefined;
  const comment = await deps.designReviews.comment(project, id);
  return comment?.screen === screen ? undefined : { path: '/', message: `screen ${screen} has no comment ${id}` };
}

export async function decideDesignScreen(
  deps: DesignReviewDeps,
  project: string,
  screen: string,
  actor: Actor,
  request: DesignDecisionRequest,
): Promise<Outcome<DesignDecision>> {
  if (!(await deps.designs.design(project))) return missing();
  const version = await deps.designs.version(project, request.version);
  const files = version && (await versionFiles(deps, { project }, request.version));
  if (!files) return refused('decision_refused', [unknownVersion(request.version, { project })]);
  if (version.name === null) return fail(409, 'not_named', 'Decisions are for named versions.');
  if (!statesOf(files, screen))
    return refused('decision_refused', [{ path: 'states.json', message: `has no screen ${screen}` }]);
  const decision: DesignDecision = {
    screen,
    ...request,
    decidedAt: deps.runtime.now().toISOString(),
    decidedBy: actor.name,
  };
  if ((await deps.designReviews.decide(project, decision)) === 'missing') return missing();
  return { ok: true, value: decision };
}

export async function clearDesignDecision(
  deps: DesignReviewDeps,
  project: string,
  screen: string,
): Promise<Outcome<undefined>> {
  if (!(await deps.designs.design(project))) return missing();
  await deps.designReviews.clear(project, screen);
  return { ok: true, value: undefined };
}

/** Sorts a content value that breaks a screen, replacing what was said of the same field and problem. */
export async function sortDesignBreak(
  deps: DesignReviewDeps,
  project: string,
  actor: Actor,
  request: DesignSortRequest,
): Promise<Outcome<DesignSorted>> {
  if (!(await deps.designs.design(project))) return missing();
  const files = await versionFiles(deps, { project }, request.version);
  if (!files) return refused('sort_refused', [unknownVersion(request.version, { project })]);
  const problems = sortProblems(files, request);
  if (problems.length) return refused('sort_refused', problems);
  const problem = await notOnScreen(deps, project, request.screen, request.comment);
  if (problem) return refused('sort_refused', [problem]);
  const sorted: DesignSorted = {
    id: `s${deps.runtime.newId().slice(0, 12)}`,
    ...request,
    at: deps.runtime.now().toISOString(),
    by: actor.name,
  };
  const done = await deps.designReviews.sort(project, sorted, designReviewLimits.sorted);
  if (done === 'missing') return missing();
  if (done === 'full')
    return refused('sort_refused', [
      { path: '/', message: `the design has ${designReviewLimits.sorted} sorted breaks already` },
    ]);
  return { ok: true, value: sorted };
}

/** The break is listed again. The comment of a bug stays. */
export async function unsortDesignBreak(
  deps: DesignReviewDeps,
  project: string,
  id: string,
): Promise<Outcome<undefined>> {
  if (!(await deps.designs.design(project))) return missing();
  await deps.designReviews.unsort(project, id);
  return { ok: true, value: undefined };
}
