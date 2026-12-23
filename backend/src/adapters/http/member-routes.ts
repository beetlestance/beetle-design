/* Members, access rules and project roles (decision 022, stage 3). Behind the session guard: the
   members and rules routes need the Owner or an Admin, a project's members that project's Admin
   (route-access.ts); who may change whom is checked in the same transaction as the change. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { checkAccessRuleRequest, checkMemberRequest, checkProjectMemberRequest } from '@beetle-design/contracts';
import type { AccessDeps, Editor } from '../../application/access-deps.js';
import { changeMember, changeProjectMember, removeMember } from '../../application/member-changes.js';
import { members, projectMembers, ruleView } from '../../application/member-views.js';
import { addRule, removeRule } from '../../application/rule-changes.js';
import { maxAccessRules } from '../../domain/access-entries.js';
import type { Outcome } from '../../domain/upload.js';
import { projectPathPattern } from './params.js';

export interface MemberRoutesDeps extends AccessDeps {
  access: AccessDeps['access'];
  mode: 'local' | 'network';
  /** BEETLE_DESIGN_OIDC_OWNER_EMAIL, which is the owner's even before the owner first signs in. */
  ownerEmail: string | undefined;
  editorOf: (request: FastifyRequest) => Editor;
}

const idPattern = /^(user:[0-9a-f]{16}|[A-Za-z0-9_-]{1,64})$/;
const error = (code: string, message: string) => ({ error: code, message });

function answer<T>(reply: FastifyReply, outcome: Outcome<T>, status = 200) {
  if (!outcome.ok) {
    const { status: code, error: name, message, reason } = outcome.failure;
    return reply.code(code).send({ ...error(name, message), ...(reason ? { reason } : {}) });
  }
  return status === 204 ? reply.code(204).send() : reply.code(status).send(outcome.value);
}

const invalid = (reply: FastifyReply, message: string) => reply.code(400).send(error('invalid_request', message));
const invalidBody = (reply: FastifyReply, errors: string[]) =>
  invalid(reply, errors.slice(0, 5).join('; ').slice(0, 1000));

interface ById {
  Params: { id: string };
}
interface InProject {
  Params: { project: string; id: string };
}

const state = (deps: MemberRoutesDeps) => deps.access.state(deps.now().toISOString());

/** The members list's row for one id, after a change. */
async function memberNow(deps: MemberRoutesDeps, request: FastifyRequest, id: string) {
  return members(await state(deps), deps.editorOf(request).actor).find((member) => member.id === id);
}

function membersRoutes(app: FastifyInstance, deps: MemberRoutesDeps): void {
  app.get('/api/v1/members', async (request) => ({
    access: deps.mode,
    members: members(await state(deps), deps.editorOf(request).actor),
  }));

  app.patch<ById>('/api/v1/members/:id', async (request, reply) => {
    const { id } = request.params;
    if (!idPattern.test(id)) return invalid(reply, 'Name a member by their id.');
    const body = checkMemberRequest(request.body);
    if (!body.ok) return invalidBody(reply, body.errors);
    const outcome = await changeMember(deps, deps.editorOf(request), id, body.value);
    if (!outcome.ok) return answer(reply, outcome);
    const member = await memberNow(deps, request, id);
    return member ? reply.send(member) : reply.code(204).send();
  });

  app.delete<ById>('/api/v1/members/:id', async (request, reply) => {
    if (!idPattern.test(request.params.id)) return invalid(reply, 'Name a member by their id.');
    return answer(reply, await removeMember(deps, deps.editorOf(request), request.params.id));
  });
}

function ruleRoutes(app: FastifyInstance, deps: MemberRoutesDeps): void {
  app.get('/api/v1/access-rules', async () => {
    const current = await state(deps);
    return {
      access: deps.mode,
      limit: maxAccessRules,
      rules: current.rules.map((rule) => ruleView(current, rule)),
    };
  });

  app.post('/api/v1/access-rules', async (request, reply) => {
    if (deps.mode !== 'network')
      return reply
        .code(409)
        .send(error('access_rules_need_network', 'People sign in with OpenID Connect, which needs network access.'));
    const body = checkAccessRuleRequest(request.body);
    if (!body.ok) return invalidBody(reply, body.errors);
    const outcome = await addRule(deps, deps.editorOf(request), body.value, deps.ownerEmail);
    if (!outcome.ok) return answer(reply, outcome);
    return reply.code(201).send(ruleView(await state(deps), outcome.value));
  });

  app.delete<ById>('/api/v1/access-rules/:id', async (request, reply) => {
    if (!idPattern.test(request.params.id)) return invalid(reply, 'Name a rule by its id.');
    return answer(reply, await removeRule(deps, deps.editorOf(request), request.params.id));
  });
}

function projectMemberRoutes(app: FastifyInstance, deps: MemberRoutesDeps): void {
  const path = '/api/v1/projects/:project/members';

  app.get<{ Params: { project: string } }>(path, async (request, reply) => {
    const { project } = request.params;
    if (!projectPathPattern.test(project)) return invalid(reply, 'Need a project id.');
    if (!(await deps.projects()).some((found) => found.id === project))
      return reply.code(404).send(error('project_not_found', 'No such project.'));
    return { members: projectMembers(await state(deps), project, deps.editorOf(request).actor) };
  });

  const change = async (request: FastifyRequest<InProject>, reply: FastifyReply, role: unknown) => {
    const { project, id } = request.params;
    if (!projectPathPattern.test(project) || !idPattern.test(id))
      return invalid(reply, 'Need a project id and a member id.');
    const body = role === null ? { ok: true as const, value: { role: null } } : checkProjectMemberRequest(role);
    if (!body.ok) return invalidBody(reply, body.errors);
    const input = { project, id, role: body.value.role };
    return answer(reply, await changeProjectMember(deps, deps.editorOf(request), input), 204);
  };

  app.put<InProject>(`${path}/:id`, (request, reply) => change(request, reply, request.body ?? {}));
  app.delete<InProject>(`${path}/:id`, (request, reply) => change(request, reply, null));
}

export function memberRoutes(app: FastifyInstance, deps: MemberRoutesDeps): void {
  membersRoutes(app, deps);
  ruleRoutes(app, deps);
  projectMemberRoutes(app, deps);
}
