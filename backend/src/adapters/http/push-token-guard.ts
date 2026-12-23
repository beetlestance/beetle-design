/* The push token check shared by upload and review routes: `Authorization: Bearer <token>`. Only a
   route that declares it admits the token (route-access.ts). */
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { PushTokens } from '../../ports/push-tokens.js';
import { declarationOf, forbiddenRole } from './route-access.js';

const error = (code: string, message: string) => ({ error: code, message });

export function pushTokenGuard(tokens: PushTokens) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const header = request.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token)
      return reply.code(401).send(error('token_required', 'Send the push token as "Authorization: Bearer <token>".'));
    if (!(await tokens.valid(token)))
      return reply
        .code(401)
        .send(error('token_invalid', 'That push token is not valid here; manage it under Add project.'));
    if (!declarationOf(request.method, request.routeOptions.url)?.token)
      return reply.code(forbiddenRole.status).send(error(forbiddenRole.error, forbiddenRole.message));
    return undefined;
  };
}
