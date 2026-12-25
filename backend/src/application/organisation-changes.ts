/* Organisations (create, rename, delete) and moving a project from one to another. Each change and
   its audit row are planned from the state and applied in one transaction. */
import {
  administers,
  highest,
  runsInstallation,
  sees,
  type AccessState,
  type Organisation,
  type ProjectRef,
  type ProjectRole,
  type Standing,
} from '../domain/access.js';
import { fail, type Outcome } from '../domain/upload.js';
import { auditOf, revocationOfLost, type AccessDeps, type Editor } from './access-deps.js';
import { done, forbidden, noOrganisation, organisationRefusal, refused } from './member-changes.js';
import { organisationMembers } from './member-views.js';
import { editorNow } from './tokens.js';

const nameLimit = 60;
// eslint-disable-next-line no-control-regex -- control characters are what it matches
const invisible = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069]/;

/** A name as sent: trimmed, 1 to 60 visible characters; undefined when refused. */
function organisationName(sent: string): string | undefined {
  const name = sent.trim();
  if (!name || invisible.test(name) || [...name].length > nameLimit) return undefined;
  return name;
}

const badName = () => fail(400, 'invalid_request', `Name the organisation in 1 to ${nameLimit} visible characters.`);

export function organisationView(state: AccessState, standing: Standing, organisation: Organisation) {
  const { id, name, createdAt } = organisation;
  const installation = runsInstallation(standing);
  const projects = state.projects.filter(
    (p) => p.organisation === id && (installation || standing.projects.has(p.id)),
  ).length;
  return {
    id,
    name,
    createdAt,
    role: installation ? ('admin' as const) : (standing.organisations.get(id) ?? null),
    projects,
    people: administers(standing, id) ? organisationMembers(state, id, '').length : null,
  };
}

/** The organisations the caller sees, oldest first. */
export const organisationList = (state: AccessState, standing: Standing) => ({
  create: runsInstallation(standing),
  organisations: state.organisations
    .filter((o) => sees(standing, o.id))
    .map((o) => organisationView(state, standing, o)),
});

export function createOrganisation(deps: AccessDeps, asked: Editor, sent: string) {
  const name = organisationName(sent);
  const organisation = { id: deps.newId(), name: name ?? '', createdAt: deps.now().toISOString() };
  return deps.access.change<Outcome<string>>(organisation.createdAt, (state) => {
    const editor = editorNow(state, asked);
    if (!runsInstallation(editor.standing)) return refused(forbidden());
    if (!name) return refused(badName());
    const event = auditOf(deps, editor, { action: 'organisation_created', target: name, detail: name });
    return done(organisation.id, [{ putOrganisation: organisation }, { audit: event }]);
  });
}

export function renameOrganisation(deps: AccessDeps, asked: Editor, id: string, sent: string) {
  return deps.access.change<Outcome<string>>(deps.now().toISOString(), (state) => {
    const editor = editorNow(state, asked);
    const no = organisationRefusal(state, editor, id);
    if (no) return refused(no);
    const found = state.organisations.find((o) => o.id === id) as Organisation;
    const name = organisationName(sent);
    if (!name) return refused(badName());
    if (name === found.name) return done(id);
    const detail = `${found.name} is now ${name}`;
    const event = auditOf(deps, editor, { action: 'organisation_renamed', target: name, detail });
    return done(id, [{ putOrganisation: { ...found, name } }, { audit: event }]);
  });
}

/** Deletes an organisation with no project, never the last one. */
export function deleteOrganisation(deps: AccessDeps, asked: Editor, id: string) {
  return deps.access.change<Outcome<null>>(deps.now().toISOString(), (state) => {
    const editor = editorNow(state, asked);
    if (!runsInstallation(editor.standing)) return refused(forbidden());
    const found = state.organisations.find((o) => o.id === id);
    if (!found) return refused(noOrganisation());
    if (state.projects.some((p) => p.organisation === id))
      return refused(
        fail(409, 'organisation_not_empty', 'It has projects. Move them to another organisation or remove them first.'),
      );
    if (state.organisations.length === 1)
      return refused(fail(409, 'last_organisation', 'An installation keeps at least one organisation.'));
    const after = { ...state, organisationGrants: state.organisationGrants.filter((g) => g.organisation !== id) };
    const event = auditOf(deps, editor, { action: 'organisation_deleted', target: found.name, detail: found.name });
    return done(null, [
      { dropOrganisation: id },
      { audit: event },
      ...revocationOfLost(deps, { state, after, editor, label: found.name }),
    ]);
  });
}

export interface MoveRequest {
  project: string;
  organisation: string;
}

interface Move {
  project: ProjectRef;
  from: Organisation;
  to: Organisation;
}

/** A move needs Admin of both organisations. A target the caller does not see reads as absent. */
function moveOf(state: AccessState, standing: Standing, { project: id, organisation }: MoveRequest): Outcome<Move> {
  const project = state.projects.find((p) => p.id === id);
  if (!project) return fail(404, 'project_not_found', 'No such project.');
  if (!administers(standing, project.organisation)) return forbidden();
  const to = state.organisations.find((o) => o.id === organisation);
  if (!to || !sees(standing, organisation)) return noOrganisation();
  if (!administers(standing, organisation)) return forbidden();
  if (project.organisation === organisation) return fail(409, 'same_organisation', 'The project is in it already.');
  const from = state.organisations.find((o) => o.id === project.organisation) as Organisation;
  return { ok: true, value: { project, from, to } };
}

interface Effect {
  id: string;
  name: string | null;
}

/** The people other than the mover who are Admin of this project alone, when the mover is not the
    Owner: a move drops that role, and only the Owner removes Admin. Someone who is Admin of the
    destination organisation loses nothing. */
function keptForOwner(state: AccessState, editor: Editor, { project, to }: Move): Effect[] {
  if (editor.standing.installation === 'owner') return [];
  const admins = new Set(
    state.grants.filter((g) => g.project === project.id && g.role === 'admin').map((g) => g.holder),
  );
  for (const g of state.organisationGrants) {
    if (g.organisation === to.id && g.role === 'admin') admins.delete(g.holder);
  }
  return state.users
    .filter((user) => user.actor !== editor.actor && !user.blocked && admins.has(user.actor))
    .map(({ actor: id, name }) => ({ id, name }));
}

/** What each person holds on the project before and after. The Owner and installation Admins keep
    their access, so they are not listed. */
function effects(state: AccessState, { project, from, to }: Move) {
  const gain: (Effect & { role: ProjectRole })[] = [];
  const change: (Effect & { from: ProjectRole; to: ProjectRole })[] = [];
  const lose: (Effect & { role: ProjectRole; projectOnly: boolean })[] = [];
  const roleIn = (holder: string, organisation: string) =>
    state.organisationGrants.find((g) => g.holder === holder && g.organisation === organisation)?.role;
  for (const user of state.users.filter((u) => !u.role && !u.blocked)) {
    const { actor: id, name } = user;
    const single = state.grants.find((g) => g.holder === id && g.project === project.id)?.role;
    const whole = roleIn(id, from.id);
    const before = highest([whole, single]);
    const after = roleIn(id, to.id);
    if (!before && after) gain.push({ id, name, role: after });
    else if (before && !after) lose.push({ id, name, role: before, projectOnly: !whole });
    else if (before && after && before !== after) change.push({ id, name, from: before, to: after });
  }
  const named = ({ id, name }: Organisation) => ({ id, name });
  return { from: named(from), to: named(to), gain, change, lose };
}

export async function previewMove(deps: AccessDeps, editor: Editor, move: MoveRequest) {
  const state = await deps.access.state(deps.now().toISOString());
  const now = editorNow(state, editor);
  const found = moveOf(state, now.standing, move);
  if (!found.ok) return found;
  const value = { ...effects(state, found.value), needsOwner: keptForOwner(state, now, found.value) };
  return { ok: true as const, value };
}

/** Moves the project. Roles held on it alone are dropped, so nobody carries access into the other
    organisation. */
export function moveProject(deps: AccessDeps, asked: Editor, move: MoveRequest) {
  return deps.access.change<Outcome<null>>(deps.now().toISOString(), (state) => {
    const editor = editorNow(state, asked);
    const found = moveOf(state, editor.standing, move);
    if (!found.ok) return refused(found);
    const { project, from, to } = found.value;
    if (keptForOwner(state, editor, found.value).length > 0)
      return refused(
        fail(403, 'owner_only', 'Someone is Admin of this project alone, and only the Owner removes Admin.'),
      );
    const after = {
      ...state,
      projects: state.projects.map((p) => (p.id === project.id ? { ...p, organisation: to.id } : p)),
      grants: state.grants.filter((g) => g.project !== project.id),
    };
    const event = auditOf(deps, editor, {
      action: 'project_moved',
      target: project.name,
      project: project.id,
      detail: `${project.name}: ${from.name} → ${to.name}`,
    });
    return done(null, [
      { moveProject: { project: project.id, organisation: to.id } },
      { audit: event },
      ...revocationOfLost(deps, { state, after, editor, label: project.name }),
    ]);
  });
}
