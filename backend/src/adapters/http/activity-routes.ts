/* Home's upload activity: unsealed uploads, and removing a refused one. Session
   required, and CSRF for the removal (the caller registers these inside the browser scope). Only
   the uploads of projects the caller uploads into are listed; one whose project is not known yet
   is the Owner's and Admins'. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { removeUpload, uploadActivity } from '../../application/upload-activity.js';
import { uploadProject } from '../../application/remove-project.js';
import type { UploadDeps } from '../../application/deps.js';
import { allows, roleOn, runsInstallation, type Standing } from '../../domain/access.js';

const error = (code: string, message: string) => ({ error: code, message });

const writes = (standing: Standing) => (project: string | null) =>
  runsInstallation(standing) || (project !== null && allows(roleOn(standing, project), 'write'));

export function activityRoutes(
  app: FastifyInstance,
  deps: UploadDeps,
  standingOf: (request: FastifyRequest) => Standing,
): void {
  app.get('/api/v1/activity', async (request) => {
    const standing = standingOf(request);
    return uploadActivity(deps, runsInstallation(standing) ? undefined : writes(standing));
  });

  app.delete<{ Params: { upload: string } }>('/api/v1/activity/uploads/:upload', async (request, reply) => {
    const id = request.params.upload;
    if (!/^[0-9a-f]{32}$/.test(id)) return reply.code(400).send(error('invalid_request', 'Need an upload id.'));
    const standing = standingOf(request);
    if (!runsInstallation(standing)) {
      const { uploads } = await deps.uploads.activity(1000);
      const found = uploads.find((upload) => upload.id === id);
      const project = found && uploadProject({ project: found.project, product: found.product?.name ?? null });
      if (project === undefined || !writes(standing)(project))
        return reply.code(404).send(error('upload_not_found', 'No such upload; start a new one.'));
    }
    const removed = await removeUpload(deps, id);
    if (!removed.ok)
      return reply.code(removed.failure.status).send(error(removed.failure.error, removed.failure.message));
    return reply.code(204).send();
  });
}
