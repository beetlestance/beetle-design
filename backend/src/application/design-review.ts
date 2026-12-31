/* Comments, decisions (D2 step 4) and sorted content breaks (D4) on a design: small operations per item. The installation
   stamps ids, times and authors, and checks each anchor against the version it names. */
import { flatOf, flatPath } from '@beetle-design/contracts/folders';
import {
  historyLimit,
  type DesignComment,
  type DesignCommentRequest,
  type DesignReviewResponse,
  type DesignSorted,
  type DesignSortRequest,
  hasOwnWords,
  historyOf,
  repliesNamed,
} from '@beetle-design/contracts';
import {
  anchorProblems,
  commentSteps,
  componentFile,
  designReviewLimits,
  isUnfixed,
  mayRewrite,
  moveProblems,
  reviewActors,
  sortProblems,
  onScreen,
  replyWith,
  stateKey,
  stepComment,
  type CommentStep,
} from '../domain/design-review.js';
import { describeProblem, type DesignProblem } from '../domain/design.js';
import { peopleOf, type Directory } from '../domain/people.js';
import { pageOf, type PageAsked } from '../domain/review-page.js';
import type { Actor } from '../domain/review.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { CommentAddition, DesignReviewStore, Removing } from '../ports/design-review-store.js';
import type { ResultStore } from '../ports/result-store.js';
import { standingShown } from './review-standing.js';
import { stateDecisions } from './state-decisions.js';
import {
  directionClosed,
  findDirection,
  noDirection,
  readFiles,
  type Place,
  type WorkspaceDeps,
} from './direction-files.js';
import { partsOf } from '../domain/handoff-parts.js';

export interface DesignReviewDeps extends WorkspaceDeps {
  designReviews: DesignReviewStore;
  results: ResultStore;
  directory: (actors: Iterable<string>) => Promise<Directory>;
}

export const missing = () => fail(404, 'project_not_found', 'No such design.');

export const refused = (error: 'comment_refused' | 'decision_refused' | 'sort_refused', problems: DesignProblem[]) => {
  // A problem with no place in the request says only its message.
  const said = problems.map((p) => (p.path === '/' ? p.message : describeProblem(p)));
  const failure = fail(422, error, `Nothing was changed: ${said.join('; ')}`);
  failure.failure.problems = problems;
  return failure;
};

export const unknownVersion = (version: string, { direction }: Place) => ({
  path: '/',
  message: `version ${version} is not a version of this ${direction === undefined ? 'design' : 'direction'}`,
});

/** Why the place is not there: not a design, or no such direction of it. */
export async function absent(deps: DesignReviewDeps, { project, direction }: Place) {
  if (direction === undefined) return (await deps.designs.design(project)) ? undefined : missing();
  const found = await findDirection(deps, project, direction);
  return found.ok ? undefined : found;
}

/** What one answer is made at: the head version's id and the stored review. */
export interface ReviewBasis {
  head: string;
  review: Awaited<ReturnType<DesignReviewStore['read']>>;
}

/** The component files a screen of a version draws, also through other components. */
async function componentsOn(
  deps: DesignReviewDeps,
  at: Place,
  { version, screen }: { version: string; screen: string },
): Promise<ReadonlySet<string>> {
  const read = await readFiles(deps, at, version);
  if (!read.ok) return new Set();
  return partsOf(new Map(read.value.files.map((f) => [f.path, f.text])), screen).components;
}

/** The comments, decisions and sorted breaks of the design, or a direction's comments, optionally one
    screen's, with each screen's status and the people they name. A page bounds the comments and
    decisions; the statuses are of all of them. */
export async function readDesignReview(
  deps: DesignReviewDeps,
  at: Place,
  {
    screen,
    you,
    version,
    page,
  }: { screen: string | undefined; you: string; version?: string | undefined; page?: PageAsked | undefined },
  known?: ReviewBasis,
): Promise<Outcome<DesignReviewResponse>> {
  const gone = await absent(deps, at);
  if (gone) return gone;
  const basis = known ?? { head: 'head', review: await deps.designReviews.read(at.project, at.direction) };
  const { review } = basis;
  const found = await standingShown(deps, at, basis, version);
  if (!found.ok) return found;
  const { answeredAt, ...stands } = found.value;
  const here = <T extends { screen: string }>(list: T[]) =>
    screen === undefined ? list : list.filter((x) => x.screen === screen);
  const drawn = screen === undefined ? undefined : await componentsOn(deps, at, { version: answeredAt, screen });
  // A screen's comments, with those on the components it draws.
  const ofScreen = (c: DesignComment) =>
    c.component === undefined ? onScreen(c, screen as string) : drawn?.has(componentFile(c.component)) === true;
  const asked = screen === undefined ? review.comments : review.comments.filter(ofScreen);
  // An approval that came along stands in for what the new place had.
  const came = new Set(stands.moved.map((d) => stateKey(d.screen, d.state)));
  // One for each state: a whole screen's covers only the states its version had, which only the
  // installation reads, so that a state added since is not taken for approved.
  const decided = at.direction === undefined ? await stateDecisions(deps, at.project, review.decisions) : [];
  const stored = decided.filter((d) => !came.has(stateKey(d.screen, d.state)));
  const { comments, decisions, ...paged } = pageOf(asked, here([...stored, ...stands.moved]), page);
  const sorted = here(review.sorted);
  const shown = new Set(comments.map((c) => c.id));
  const approvers = [...stands.parts, ...stands.interactions].flatMap((p) => p.approval?.decidedBy ?? []);
  const actors = new Set([...reviewActors(comments, decisions, sorted), ...approvers]);
  const people = peopleOf(actors, await deps.directory(actors));
  const only = <T>(byScreen: Record<string, T>) =>
    Object.fromEntries(Object.entries(byScreen).filter(([id]) => screen === undefined || id === screen));
  const statuses = only(stands.statuses);
  const stateStatuses = only(stands.stateStatuses);
  const lapsed = stands.lapsed.filter((id) => screen === undefined || id === screen);
  const lapsedStates = only(stands.lapsedStates);
  const changes = { partChanges: here(stands.partChanges), mixedChanges: here(stands.mixedChanges) };
  const { parts, interactions } = stands;
  const standings = { statuses, stateStatuses, lapsed, lapsedStates, parts, interactions, ...changes };
  const value = { comments, decisions, ...paged, sorted, ...standings, people, you };
  return { ok: true, value: { ...value, gone: stands.gone.filter((g) => shown.has(g.comment)) } };
}

/** The files of a version of the place; undefined when it has no such version. */
export async function versionFiles(deps: DesignReviewDeps, at: Place, version: string) {
  const read = await readFiles(deps, at, version);
  return read.ok ? flatOf(new Map(read.value.files.map((f) => [f.path, f.text]))) : undefined;
}

/** An element as a comment keeps it: in its screen or component, whichever file of a folder writes it. */
const asKept = <T extends { file: string }>(element: T): T => ({ ...element, file: flatPath(element.file) });

const takenId = () => comment422('that id is another comment’s; send it with a new one');

/** What a try whose answer was lost saved under this id, as it is: its author changes the words, if
    theirs have changed, as they would any comment of theirs. */
const savedBefore = (saved: DesignComment, by: string): Outcome<DesignComment> =>
  saved.by === by ? { ok: true, value: saved } : takenId();

export async function addDesignComment(
  deps: DesignReviewDeps,
  at: Place,
  actor: Actor,
  request: DesignCommentRequest,
): Promise<Outcome<DesignComment>> {
  const gone = await absent(deps, at);
  if (gone) return gone;
  const { id, ...said } = request;
  // Before the checks of the place: the version it was sent with now may no longer take it.
  const had = id === undefined ? undefined : await deps.designReviews.comment(at.project, id, at.direction);
  if (had) return savedBefore(had, actor.name);
  const files = await versionFiles(deps, at, request.version);
  if (!files) return refused('comment_refused', [unknownVersion(request.version, at)]);
  const pinned = { ...said, element: asKept(said.element) };
  const problems = [...anchorProblems(files, pinned), ...moveProblems(files, pinned)];
  if (problems.length) return refused('comment_refused', problems);
  const comment: DesignComment = {
    id: id ?? `c${deps.runtime.newId().slice(0, 12)}`,
    ...pinned,
    status: 'open',
    at: deps.runtime.now().toISOString(),
    by: actor.name,
  };
  const added = await deps.designReviews.add(at.project, comment, designReviewLimits.comments, at.direction);
  return addition(added, at, comment);
}

/** What came of adding it. */
function addition(added: CommentAddition, at: Place, comment: DesignComment): Outcome<DesignComment> {
  if (added === 'missing') return at.direction === undefined ? missing() : noDirection();
  if (added === 'closed') return directionClosed();
  if (added === 'taken') return takenId();
  if (typeof added === 'object') return savedBefore(added.saved, comment.by);
  if (added === 'full')
    return refused('comment_refused', [
      { path: '/', message: `there are ${designReviewLimits.comments} comments here already` },
    ]);
  return { ok: true, value: comment };
}

const noComment = () => fail(404, 'comment_not_found', 'No such comment here.');
const notAuthor = () => fail(403, 'not_author', 'Only its author edits or deletes a comment.');
const comment422 = (message: string) => refused('comment_refused', [{ path: '/', message }]);

/** Why a reply could not be reworded: it is resolved, gone, someone else's or not the only one. */
function replyRefusal(comment: DesignComment, { of, at }: Extract<CommentStep, { kind: 'editReply' }>, by: string) {
  if (comment.status === 'resolved')
    return comment422(`comment ${comment.id} is resolved; its replies can no longer be edited`);
  if (repliesNamed(comment, { kind: of, at }, by).length > 1)
    return comment422('two replies were saved at that same moment, so neither can be edited');
  const theirs = historyOf(comment).some((s) => hasOwnWords(s) && s.kind === of && s.at === at);
  return theirs
    ? fail(403, 'not_author', 'Only the one who wrote a reply edits it.')
    : fail(404, 'reply_not_found', 'That reply is no longer there.');
}

/** Why a reply could not be added. */
function addedReplyRefusal(comment: DesignComment, { id }: Extract<CommentStep, { kind: 'reply' }>) {
  if (replyWith(comment, id)) return comment422('that id is another reply’s; send it with a new one');
  if (comment.status !== 'resolved')
    return comment422(`comment ${comment.id} has ${historyLimit} steps already; it takes no more replies`);
  return comment422(`comment ${comment.id} is resolved; it cannot be ${commentSteps.reply}`);
}

/** Why the step was not this writer's to take on this comment. */
function stepRefusal(comment: DesignComment, step: CommentStep | { kind: 'delete' }, by: string) {
  if (step.kind === 'editReply') return replyRefusal(comment, step, by);
  if (step.kind === 'reply') return addedReplyRefusal(comment, step);
  const { kind } = step;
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

const placedIn = (step: CommentStep): CommentStep =>
  step.kind === 'fix' && step.place ? { ...step, place: { ...step.place, element: asKept(step.place.element) } } : step;

/** Marks a comment fixed, resolved or reopened, replies to it or rewrites its words. */
export async function changeDesignComment(
  deps: DesignReviewDeps,
  at: Place,
  { id, step: asked }: { id: string; step: CommentStep },
  actor: Actor,
): Promise<Outcome<DesignComment>> {
  const step = placedIn(asked);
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
  if (result.kind === 'refused') return stepRefusal(result.comment, step, actor.name);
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
  if (result.kind === 'refused') return stepRefusal(result.comment, { kind: 'delete' }, actor.name);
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
