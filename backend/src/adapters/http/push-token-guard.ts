/* The push token check shared by upload and review routes: `Authorization: Bearer <token>`. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { PushTokens } from '../../ports/push-tokens.js';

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
    return undefined;
  };
}
