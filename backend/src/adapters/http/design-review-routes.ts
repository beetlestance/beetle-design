/* A design's comments, decisions (D2 step 4) and sorted content breaks (D4). Credentials as for editing: a personal access
   token writes as `token:<id>`, a browser session as its account. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  checkDesignCommentRequest,
  checkDesignDecisionRequest,
  checkDesignFixRequest,
  checkDesignSortRequest,
} from '@beetle-design/contracts';
import {
  addDesignComment,
  changeDesignComment,
  clearDesignDecision,
  decideDesignScreen,
  readDesignReview,
  sortDesignBreak,
  unsortDesignBreak,
  type DesignReviewDeps,
} from '../../application/design-review.js';
import type { CommentStep } from '../../domain/design-review.js';
import type { Actor } from '../../domain/review.js';
import { answer, bad, design, designScope, invalid, placeOf, projectOf, screenPattern } from './design-http.js';
import { writerOf } from './writer.js';
import type { DesignSession } from './design-http.js';

const commentPattern = /^c[0-9a-f]{12}$/;
const sortedPattern = /^s[0-9a-f]{12}$/;
type ActorOf = (request: FastifyRequest) => Actor;
interface Item {
  Params: { project: string; id: string };
}
interface Screen {
  Params: { project: string; screen: string };
}

function commentRoutes(scope: FastifyInstance, deps: DesignReviewDeps, actor: ActorOf): void {
  scope.get(`${design}/review`, async (request, reply) => {
    const { screen } = request.query as Record<string, string | undefined>;
    if (screen !== undefined && !screenPattern.test(screen)) return bad(reply, 'Need a screen id.');
    return answer(reply, await readDesignReview(deps, placeOf(request), screen));
  });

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
  scope.post<Item>(`${design}/comments/:id/reopen`, (request, reply) => change(request, reply, { kind: 'reopen' }));
}

function decisionRoutes(scope: FastifyInstance, deps: DesignReviewDeps, actor: ActorOf): void {
  scope.put<Screen>(`${design}/decisions/:screen`, async (request, reply) => {
    const { project, screen } = request.params;
    if (!screenPattern.test(screen)) return bad(reply, 'Need a screen id.');
    const body = checkDesignDecisionRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    return answer(reply, await decideDesignScreen(deps, project, screen, actor(request), body.value));
  });

  scope.delete<Screen>(`${design}/decisions/:screen`, async (request, reply) => {
    const { project, screen } = request.params;
    if (!screenPattern.test(screen)) return bad(reply, 'Need a screen id.');
    return answer(reply, await clearDesignDecision(deps, project, screen), 204);
  });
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
  const actor: ActorOf = (request) => writerOf(session.callerOf(request), projectOf(request));
  designScope(app, session, (scope) => {
    commentRoutes(scope, deps, actor);
    decisionRoutes(scope, deps, actor);
    sortedRoutes(scope, deps, actor);
  });
}
