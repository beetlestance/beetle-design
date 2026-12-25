/* Organisations, their members and moving a project between two. Behind the session guard: the
   route declares who may ask (route-access.ts) and each change checks again in its transaction.
   Looking a person up by email says only whether they can be added, and is limited. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  checkMemberLookupRequest,
  checkOrganisationMemberAddRequest,
  checkOrganisationMemberRequest,
  checkOrganisationRequest,
  checkProjectMoveRequest,
} from '@beetle-design/contracts';
import {
  addableByEmail,
  addMember,
  removeFromOrganisation,
  setMember,
  type NewMember,
  type OrganisationAccess,
} from '../../application/member-changes.js';
import { organisationMember, organisationMembers } from '../../application/member-views.js';
import {
  createOrganisation,
  deleteOrganisation,
  moveProject,
  organisationList,
  organisationView,
  previewMove,
  renameOrganisation,
} from '../../application/organisation-changes.js';
import type { Standing } from '../../domain/access.js';
import type { Outcome } from '../../domain/upload.js';
import { projectPathPattern } from './params.js';
import { answer, invalid, invalidBody, personPattern, state, type MemberRoutesDeps } from './member-http.js';

type OrganisationDeps = MemberRoutesDeps & { standingOf: (request: FastifyRequest) => Standing };

interface InOrganisation {
  Params: { organisation: string };
}
interface OneMember {
  Params: { organisation: string; id: string };
}
interface InProject {
  Params: { project: string };
}

const root = '/api/v1/organisations';
const members = `${root}/:organisation/members`;
const tooMany = { error: 'too_many_attempts', message: 'Too many lookups; wait a minute.' };

/** One organisation as the list shows it, after a change to it. */
async function organisationNow(
  deps: OrganisationDeps,
  request: FastifyRequest,
  { reply, outcome, status }: { reply: FastifyReply; outcome: Outcome<string>; status: number },
) {
  if (!outcome.ok) return answer(reply, outcome);
  const current = await state(deps);
  const found = current.organisations.find((o) => o.id === outcome.value);
  return found
    ? reply.code(status).send(organisationView(current, deps.standingOf(request), found))
    : reply.code(204).send();
}

function organisationRoutesOnly(app: FastifyInstance, deps: OrganisationDeps): void {
  app.get(root, async (request) => organisationList(await state(deps), deps.standingOf(request)));

  app.post(root, async (request, reply) => {
    const body = checkOrganisationRequest(request.body);
    if (!body.ok) return invalidBody(reply, body.errors);
    const outcome = await createOrganisation(deps, deps.editorOf(request), body.value.name);
    return organisationNow(deps, request, { reply, outcome, status: 201 });
  });

  app.patch<InOrganisation>(`${root}/:organisation`, async (request, reply) => {
    const body = checkOrganisationRequest(request.body);
    if (!body.ok) return invalidBody(reply, body.errors);
    const { organisation } = request.params;
    const outcome = await renameOrganisation(deps, deps.editorOf(request), organisation, body.value.name);
    return organisationNow(deps, request, { reply, outcome, status: 200 });
  });

  app.delete<InOrganisation>(`${root}/:organisation`, async (request, reply) =>
    answer(reply, await deleteOrganisation(deps, deps.editorOf(request), request.params.organisation), 204),
  );
}

/** One member's row, after a change to them. */
async function memberNow(
  deps: OrganisationDeps,
  request: FastifyRequest<InOrganisation>,
  { reply, outcome, status }: { reply: FastifyReply; outcome: Outcome<string>; status: number },
) {
  if (!outcome.ok) return answer(reply, outcome);
  const current = await state(deps);
  const user = current.users.find((found) => found.actor === outcome.value);
  const you = deps.editorOf(request).actor;
  return user
    ? reply.code(status).send(organisationMember(current, request.params.organisation, user, you))
    : reply.code(204).send();
}

function lookupRoute(app: FastifyInstance, deps: OrganisationDeps): void {
  app.post<InOrganisation>(`${members}/lookup`, async (request, reply) => {
    const body = checkMemberLookupRequest(request.body);
    if (!body.ok) return invalidBody(reply, body.errors);
    if (!(await deps.allowLookup(deps.editorOf(request).actor))) return reply.code(429).send(tooMany);
    const found = addableByEmail(await state(deps), request.params.organisation, body.value.email);
    return { addable: found !== undefined };
  });
}

function memberRoutesOf(app: FastifyInstance, deps: OrganisationDeps): void {
  app.get<InOrganisation>(members, async (request) => {
    const you = deps.editorOf(request).actor;
    return { members: organisationMembers(await state(deps), request.params.organisation, you) };
  });

  app.post<InOrganisation>(members, async (request, reply) => {
    const body = checkOrganisationMemberAddRequest(request.body);
    if (!body.ok) return invalidBody(reply, body.errors);
    const editor = deps.editorOf(request);
    if (body.value.email !== undefined && !(await deps.allowLookup(editor.actor))) return reply.code(429).send(tooMany);
    const outcome = await addMember(deps, editor, request.params.organisation, body.value as NewMember);
    return memberNow(deps, request, { reply, outcome, status: 201 });
  });

  app.put<OneMember>(`${members}/:id`, async (request, reply) => {
    const { organisation, id } = request.params;
    if (!personPattern.test(id)) return invalid(reply, 'Name a member by their id.');
    const body = checkOrganisationMemberRequest(request.body);
    if (!body.ok) return invalidBody(reply, body.errors);
    const at = { organisation, id };
    const outcome = await setMember(deps, deps.editorOf(request), at, body.value as OrganisationAccess);
    return memberNow(deps, request, { reply, outcome, status: 200 });
  });

  app.delete<OneMember>(`${members}/:id`, async (request, reply) => {
    const { organisation, id } = request.params;
    if (!personPattern.test(id)) return invalid(reply, 'Name a member by their id.');
    return answer(reply, await removeFromOrganisation(deps, deps.editorOf(request), { organisation, id }), 204);
  });
}

function moveRoutes(app: FastifyInstance, deps: OrganisationDeps): void {
  const path = '/api/v1/projects/:project/move';

  app.get<InProject>(path, async (request, reply) => {
    const { project } = request.params;
    const query = checkProjectMoveRequest(request.query);
    if (!projectPathPattern.test(project) || !query.ok) return invalid(reply, 'Need a project id and organisation.');
    const move = { project, organisation: query.value.organisation };
    return answer(reply, await previewMove(deps, deps.editorOf(request), move));
  });

  app.post<InProject>(path, async (request, reply) => {
    const { project } = request.params;
    const body = checkProjectMoveRequest(request.body);
    if (!projectPathPattern.test(project) || !body.ok) return invalid(reply, 'Need a project id and organisation.');
    const move = { project, organisation: body.value.organisation };
    return answer(reply, await moveProject(deps, deps.editorOf(request), move), 204);
  });
}

export function organisationRoutes(app: FastifyInstance, deps: OrganisationDeps): void {
  organisationRoutesOnly(app, deps);
  lookupRoute(app, deps);
  memberRoutesOf(app, deps);
  moveRoutes(app, deps);
}
