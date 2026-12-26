/* Home's upload activity: unsealed uploads, and removing a refused or cancelled one. Session
   required, and CSRF for the removal (the caller registers these inside the browser scope). Only
   the uploads of projects the caller uploads into are listed; one whose project is not known yet
   is the Owner's and Admins'. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { removeUpload, uploadActivity } from '../../application/upload-activity.js';
import { uploadProject } from '../../application/remove-project.js';
import type { UploadDeps } from '../../application/deps.js';
import { allows, roleOn, runsInstallation, sees, type ProjectRef, type Standing } from '../../domain/access.js';
import { stillFor } from './upload-access.js';

const error = (code: string, message: string) => ({ error: code, message });

/** The uploads of projects the caller writes in, and those for an organisation they are Admin of. */
const writes =
  (standing: Standing, places: ReadonlyMap<string, string>) =>
  (project: string | null, organisation: string | null) => {
    const stored = stillFor(project, organisation, (id) => places.get(id));
    return (
      runsInstallation(standing) ||
      (stored !== null && standing.organisations.get(stored) === 'admin') ||
      (project !== null && allows(roleOn(standing, project), 'write'))
    );
  };

interface ActivitySession {
  standingOf: (request: FastifyRequest) => Standing;
  projects: () => Promise<ProjectRef[]>;
}

/** Whether the upload is one the caller's own list would show. */
async function listedFor(deps: UploadDeps, writable: ReturnType<typeof writes>, id: string): Promise<boolean> {
  const { uploads } = await deps.uploads.activity(1000);
  const found = uploads.find((upload) => upload.id === id);
  if (!found) return false;
  const project = uploadProject({ project: found.project, product: found.product?.name ?? null });
  return writable(project, found.organisation);
}

export function activityRoutes(
  app: FastifyInstance,
  deps: UploadDeps,
  { standingOf, projects }: ActivitySession,
): void {
  const placesNow = async () => new Map((await projects()).map((p) => [p.id, p.organisation]));

  app.get('/api/v1/activity', async (request) => {
    const standing = standingOf(request);
    const places = await placesNow();
    const reader = { lists: writes(standing, places), sees: (o: string) => sees(standing, o) };
    return uploadActivity(deps, places, runsInstallation(standing) ? undefined : reader);
  });

  type Removing = { Params: { upload: string }; Querystring: { cancel?: string } };
  app.delete<Removing>('/api/v1/activity/uploads/:upload', async (request, reply) => {
    const id = request.params.upload;
    if (!/^[0-9a-f]{32}$/.test(id)) return reply.code(400).send(error('invalid_request', 'Need an upload id.'));
    const standing = standingOf(request);
    if (!(runsInstallation(standing) || (await listedFor(deps, writes(standing, await placesNow()), id))))
      return reply.code(404).send(error('upload_not_found', 'No such upload; start a new one.'));
    const removed = await removeUpload(deps, id, request.query.cancel === 'true');
    if (!removed.ok)
      return reply.code(removed.failure.status).send(error(removed.failure.error, removed.failure.message));
    return reply.code(204).send();
  });
}
