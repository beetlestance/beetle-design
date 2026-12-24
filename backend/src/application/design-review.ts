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
  reviewActors,
  sortProblems,
  statesOf,
  stepComment,
  type CommentStep,
} from '../domain/design-review.js';
import { describeProblem, type DesignProblem } from '../domain/design.js';
import { peopleOf, type Directory } from '../domain/people.js';
import type { Actor } from '../domain/review.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { DesignReviewStore } from '../ports/design-review-store.js';
import { readDesignFiles, type DesignDeps } from './design.js';

export interface DesignReviewDeps extends DesignDeps {
  designReviews: DesignReviewStore;
  directory: (actors: Iterable<string>) => Promise<Directory>;
}

const missing = () => fail(404, 'project_not_found', 'No such design.');

const refused = (error: 'comment_refused' | 'decision_refused' | 'sort_refused', problems: DesignProblem[]) => {
  const failure = fail(422, error, `Nothing was changed: ${problems.map(describeProblem).join('; ')}`);
  failure.failure.problems = problems;
  return failure;
};

const unknownVersion = (version: string) => ({
  path: '/',
  message: `version ${version} is not a version of this design`,
});

/** The design's comments, decisions and sorted breaks, optionally one screen's, with the people they name. */
export async function readDesignReview(
  deps: DesignReviewDeps,
  project: string,
  screen: string | undefined,
): Promise<Outcome<DesignReviewResponse>> {
  if (!(await deps.designs.design(project))) return missing();
  const { comments, decisions, sorted } = await deps.designReviews.read(project, screen);
  const actors = reviewActors(comments, decisions, sorted);
  const people = peopleOf(actors, await deps.directory(actors));
  return { ok: true, value: { comments, decisions, sorted, people } };
}

/** The files of a version of this design; undefined when the design has no such version. */
async function versionFiles(deps: DesignReviewDeps, project: string, version: string) {
  const read = await readDesignFiles(deps, project, version);
  return read.ok ? new Map(read.value.files.map((f) => [f.path, f.text])) : undefined;
}

export async function addDesignComment(
  deps: DesignReviewDeps,
  project: string,
  actor: Actor,
  request: DesignCommentRequest,
): Promise<Outcome<DesignComment>> {
  if (!(await deps.designs.design(project))) return missing();
  const files = await versionFiles(deps, project, request.version);
  if (!files) return refused('comment_refused', [unknownVersion(request.version)]);
  const problems = anchorProblems(files, request);
  if (problems.length) return refused('comment_refused', problems);
  const comment: DesignComment = {
    id: `c${deps.runtime.newId().slice(0, 12)}`,
    ...request,
    status: 'open',
    at: deps.runtime.now().toISOString(),
    by: actor.name,
  };
  const added = await deps.designReviews.add(project, comment, designReviewLimits.comments);
  if (added === 'missing') return missing();
  if (added === 'full')
    return refused('comment_refused', [
      { path: '/', message: `the design has ${designReviewLimits.comments} comments already` },
    ]);
  return { ok: true, value: comment };
}

/** Marks a comment fixed, resolved or reopened. */
export async function changeDesignComment(
  deps: DesignReviewDeps,
  project: string,
  id: string,
  actor: Actor,
  step: CommentStep,
): Promise<Outcome<DesignComment>> {
  if (step.kind === 'fix' && !actor.fixes) return fail(403, 'agent_only', 'Only an agent does that, with its token.');
  if (!(await deps.designs.design(project))) return missing();
  if (step.kind === 'fix' && !(await deps.designs.version(project, step.version)))
    return refused('comment_refused', [unknownVersion(step.version)]);
  const at = deps.runtime.now().toISOString();
  const result = await deps.designReviews.change(project, id, (c) => stepComment(c, step, actor.name, at));
  if (result.kind === 'missing') return fail(404, 'comment_not_found', 'No such comment on this design.');
  if (result.kind === 'refused')
    return refused('comment_refused', [
      { path: '/', message: `comment ${id} is ${result.comment.status}; it cannot be ${commentSteps[step.kind].to}` },
    ]);
  return { ok: true, value: result.comment };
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
  const files = version && (await versionFiles(deps, project, request.version));
  if (!files) return refused('decision_refused', [unknownVersion(request.version)]);
  if (version.name === null) return fail(409, 'not_named', 'Decisions are for named versions.');
  if (!statesOf(files, screen))
    return refused('decision_refused', [{ path: 'states.json', message: `has no screen ${screen}` }]);
  const problem =
    request.decision === 'changes' && request.comment === undefined
      ? { path: '/', message: 'changes needs a comment' }
      : await notOnScreen(deps, project, screen, request.comment);
  if (problem) return refused('decision_refused', [problem]);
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
  const files = await versionFiles(deps, project, request.version);
  if (!files) return refused('sort_refused', [unknownVersion(request.version)]);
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
