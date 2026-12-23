/* Comments and decisions on a design (D2 step 4): small operations per item. The installation
   stamps ids, times and authors, and checks each anchor against the version it names. */
import type {
  DesignComment,
  DesignCommentRequest,
  DesignDecision,
  DesignDecisionRequest,
  DesignReviewResponse,
} from '@beetle-design/contracts';
import {
  anchorProblems,
  commentSteps,
  designReviewLimits,
  reviewActors,
  statesOf,
  stepComment,
  type CommentStep,
} from '../domain/design-review.js';
import { describeProblem, type DesignProblem } from '../domain/design.js';
import { peopleOf, type OwnerRef } from '../domain/people.js';
import type { Actor } from '../domain/review.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { DesignReviewStore } from '../ports/design-review-store.js';
import { readDesignFiles, type DesignDeps } from './design.js';

export interface DesignReviewDeps extends DesignDeps {
  designReviews: DesignReviewStore;
  owner: () => Promise<OwnerRef | undefined>;
}

const missing = () => fail(404, 'project_not_found', 'No such design.');

const refused = (error: 'comment_refused' | 'decision_refused', problems: DesignProblem[]) => {
  const failure = fail(422, error, `Nothing was changed: ${problems.map(describeProblem).join('; ')}`);
  failure.failure.problems = problems;
  return failure;
};

const unknownVersion = (version: string) => ({
  path: '/',
  message: `version ${version} is not a version of this design`,
});

const forRole = (role: Actor['role']) =>
  role === 'agent'
    ? fail(403, 'agent_only', 'Only an agent does that, with its token.')
    : fail(403, 'reviewer_only', 'Only a reviewer does that, signed in in a browser.');

/** The design's comments and decisions, optionally one screen's, with the people they name. */
export async function readDesignReview(
  deps: DesignReviewDeps,
  project: string,
  screen: string | undefined,
): Promise<Outcome<DesignReviewResponse>> {
  if (!(await deps.designs.design(project))) return missing();
  const { comments, decisions } = await deps.designReviews.read(project, screen);
  const people = peopleOf(reviewActors(comments, decisions), await deps.owner());
  return { ok: true, value: { comments, decisions, people } };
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
  if (actor.role !== 'reviewer') return forRole('reviewer');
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
  const { role } = commentSteps[step.kind];
  if (actor.role !== role) return forRole(role);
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

/** Why a screen's decision cannot name that comment. */
async function commentProblem(
  deps: DesignReviewDeps,
  project: string,
  screen: string,
  request: DesignDecisionRequest,
): Promise<DesignProblem | undefined> {
  if (request.comment === undefined)
    return request.decision === 'changes' ? { path: '/', message: 'changes needs a comment' } : undefined;
  const comment = await deps.designReviews.comment(project, request.comment);
  return comment?.screen === screen
    ? undefined
    : { path: '/', message: `screen ${screen} has no comment ${request.comment}` };
}

export async function decideDesignScreen(
  deps: DesignReviewDeps,
  project: string,
  screen: string,
  actor: Actor,
  request: DesignDecisionRequest,
): Promise<Outcome<DesignDecision>> {
  if (actor.role !== 'reviewer') return forRole('reviewer');
  if (!(await deps.designs.design(project))) return missing();
  const version = await deps.designs.version(project, request.version);
  const files = version && (await versionFiles(deps, project, request.version));
  if (!files) return refused('decision_refused', [unknownVersion(request.version)]);
  if (version.name === null) return fail(409, 'not_named', 'Decisions are for named versions.');
  if (!statesOf(files, screen))
    return refused('decision_refused', [{ path: 'states.json', message: `has no screen ${screen}` }]);
  const problem = await commentProblem(deps, project, screen, request);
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
  actor: Actor,
): Promise<Outcome<undefined>> {
  if (actor.role !== 'reviewer') return forRole('reviewer');
  if (!(await deps.designs.design(project))) return missing();
  await deps.designReviews.clear(project, screen);
  return { ok: true, value: undefined };
}
