import type { FastifyInstance } from 'fastify';
import type { ManagedPushTokens } from '../../ports/push-tokens.js';

const path = '/api/v1/push-token';
const etag = (version: string) => `"${version}"`;

export function pushTokenRoutes(app: FastifyInstance, tokens: ManagedPushTokens, now: () => Date) {
  app.get(path, async (_request, reply) => {
    const version = await tokens.version();
    return reply.header('ETag', etag(version)).send({ configured: version !== 'none' });
  });

  app.put(path, async (request, reply) => {
    if (request.body !== undefined)
      return reply.code(400).send({ error: 'invalid_request', message: 'Send the push token update without a body.' });
    const match = request.headers['if-match'];
    if (match === undefined)
      return reply.code(428).send({ error: 'precondition_required', message: 'Read the push token status first.' });
    const expected = /^"(none|[0-9a-f-]{36})"$/.exec(match)?.[1];
    if (!expected)
      return reply.code(400).send({ error: 'invalid_request', message: 'Use the push token status ETag.' });

    // The store compares the version and replaces the token in one transaction.
    const result = await tokens.rotate(expected, now().toISOString());
    if (!result)
      return reply.code(412).send({
        error: 'push_token_changed',
        message: 'The push token changed. Check its status before trying again.',
      });
    return reply.header('ETag', etag(result.version)).send({ token: result.token });
  });
}
