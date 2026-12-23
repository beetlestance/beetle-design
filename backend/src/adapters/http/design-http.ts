/* What the design APIs share: either credential on one URL (decision 016: the push token, or a
   browser session, whose writes need CSRF), parameter checks and refusals that name each problem. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Outcome } from '../../domain/upload.js';
import type { PushTokens } from '../../ports/push-tokens.js';
import { projectPathPattern } from './params.js';
import { pushTokenGuard } from './push-token-guard.js';

type Guard = (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
export interface DesignSession {
  guard: Guard;
  actorOf: (request: FastifyRequest) => string;
  callerOf: (request: FastifyRequest) => { name: string };
}

export const design = '/api/v1/projects/:project/design';
export const versionPattern = /^([0-9a-f]{32}|head)$/;
export const screenPattern = /^[a-z0-9][a-z0-9-]{0,39}$/;
const error = (code: string, message: string) => ({ error: code, message });
export const fromAgent = (request: FastifyRequest) => request.headers.authorization !== undefined;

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

/** Registers routes that take either credential, with their project id and query checked. */
export function designScope(
  app: FastifyInstance,
  tokens: PushTokens,
  session: DesignSession,
  routes: (scope: FastifyInstance) => void,
): void {
  const token = pushTokenGuard(tokens);
  app.register(async (scope) => {
    scope.addHook('onRequest', async (request, reply) =>
      fromAgent(request) ? token(request, reply) : session.guard(request, reply),
    );
    scope.addHook('preValidation', async (request, reply) => {
      if (!projectPathPattern.test(projectOf(request))) return bad(reply, 'Need a project id.');
      const query = (request.query ?? {}) as Record<string, unknown>;
      // A parameter given twice arrives as a list: refused, so every one below is a string.
      if (Object.values(query).some((v) => typeof v !== 'string')) return bad(reply, 'Give each parameter once.');
      const { version } = query as Record<string, string | undefined>;
      if (version !== undefined && !versionPattern.test(version)) return bad(reply, 'Need a version id or head.');
      return undefined;
    });
    routes(scope);
  });
}
