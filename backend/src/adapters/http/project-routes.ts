/* Home's project list, and removing a whole project. Session required, and CSRF for the removal
   (the caller registers these inside the browser scope). */
import type { FastifyInstance } from 'fastify';
import { listProjects } from '../../application/list-projects.js';
import { removeProject, type RemovalDeps } from '../../application/remove-project.js';
import type { ProjectStore } from '../../ports/project-store.js';
import { projectIdPattern } from './params.js';

const error = (code: string, message: string) => ({ error: code, message });

export function projectRoutes(app: FastifyInstance, store: ProjectStore, deps: RemovalDeps): void {
  app.get('/api/v1/projects', async () => listProjects(store));

  app.delete<{ Params: { project: string } }>('/api/v1/projects/:project', async (request, reply) => {
    if (!projectIdPattern.test(request.params.project))
      return reply.code(400).send(error('invalid_request', 'Need a project id.'));
    const removed = await removeProject(deps, request.params.project);
    if (!removed.ok)
      return reply.code(removed.failure.status).send(error(removed.failure.error, removed.failure.message));
    return reply.code(204).send();
  });
}
