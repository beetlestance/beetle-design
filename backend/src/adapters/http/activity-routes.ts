/* Home's upload activity: unsealed uploads, and removing a refused one. Session
   required, and CSRF for the removal (the caller registers these inside the browser scope). */
import type { FastifyInstance } from 'fastify';
import { removeUpload, uploadActivity } from '../../application/upload-activity.js';
import type { UploadDeps } from '../../application/deps.js';

const error = (code: string, message: string) => ({ error: code, message });

export function activityRoutes(app: FastifyInstance, deps: UploadDeps): void {
  app.get('/api/v1/activity', async () => uploadActivity(deps));

  app.delete<{ Params: { upload: string } }>('/api/v1/activity/uploads/:upload', async (request, reply) => {
    if (!/^[0-9a-f]{32}$/.test(request.params.upload))
      return reply.code(400).send(error('invalid_request', 'Need an upload id.'));
    const removed = await removeUpload(deps, request.params.upload);
    if (!removed.ok)
      return reply.code(removed.failure.status).send(error(removed.failure.error, removed.failure.message));
    return reply.code(204).send();
  });
}
