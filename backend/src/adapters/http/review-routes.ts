/* review.json for one revision's project (decision 014). One URL, two credentials: a personal
   access token (`token:<id>`) or a browser session (the reviewer, as its account: `user:<id>` or
   `local`; writes need CSRF). Every answer names the people in it (decision 022). */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { checkReviewFile } from '@beetle-design/contracts';
import { auditOf } from '../../application/access-deps.js';
import { asAnswered, readReview, writeReview, type ReviewDeps, type ReviewWrite } from '../../application/review.js';
import { etagOf, reviewLimits, type StoredReview } from '../../domain/review.js';
import type { Outcome } from '../../domain/upload.js';
import { holds } from './holds.js';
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
async function answer(
  reply: FastifyReply,
  deps: ReviewDeps,
  { params, you }: { params: Params; you: string },
  outcome: Outcome<StoredReview>,
) {
  if (!outcome.ok)
    return reply.code(outcome.failure.status).send(error(outcome.failure.error, outcome.failure.message));
  const through = { file: outcome.value.file, projectId: params.project, revisionId: params.revision };
  return reply.header('ETag', etagOf(outcome.value.version)).send(await asAnswered(deps, through, you));
}

/** The audit row of a comment its author deleted, without its words. */
const deletionRecord =
  (deps: ReviewDeps, { actor, address, standing }: Caller, project: string): ReviewWrite['record'] =>
  ({ id, caseId }) =>
    auditOf(
      { now: deps.now, newId: deps.newId },
      { actor, address, standing },
      { action: 'comment_deleted', target: id, project, detail: `on case ${caseId}` },
    );

const badParams = (params: Params) =>
  !projectPathPattern.test(params.project) || !revisionIdPattern.test(params.revision);
const paramsRefused = (reply: FastifyReply) =>
  reply.code(400).send(error('invalid_request', 'Need a project id and a revision id or latest.'));

export function reviewRoutes(app: FastifyInstance, deps: ReviewDeps, session: Session): void {
  app.register(async (scope) => {
    scope.addHook('onRequest', session.guard);

    scope.get<{ Params: Params }>(path, async (request, reply) => {
      if (badParams(request.params)) return paramsRefused(reply);
      const { actor } = session.callerOf(request);
      const read = await readReview(deps, request.params.project, request.params.revision);
      // For an open page that asks every 30 s with the tag of its copy. The answer stays
      // `no-store`: it says who is reading, which the version does not, so a browser's cache would
      // hand one account's answer to the next.
      const tag = read.ok ? etagOf(read.value.version) : undefined;
      if (tag && holds(request.headers['if-none-match'], tag)) return reply.header('ETag', tag).code(304).send();
      return answer(reply, deps, { params: request.params, you: actor }, read);
    });

    scope.put<{ Params: Params }>(path, { bodyLimit: reviewLimits.bytes }, async (request, reply) => {
      if (badParams(request.params)) return paramsRefused(reply);
      const file = checkReviewFile(request.body);
      if (!file.ok)
        return reply.code(400).send(error('invalid_request', file.errors.slice(0, 5).join('; ').slice(0, 1000)));
      const ifMatch = request.headers['if-match'];
      const caller = session.callerOf(request);
      return answer(
        reply,
        deps,
        { params: request.params, you: caller.actor },
        await writeReview(deps, {
          projectId: request.params.project,
          revisionId: request.params.revision,
          ifMatch,
          file: file.value,
          actor: writerOf(caller, request.params.project),
          record: deletionRecord(deps, caller, request.params.project),
        }),
      );
    });
  });
}
