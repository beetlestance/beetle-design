/* Reading and changing a project's settings. Session required, and CSRF for a change (the caller
   registers these inside the browser scope); the roles are declared in route-access.ts. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { checkProjectSettingsRequest } from '@beetle-design/contracts';
import type { Editor } from '../../application/access-deps.js';
import { changeSettings, readSettings, type SettingsDeps } from '../../application/project-settings.js';
import { answer, invalid, invalidBody } from './member-http.js';
import { projectPathPattern } from './params.js';

export type ProjectSettingsRouteDeps = SettingsDeps & { editorOf: (request: FastifyRequest) => Editor };

interface InProject {
  Params: { project: string };
}

export function projectSettingsRoutes(app: FastifyInstance, deps: ProjectSettingsRouteDeps): void {
  const path = '/api/v1/projects/:project/settings';

  app.get<InProject>(path, async (request, reply) => {
    const { project } = request.params;
    if (!projectPathPattern.test(project)) return invalid(reply, 'Need a project id.');
    return answer(reply, await readSettings(deps, project));
  });

  app.patch<InProject>(path, async (request, reply) => {
    const { project } = request.params;
    if (!projectPathPattern.test(project)) return invalid(reply, 'Need a project id.');
    const body = checkProjectSettingsRequest(request.body);
    if (!body.ok) return invalidBody(reply, body.errors);
    const changed = await changeSettings(deps.access, deps.editorOf(request), project, body.value);
    if (!changed.ok) return answer(reply, changed);
    return answer(reply, await readSettings(deps, project));
  });
}
