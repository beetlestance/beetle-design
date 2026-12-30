/* People across the installation and their roles on one project. Behind the session guard: the
   members list needs the Owner or an installation Admin, a project's members that project's Admin
   (route-access.ts); who may change whom is checked in the same transaction as the change. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { checkMemberRequest, checkProjectMemberRequest } from '@beetle-design/contracts';
import { changeMember, changeProjectMember } from '../../application/member-changes.js';
import { removeMember } from '../../application/member-removal.js';
import { installationMembers, projectMembers } from '../../application/member-views.js';
import { projectPathPattern } from './params.js';
import { answer, invalid, invalidBody, personPattern, state, type MemberRoutesDeps } from './member-http.js';

interface ById {
  Params: { id: string };
}
interface InProject {
  Params: { project: string; id: string };
}

function membersRoutes(app: FastifyInstance, deps: MemberRoutesDeps): void {
  const listed = async (request: FastifyRequest) =>
    installationMembers(await state(deps), deps.editorOf(request).actor);

  app.get('/api/v1/members', async (request) => ({ access: deps.mode, members: await listed(request) }));

  app.patch<ById>('/api/v1/members/:id', async (request, reply) => {
    const { id } = request.params;
    if (!personPattern.test(id)) return invalid(reply, 'Name a member by their id.');
    const body = checkMemberRequest(request.body);
    if (!body.ok) return invalidBody(reply, body.errors);
    const outcome = await changeMember(deps, deps.editorOf(request), id, body.value);
    if (!outcome.ok) return answer(reply, outcome);
    return reply.send((await listed(request)).find((member) => member.id === id));
  });

  app.delete<ById>('/api/v1/members/:id', async (request, reply) => {
    const { id } = request.params;
    if (!personPattern.test(id)) return invalid(reply, 'Name a member by their id.');
    return answer(reply, await removeMember(deps, deps.editorOf(request), id), 204);
  });
}

function projectMemberRoutes(app: FastifyInstance, deps: MemberRoutesDeps): void {
  const path = '/api/v1/projects/:project/members';

  app.get<{ Params: { project: string } }>(path, async (request, reply) => {
    const { project } = request.params;
    if (!projectPathPattern.test(project)) return invalid(reply, 'Need a project id.');
    const current = await state(deps);
    if (!current.projects.some((found) => found.id === project))
      return reply.code(404).send({ error: 'project_not_found', message: 'No such project.' });
    return { members: projectMembers(current, project, deps.editorOf(request).actor) };
  });

  const change = async (request: FastifyRequest<InProject>, reply: FastifyReply, sent: unknown) => {
    const { project, id } = request.params;
    if (!projectPathPattern.test(project) || !personPattern.test(id))
      return invalid(reply, 'Need a project id and a member id.');
    const body = sent === null ? { ok: true as const, value: { role: null } } : checkProjectMemberRequest(sent);
    if (!body.ok) return invalidBody(reply, body.errors);
    const input = { project, id, role: body.value.role };
    return answer(reply, await changeProjectMember(deps, deps.editorOf(request), input), 204);
  };

  app.put<InProject>(`${path}/:id`, (request, reply) => change(request, reply, request.body ?? {}));
  app.delete<InProject>(`${path}/:id`, (request, reply) => change(request, reply, null));
}

export function memberRoutes(app: FastifyInstance, deps: MemberRoutesDeps): void {
  membersRoutes(app, deps);
  projectMemberRoutes(app, deps);
}
