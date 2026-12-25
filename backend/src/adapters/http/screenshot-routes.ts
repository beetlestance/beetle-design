/* Which screenshots are kept (the Installation page), for the Owner and Admins: what turning
   clearing on would take, and the change. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { checkScreenshotsRequest } from '@beetle-design/contracts';
import type { Editor } from '../../application/access-deps.js';
import type { Clearing } from '../../application/clear-screenshots.js';

export function screenshotRoutes(
  app: FastifyInstance,
  clearing: Clearing,
  editorOf: (request: FastifyRequest) => Editor,
): void {
  app.get('/api/v1/installation/screenshots', async (_request, reply) => reply.send(await clearing.preview()));
  app.put('/api/v1/installation/screenshots', async (request, reply) => {
    const body = checkScreenshotsRequest(request.body);
    if (!body.ok)
      return reply
        .code(400)
        .send({ error: 'invalid_request', message: 'Say which screenshots are kept: newest or all.' });
    const { actor, address } = editorOf(request);
    await clearing.keep(body.value.keep, { actor, address });
    return reply.code(204).send();
  });
}
