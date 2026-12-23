/* How the OAuth endpoints answer a refusal (RFC 6749, RFC 7591): `error` and
   `error_description`, never request values or exception text. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { RateLimiter } from '../../../ports/transient-state.js';
import { client } from '../session/accounts.js';
import { refusalFor } from '../http-errors.js';

export const oauthError = (reply: FastifyReply, status: number, error: string, description: string) =>
  reply.code(status).send({ error, error_description: description });

/** Whether this address may go on; answers 429 when not. */
export async function withinLimit(limiter: RateLimiter, request: FastifyRequest, reply: FastifyReply) {
  if (await limiter.allow(`oauth:${client(request)}`)) return true;
  void oauthError(reply, 429, 'temporarily_unavailable', 'Too many requests from this address; try again later.');
  return false;
}

/** A body the parser refused, or a failure inside, in the OAuth shape. */
export function oauthFailure(thrown: unknown, request: FastifyRequest, reply: FastifyReply) {
  const { status, error, message } = refusalFor(thrown);
  if (status >= 500) console.error(`${request.method} ${request.routeOptions.url ?? ''} failed: ${error}`, thrown);
  const code = status === 503 ? 'temporarily_unavailable' : status >= 500 ? 'server_error' : 'invalid_request';
  return oauthError(reply, status, code, message);
}
