/* review.json for one revision's project (decision 014). One URL, two credentials: the push token
   (an agent, `token:push`) or a browser session (the reviewer, as its account: `user:<id>` or
   `local`; writes need CSRF). Every answer names the people in it (decision 022). */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { checkReviewFile } from '@beetle-design/contracts';
import { readReview, withPeople, writeReview, type ReviewDeps } from '../../application/review.js';
import { etagOf, pushTokenAgent, reviewer, reviewLimits, type StoredReview } from '../../domain/review.js';
import type { Outcome } from '../../domain/upload.js';
import type { PushTokens } from '../../ports/push-tokens.js';
import { projectPathPattern, revisionIdPattern } from './params.js';
import { pushTokenGuard } from './push-token-guard.js';

type Guard = (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
/** The browser session's guard, and the account a session the guard let through writes as. */
interface Session {
  guard: Guard;
  actorOf: (request: FastifyRequest) => string;
}
interface Params {
  project: string;
  revision: string;
}

const path = '/api/v1/projects/:project/revisions/:revision/review.json';
const error = (code: string, message: string) => ({ error: code, message });
/** A request that sends any Authorization header is an agent's and must carry a valid push token. */
const fromAgent = (request: FastifyRequest) => request.headers.authorization !== undefined;

async function answer(reply: FastifyReply, deps: ReviewDeps, outcome: Outcome<StoredReview>) {
  if (!outcome.ok)
    return reply.code(outcome.failure.status).send(error(outcome.failure.error, outcome.failure.message));
  return reply.header('ETag', etagOf(outcome.value.version)).send(await withPeople(deps, outcome.value.file));
}

const badParams = (params: Params) =>
  !projectPathPattern.test(params.project) || !revisionIdPattern.test(params.revision);
const paramsRefused = (reply: FastifyReply) =>
  reply.code(400).send(error('invalid_request', 'Need a project id and a revision id or latest.'));

export function reviewRoutes(app: FastifyInstance, deps: ReviewDeps, tokens: PushTokens, session: Session): void {
  const token = pushTokenGuard(tokens);
  app.register(async (scope) => {
    scope.addHook('onRequest', async (request, reply) =>
      fromAgent(request) ? token(request, reply) : session.guard(request, reply),
    );

    scope.get<{ Params: Params }>(path, async (request, reply) => {
      if (badParams(request.params)) return paramsRefused(reply);
      return answer(reply, deps, await readReview(deps, request.params.project, request.params.revision));
    });

    scope.put<{ Params: Params }>(path, { bodyLimit: reviewLimits.bytes }, async (request, reply) => {
      if (badParams(request.params)) return paramsRefused(reply);
      const file = checkReviewFile(request.body);
      if (!file.ok)
        return reply.code(400).send(error('invalid_request', file.errors.slice(0, 5).join('; ').slice(0, 1000)));
      const ifMatch = request.headers['if-match'];
      return answer(
        reply,
        deps,
        await writeReview(deps, {
          projectId: request.params.project,
          revisionId: request.params.revision,
          ifMatch,
          file: file.value,
          actor: fromAgent(request) ? pushTokenAgent : reviewer(session.actorOf(request)),
        }),
      );
    });
  });
}
