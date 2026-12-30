/* What the design APIs share: either credential on one URL (decision 016: a personal access token,
   or a browser session, whose writes need CSRF), parameter checks and refusals that name each
   problem. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Outcome } from '../../domain/upload.js';
import { directionPattern, projectPathPattern } from './params.js';
import type { Place } from '../../application/direction-files.js';
import type { Caller } from './session/index.js';

type Guard = (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
export interface DesignSession {
  guard: Guard;
  callerOf: (request: FastifyRequest) => Caller;
}

export const design = '/api/v1/projects/:project/design';
export const versionPattern = /^([0-9a-f]{32}|head)$/;
export const screenPattern = /^[a-z0-9][a-z0-9-]{0,39}$/;
const error = (code: string, message: string) => ({ error: code, message });

export async function answer<T>(reply: FastifyReply, outcome: Outcome<T>, status = 200) {
  if (!outcome.ok) {
    const { status: code, error: name, message, problems } = outcome.failure;
    return reply.code(code).send({ ...error(name, message.slice(0, 1000)), ...(problems ? { problems } : {}) });
  }
  return reply.code(status).send(outcome.value);
}

export const bad = (reply: FastifyReply, message: string) => reply.code(400).send(error('invalid_request', message));
export const invalid = (reply: FastifyReply, errors: string[]) =>
  bad(reply, errors.slice(0, 5).join('; ').slice(0, 1000));
export const projectOf = (request: FastifyRequest) => (request.params as { project: string }).project;

/** The design's routes that also work on a direction, named in the query. Every other one refuses
    `direction` rather than ignore it: a write must never land on the design by mistake. */
const directed = new Set(
  [
    'GET /versions/:version/files',
    'GET /versions/:version/preview',
    'POST /versions/:version/analysis',
    'GET /outline',
    'GET /elements',
    'GET /search',
    'GET /versions/:version/changes',
    'GET /versions/:version/differs',
    'GET /versions/:version/ways',
    'GET /versions/:version/checks',
    'POST /operations',
    'PUT /locks/:screen',
    'DELETE /locks/:screen',
    'GET /review',
    'POST /comments',
    'PATCH /comments/:id',
    'PATCH /comments/:id/reply',
    'DELETE /comments/:id',
    'POST /comments/:id/fix',
    'POST /comments/:id/resolve',
    'POST /comments/:id/reopen',
    'POST /comments/:id/reply',
  ].map((entry) => entry.replace(' ', ` ${design}`)),
);

/** Why the request's `direction` cannot be used; undefined when there is none or it can. */
export function directionRefusal(request: FastifyRequest): { error: string; message: string } | undefined {
  const { direction } = (request.query ?? {}) as { direction?: unknown };
  if (direction === undefined) return undefined;
  const method = request.method === 'HEAD' ? 'GET' : request.method;
  if (!directed.has(`${method} ${request.routeOptions.url ?? ''}`))
    return error('direction_not_supported', 'This is for the design only, not for a direction.');
  return typeof direction === 'string' && directionPattern.test(direction)
    ? undefined
    : error('invalid_request', 'Need a direction id.');
}

/** The design of the request's project, or the direction of it the query names. */
export const placeOf = (request: FastifyRequest): Place => ({
  project: projectOf(request),
  direction: (request.query as { direction?: string } | undefined)?.direction,
});

/** Registers routes that take either credential, with their project id and query checked. */
export function designScope(
  app: FastifyInstance,
  session: DesignSession,
  routes: (scope: FastifyInstance) => void,
): void {
  app.register(async (scope) => {
    scope.addHook('onRequest', session.guard);
    scope.addHook('preValidation', async (request, reply) => {
      if (!projectPathPattern.test(projectOf(request))) return bad(reply, 'Need a project id.');
      const query = (request.query ?? {}) as Record<string, unknown>;
      // A parameter given twice arrives as a list: refused, so every one below is a string.
      if (Object.values(query).some((v) => typeof v !== 'string')) return bad(reply, 'Give each parameter once.');
      const refused = directionRefusal(request);
      if (refused) return reply.code(400).send(refused);
      const { version } = query as Record<string, string | undefined>;
      if (version !== undefined && !versionPattern.test(version)) return bad(reply, 'Need a version id or head.');
      return undefined;
    });
    routes(scope);
  });
}
