/* What the member and organisation routes share. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AccessDeps, Editor } from '../../application/access-deps.js';
import type { Outcome } from '../../domain/upload.js';

export interface MemberRoutesDeps extends AccessDeps {
  mode: 'local' | 'network';
  editorOf: (request: FastifyRequest) => Editor;
  /** Counts a lookup of a person by email, or an add by one; false past the limit. */
  allowLookup: (actor: string) => Promise<boolean>;
}

export const personPattern = /^user:[0-9a-f]{16}$/;

export function answer<T>(reply: FastifyReply, outcome: Outcome<T>, status = 200) {
  if (!outcome.ok) {
    const { status: code, error, message, reason } = outcome.failure;
    return reply.code(code).send({ error, message, ...(reason ? { reason } : {}) });
  }
  return status === 204 ? reply.code(204).send() : reply.code(status).send(outcome.value);
}

export const invalid = (reply: FastifyReply, message: string) =>
  reply.code(400).send({ error: 'invalid_request', message });
export const invalidBody = (reply: FastifyReply, errors: string[]) =>
  invalid(reply, errors.slice(0, 5).join('; ').slice(0, 1000));

export const state = (deps: AccessDeps) => deps.access.state(deps.now().toISOString());
