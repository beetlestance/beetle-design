/* Home's project list, and removing a whole project. Session required, and CSRF for the removal
   (the caller registers these inside the browser scope). The list shows only the projects the
   caller has a role on. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { auditOf, type Editor } from '../../application/access-deps.js';
import { listProjects, type ListDeps } from '../../application/list-projects.js';
import { removeProject, type RemovalDeps } from '../../application/remove-project.js';
import { roleOn } from '../../domain/access.js';
import { projectPathPattern } from './params.js';
import type { Caller } from './session/index.js';

const error = (code: string, message: string) => ({ error: code, message });

export interface ProjectRouteDeps {
  list: ListDeps;
  removal: RemovalDeps;
  projects: () => Promise<{ id: string; name: string }[]>;
  callerOf: (request: FastifyRequest) => Caller;
  editorOf: (request: FastifyRequest) => Editor;
}

interface Removing {
  Params: { project: string };
  Querystring: { createdAt?: string | string[] };
}

export function projectRoutes(app: FastifyInstance, deps: ProjectRouteDeps): void {
  app.get<{ Querystring: { summary?: string } }>('/api/v1/projects', async (request, reply) => {
    const { summary } = request.query;
    if (summary !== undefined && summary !== 'home')
      return reply.code(400).send(error('invalid_request', 'Unknown project summary.'));
    const { standing } = deps.callerOf(request);
    return listProjects(deps.list, (project) => roleOn(standing, project) !== null, summary === 'home');
  });

  app.delete<Removing>('/api/v1/projects/:project', async (request, reply) => {
    const { project } = request.params;
    const { createdAt } = request.query;
    if (!projectPathPattern.test(project)) return reply.code(400).send(error('invalid_request', 'Need a project id.'));
    if (createdAt !== undefined && typeof createdAt !== 'string')
      return reply.code(400).send(error('invalid_request', 'Name one createdAt.'));
    const name = (await deps.projects()).find((found) => found.id === project)?.name ?? project;
    const record = auditOf(deps.removal.runtime, deps.editorOf(request), {
      action: 'project_removed',
      target: name,
      project,
      detail: name,
    });
    const removed = await removeProject(deps.removal, project, record, createdAt);
    if (!removed.ok)
      return reply.code(removed.failure.status).send(error(removed.failure.error, removed.failure.message));
    return reply.code(204).send();
  });
}
