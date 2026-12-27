/* Comments, decisions (D2 step 4) and sorted content breaks (D4) on a design: small operations per item. The installation
   stamps ids, times and authors, and checks each anchor against the version it names. */
import {
  historyLimit,
  type DesignComment,
  type DesignCommentRequest,
  type DesignReviewResponse,
  type DesignSorted,
  type DesignSortRequest,
  type DesignPartApproval,
} from '@beetle-design/contracts';
import {
  anchorProblems,
  commentSteps,
  componentFile,
  designReviewLimits,
  isUnfixed,
  mayRewrite,
  missingIn,
  moveProblems,
  reviewActors,
  screenStandings,
  screenStatesIn,
  sortProblems,
  onScreen,
  stateKey,
  stepComment,
  type CommentStep,
} from '../domain/design-review.js';
import { styleHeld } from '../domain/style-comments.js';
import { elementsOf } from '../domain/design-html.js';
import { describeProblem, type DesignProblem } from '../domain/design.js';
import { peopleOf, type Directory } from '../domain/people.js';
import type { Actor } from '../domain/review.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { DesignVersion } from '../ports/design-store.js';
import type { DesignReviewStore, Removing } from '../ports/design-review-store.js';
import type { ResultStore } from '../ports/result-store.js';
import { partStands } from './part-approvals.js';
import { boundedCache, entryBytes, megabytes } from './bounded-cache.js';
import { approvalsAt, type Approvals } from './moved-approvals.js';
import { stateDecisions } from './state-decisions.js';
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

/* Element ids by a file's hash: a file never changes, and the panel asks every few seconds. */
const elementIds = boundedCache<string, ReadonlySet<string>>(
  megabytes(4),
  (ids, key) => entryBytes(key) + 60 * ids.size,
);

function idsIn(files: readonly { path: string; sha256: string; text: string }[]) {
  return (path: string): ReadonlySet<string> => {
    const file = files.find((f) => f.path === path);
    if (!file) return new Set();
    const cached = elementIds.get(file.sha256);
    if (cached) return cached;
    // Copied: an id cut out of the file would keep the file's whole text for as long as it is kept.
    const ids = new Set(
      elementsOf(file.text).flatMap((e) => (e.id === undefined ? [] : [Buffer.from(e.id).toString()])),
    );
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

type Standing = Pick<
  DesignReviewResponse,
  'statuses' | 'stateStatuses' | 'lapsed' | 'lapsedStates' | 'parts' | 'partChanges'
> & {
  /** The approvals that came along with states that moved. */
  moved: Approvals['moved'];
};

type Stored = Pick<DesignReviewResponse, 'comments' | 'decisions'> & { parts: readonly DesignPartApproval[] };

/** What one answer is made at: the head version's id and the stored review. */
export interface ReviewBasis {
  head: string;
  review: Awaited<ReturnType<DesignReviewStore['read']>>;
}

/** What a version says of the comments: where each screen stands, and those no screen shows. */
async function standingAt(
  deps: DesignReviewDeps,
  at: Place,
  { version, review }: { version: string; review: Stored },
): Promise<Outcome<Standing & Pick<DesignReviewResponse, 'gone'>>> {
  const read = await readFiles(deps, at, version);
  if (!read.ok) return read;
  const { files } = read.value;
  const texts = new Map(files.map((f) => [f.path, f.text]));
  const screens = new Set(screenStatesIn(texts.get('states.json')).keys());
  const places = { elements: idsIn(files), drawn: addressesIn(texts), styled: styleHeld(texts) };
  const gone = review.comments.flatMap((c) => {
    const missing = missingIn(screens, places, c);
    return missing ? [{ comment: c.id, missing }] : [];
  });
  return { ok: true, value: { gone, ...(await standing(deps, at, review, read.value.version)) } };
}

/** What the version a page shows says: approvals stand, and comments have their place, as they do
    there. One that is not there is answered as the head. */
async function standingShown(deps: DesignReviewDeps, at: Place, basis: ReviewBasis, version: string | undefined) {
  const answer = async (id: string) => {
    const found = await standingAt(deps, at, { version: id, review: basis.review });
    return found.ok ? { ok: true as const, value: { ...found.value, answeredAt: id } } : found;
  };
  const asked = version === undefined ? undefined : await answer(version);
  return asked?.ok ? asked : answer(basis.head);
}

/** Each screen's and state's status at a version: an approval that does not carry there counts for
    nothing. */
async function standing(deps: DesignReviewDeps, at: Place, review: Stored, version: DesignVersion): Promise<Standing> {
  const read = await readFiles(deps, at, version.id);
  const screens = screenStatesIn(read.ok ? read.value.files.find((f) => f.path === 'states.json')?.text : undefined);
  // A direction takes no decision.
  const decisions = at.direction === undefined ? await stateDecisions(deps, at.project, review.decisions) : [];
  const stored = { comments: review.comments, parts: review.parts };
  const approvals = await approvalsAt(deps, at.project, version, { ...stored, decisions });
  // A direction takes no approval.
  const parts =
    at.direction === undefined
      ? await partStands(deps, at.project, version.id, { approvals: review.parts, comments: review.comments })
      : [];
  const { lapsed, moved, unasked } = approvals;
  const holding = approvals.decisions.filter((d) => !lapsed.has(stateKey(d.screen, d.state)));
  const lapsedStates = Object.fromEntries(
    [...screens].flatMap(([screen, states]) => {
      const again = (key: string) => lapsed.has(key) && !unasked.has(key);
      const out = states.filter((state) => again(stateKey(screen, state)));
      return out.length ? [[screen, out]] : [];
    }),
  );
  return {
    ...screenStandings(screens, review.comments, holding),
    lapsed: Object.keys(lapsedStates).sort(),
    lapsedStates,
    moved,
    parts,
    partChanges: approvals.partChanges,
  };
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
    screen's, with each screen's status and the people they name. */
export async function readDesignReview(
  deps: DesignReviewDeps,
  at: Place,
  { screen, you, version }: { screen: string | undefined; you: string; version?: string | undefined },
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
  const comments = screen === undefined ? review.comments : review.comments.filter(ofScreen);
  // An approval that came along stands in for what the new place had.
  const came = new Set(stands.moved.map((d) => stateKey(d.screen, d.state)));
  // One for each state: a whole screen's covers only the states its version had, which only the
  // installation reads, so that a state added since is not taken for approved.
  const decided = at.direction === undefined ? await stateDecisions(deps, at.project, review.decisions) : [];
  const stored = decided.filter((d) => !came.has(stateKey(d.screen, d.state)));
  const decisions = here([...stored, ...stands.moved]);
  const sorted = here(review.sorted);
  const shown = new Set(comments.map((c) => c.id));
  const approvers = stands.parts.flatMap((p) => p.approval?.decidedBy ?? []);
  const actors = new Set([...reviewActors(comments, decisions, sorted), ...approvers]);
  const people = peopleOf(actors, await deps.directory(actors));
  const only = <T>(byScreen: Record<string, T>) =>
    Object.fromEntries(Object.entries(byScreen).filter(([id]) => screen === undefined || id === screen));
  const statuses = only(stands.statuses);
  const stateStatuses = only(stands.stateStatuses);
  const lapsed = stands.lapsed.filter((id) => screen === undefined || id === screen);
  const lapsedStates = only(stands.lapsedStates);
  const changes = here(stands.partChanges);
  const standings = { statuses, stateStatuses, lapsed, lapsedStates, parts: stands.parts, partChanges: changes };
  const value = { comments, decisions, sorted, ...standings, people, you };
  return { ok: true, value: { ...value, gone: stands.gone.filter((g) => shown.has(g.comment)) } };
}

/** The files of a version of the place; undefined when it has no such version. */
export async function versionFiles(deps: DesignReviewDeps, at: Place, version: string) {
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
  const problems = [...anchorProblems(files, request), ...moveProblems(files, request)];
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
  if (kind === 'reply' && comment.status !== 'resolved')
    return comment422(`comment ${comment.id} has ${historyLimit} steps already; it takes no more replies`);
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

/** Marks a comment fixed, resolved or reopened, replies to it or rewrites its words. */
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
