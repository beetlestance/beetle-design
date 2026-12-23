/* review.json for one revision's project (decision 014). One URL, two credentials: a personal
   access token (`token:<id>`) or a browser session (the reviewer, as its account: `user:<id>` or
   `local`; writes need CSRF). Every answer names the people in it (decision 022). */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { checkReviewFile } from '@beetle-design/contracts';
import { readReview, withPeople, writeReview, type ReviewDeps } from '../../application/review.js';
import { etagOf, reviewLimits, type StoredReview } from '../../domain/review.js';
import type { Outcome } from '../../domain/upload.js';
import { projectPathPattern, revisionIdPattern } from './params.js';
import { writerOf } from './writer.js';
import type { Caller } from './session/index.js';

type Guard = (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
/** The guard for either credential, and who it let through. */
interface Session {
  guard: Guard;
  callerOf: (request: FastifyRequest) => Caller;
}
interface Params {
  project: string;
  revision: string;
}

const path = '/api/v1/projects/:project/revisions/:revision/review.json';
const error = (code: string, message: string) => ({ error: code, message });
async function answer(reply: FastifyReply, deps: ReviewDeps, outcome: Outcome<StoredReview>) {
  if (!outcome.ok)
    return reply.code(outcome.failure.status).send(error(outcome.failure.error, outcome.failure.message));
  return reply.header('ETag', etagOf(outcome.value.version)).send(await withPeople(deps, outcome.value.file));
}

const badParams = (params: Params) =>
  !projectPathPattern.test(params.project) || !revisionIdPattern.test(params.revision);
const paramsRefused = (reply: FastifyReply) =>
  reply.code(400).send(error('invalid_request', 'Need a project id and a revision id or latest.'));

export function reviewRoutes(app: FastifyInstance, deps: ReviewDeps, session: Session): void {
  app.register(async (scope) => {
    scope.addHook('onRequest', session.guard);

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
          actor: writerOf(session.callerOf(request), request.params.project),
        }),
      );
    });
  });
}
