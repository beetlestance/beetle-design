/* A design's comments, decisions (D2 step 4) and sorted content breaks (D4). Credentials as for editing: a personal access
   token writes as `token:<id>`, a browser session as its account. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  checkDesignApprovalsRequest,
  checkDesignCommentEditRequest,
  checkDesignCommentRequest,
  checkDesignDecisionRequest,
  checkDesignFixRequest,
  checkDesignReopenRequest,
  checkDesignReplyEditRequest,
  checkDesignReplyRequest,
  checkDesignSortRequest,
  type DesignComment,
} from '@beetle-design/contracts';
import {
  addDesignComment,
  changeDesignComment,
  deleteDesignComment,
  readDesignReview,
  sortDesignBreak,
  unsortDesignBreak,
  type DesignReviewDeps,
} from '../../application/design-review.js';
import { reviewStamp } from '../../application/review-stamp.js';
import { auditOf } from '../../application/access-deps.js';
import { differingFrom } from '../../application/carried-approvals.js';
import { clearDesignDecision, decideDesignScreen } from '../../application/design-decisions.js';
import { approveDesignParts, clearDesignApprovals } from '../../application/part-decisions.js';
import { spotOf, type CommentStep } from '../../domain/design-review.js';
import { pageAsked } from '../../domain/review-page.js';
import { noRequestChanges } from '../../domain/review-status.js';
import type { Actor } from '../../domain/review.js';
import {
  answer,
  bad,
  design,
  designScope,
  invalid,
  placeOf,
  projectOf,
  screenPattern,
  versionPattern,
} from './design-http.js';
import { holds } from './holds.js';
import { writerOf } from './writer.js';
import type { DesignSession } from './design-http.js';

const commentPattern = /^c[0-9a-f]{12}$/;
const sortedPattern = /^s[0-9a-f]{12}$/;
type ActorOf = (request: FastifyRequest) => Actor;
const actorOf =
  (session: DesignSession): ActorOf =>
  (request) =>
    writerOf(session.callerOf(request), projectOf(request));
interface Item {
  Params: { project: string; id: string };
}
interface Screen {
  Params: { project: string; screen: string };
}

const refusedChanges = { error: 'decision_refused', message: noRequestChanges };

/** The author's own words: rewritten, or deleted with an audit row that does not hold them. */
function authorRoutes(scope: FastifyInstance, deps: DesignReviewDeps, session: DesignSession): void {
  const actor = actorOf(session);
  scope.patch<Item>(`${design}/comments/:id`, async (request, reply) => {
    const { id } = request.params;
    if (!commentPattern.test(id)) return bad(reply, 'Need a comment id.');
    const body = checkDesignCommentEditRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    const step: CommentStep = { kind: 'edit', text: body.value.text };
    return answer(reply, await changeDesignComment(deps, placeOf(request), { id, step }, actor(request)));
  });

  scope.patch<Item>(`${design}/comments/:id/reply`, async (request, reply) => {
    const { id } = request.params;
    if (!commentPattern.test(id)) return bad(reply, 'Need a comment id.');
    const body = checkDesignReplyEditRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    const { kind: of, at, text } = body.value;
    const step: CommentStep = { kind: 'editReply', of, at, text };
    return answer(reply, await changeDesignComment(deps, placeOf(request), { id, step }, actor(request)));
  });

  scope.delete<Item>(`${design}/comments/:id`, async (request, reply) => {
    const { id, project } = request.params;
    if (!commentPattern.test(id)) return bad(reply, 'Need a comment id.');
    const { actor: by, address } = session.callerOf(request);
    const clock = { now: () => deps.runtime.now(), newId: () => deps.runtime.newId() };
    const record: Parameters<typeof deleteDesignComment>[2]['record'] = (comment) =>
      auditOf(
        clock,
        { actor: by, address, standing: session.callerOf(request).standing },
        {
          action: 'comment_deleted',
          target: id,
          project,
          detail: subjectOf(comment),
        },
      );
    return answer(reply, await deleteDesignComment(deps, placeOf(request), { id, record }, actor(request)), 204);
  });
}

const subjectOf = (comment: DesignComment): string => {
  if (comment.style) return `on stylesheet ${comment.style.page}`;
  return comment.component ? `on component ${comment.component}` : `on screen ${spotOf(comment).screen}`;
};

/** The screens of a version that may look different from another, for the page to compare. */
function differsRoute(scope: FastifyInstance, deps: DesignReviewDeps): void {
  scope.get<{ Params: { project: string; version: string }; Querystring: { against?: string } }>(
    `${design}/versions/:version/differs`,
    async (request, reply) => {
      const { version } = request.params;
      if (!versionPattern.test(version)) return bad(reply, 'Need a version id or head.');
      const against = request.query.against ?? '';
      const place = placeOf(request);
      const diff = await differingFrom(deps, place, { version, against });
      if (!diff.ok) return answer(reply, diff);
      const { screens, ...resolved } = diff.value;
      if (screens.length) deps.results.render?.enqueue(place.project, { ...place, ...resolved });
      return answer(reply, { ok: true, value: { screens } });
    },
  );
}

/** The review, or 304 to one who holds it as it still is. Asked every few seconds by an open page,
    so the browser keeps the answer and asks whether it still holds before every use of it. */
function reviewRoute(scope: FastifyInstance, deps: DesignReviewDeps, actor: ActorOf): void {
  scope.get(`${design}/review`, async (request, reply) => {
    const { screen, version, limit, cursor } = request.query as Record<string, string | undefined>;
    if (screen !== undefined && !screenPattern.test(screen)) return bad(reply, 'Need a screen id.');
    const page = pageAsked(limit, cursor);
    if (!page.ok) return answer(reply, page);
    const asked = { screen, version, page: page.value, you: actor(request).name };
    const stamp = await reviewStamp(deps, placeOf(request), asked);
    if (!stamp.ok) return answer(reply, stamp);
    const { tag, basis } = stamp.value;
    const kept = () => reply.header('Cache-Control', 'private, no-cache').header('ETag', tag);
    if (holds(request.headers['if-none-match'], tag)) return kept().code(304).send();
    const read = await readDesignReview(deps, placeOf(request), asked, basis);
    if (read.ok) kept();
    return answer(reply, read);
  });
}

function commentRoutes(scope: FastifyInstance, deps: DesignReviewDeps, actor: ActorOf): void {
  scope.post(`${design}/comments`, async (request, reply) => {
    const body = checkDesignCommentRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    return answer(reply, await addDesignComment(deps, placeOf(request), actor(request), body.value), 201);
  });

  const change = async (request: FastifyRequest<Item>, reply: FastifyReply, step: CommentStep) => {
    const { id } = request.params;
    if (!commentPattern.test(id)) return bad(reply, 'Need a comment id.');
    return answer(reply, await changeDesignComment(deps, placeOf(request), { id, step }, actor(request)));
  };

  scope.post<Item>(`${design}/comments/:id/fix`, async (request, reply) => {
    const body = checkDesignFixRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    return change(request, reply, { kind: 'fix', ...body.value });
  });
  scope.post<Item>(`${design}/comments/:id/resolve`, (request, reply) => change(request, reply, { kind: 'resolve' }));
  // Reopen takes no body, or what is still wrong.
  scope.post<Item>(`${design}/comments/:id/reopen`, async (request, reply) => {
    const body = checkDesignReopenRequest(request.body ?? {});
    if (!body.ok) return invalid(reply, body.errors);
    return change(request, reply, { kind: 'reopen', ...body.value });
  });
  scope.post<Item>(`${design}/comments/:id/reply`, async (request, reply) => {
    const body = checkDesignReplyRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    return change(request, reply, { kind: 'reply', text: body.value.text });
  });
}

function decisionRoutes(scope: FastifyInstance, deps: DesignReviewDeps, actor: ActorOf): void {
  scope.put<Screen>(`${design}/decisions/:screen`, async (request, reply) => {
    const { project, screen } = request.params;
    if (!screenPattern.test(screen)) return bad(reply, 'Need a screen id.');
    if ((request.body as { decision?: unknown } | null)?.decision === 'changes')
      return reply.code(422).send(refusedChanges);
    const body = checkDesignDecisionRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    return answer(reply, await decideDesignScreen(deps, project, screen, actor(request), body.value));
  });

  scope.delete<Screen>(`${design}/decisions/:screen`, async (request, reply) => {
    const { project, screen } = request.params;
    if (!screenPattern.test(screen)) return bad(reply, 'Need a screen id.');
    const { state } = request.query as { state?: unknown };
    // A state id has the form of a screen id.
    if (state !== undefined && (typeof state !== 'string' || !screenPattern.test(state)))
      return bad(reply, 'Need a state id.');
    return answer(reply, await clearDesignDecision(deps, project, { screen, state }), 204);
  });
}

const interactionPattern = /^[a-z0-9][a-z0-9-]{0,39}(\.[a-z0-9][a-z0-9-]{0,39}){2}$/;

/** Components, Stylesheet pages and interactions, several in one request. */
function approvalRoutes(scope: FastifyInstance, deps: DesignReviewDeps, actor: ActorOf): void {
  scope.put(`${design}/approvals`, async (request, reply) => {
    const body = checkDesignApprovalsRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    return answer(reply, await approveDesignParts(deps, projectOf(request), actor(request), body.value));
  });

  scope.delete(`${design}/approvals`, async (request, reply) => {
    const query = request.query as { components?: unknown; pages?: unknown; interactions?: unknown };
    // A component name and a page have the form of a screen id; an interaction is three with dots.
    const components = namesIn(query.components, screenPattern);
    const pages = namesIn(query.pages, screenPattern);
    const interactions = namesIn(query.interactions, interactionPattern);
    if (!components || !pages || !interactions)
      return bad(reply, 'Give components, pages and interactions as names with commas between.');
    const named = { components, pages, interactions };
    return answer(reply, await clearDesignApprovals(deps, projectOf(request), named), 204);
  });
}

/** Names with commas between; undefined when it is anything else. */
function namesIn(value: unknown, pattern: RegExp): string[] | undefined {
  if (value === undefined) return [];
  if (typeof value !== 'string') return undefined;
  const names = value.split(',').filter((name) => name !== '');
  return names.every((name) => pattern.test(name)) ? names : undefined;
}

function sortedRoutes(scope: FastifyInstance, deps: DesignReviewDeps, actor: ActorOf): void {
  scope.post(`${design}/sorted`, async (request, reply) => {
    const body = checkDesignSortRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    return answer(reply, await sortDesignBreak(deps, projectOf(request), actor(request), body.value), 201);
  });

  scope.delete<Item>(`${design}/sorted/:id`, async (request, reply) => {
    const { project, id } = request.params;
    if (!sortedPattern.test(id)) return bad(reply, 'Need the id of a sorted break.');
    return answer(reply, await unsortDesignBreak(deps, project, id), 204);
  });
}

export function designReviewRoutes(app: FastifyInstance, deps: DesignReviewDeps, session: DesignSession): void {
  const actor = actorOf(session);
  designScope(app, session, (scope) => {
    authorRoutes(scope, deps, session);
    reviewRoute(scope, deps, actor);
    commentRoutes(scope, deps, actor);
    decisionRoutes(scope, deps, actor);
    approvalRoutes(scope, deps, actor);
    sortedRoutes(scope, deps, actor);
    differsRoute(scope, deps);
  });
}
