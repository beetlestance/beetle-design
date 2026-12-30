/* Changing what a person holds: their role on an organisation, their roles on single projects, the
   installation's Admin role and blocking. Only the Owner gives or removes Admin, anywhere; an
   organisation's Admin manages its Reviewers and Viewers and never the Owner or another Admin. Each
   change and its audit row are planned here and applied in one transaction. */
import {
  administers,
  allows,
  holdsAdmin,
  isMember,
  roleOn,
  rolesIn,
  runsInstallation,
  type AccessState,
  type ProjectRole,
  type User,
} from '../domain/access.js';
import { normaliseEmail } from '../domain/access-entries.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { Change, Write } from '../ports/access.js';
import {
  auditOf,
  browsers,
  labelOf,
  revocation,
  revocationOfLost,
  roleWord,
  type AccessDeps,
  type Editor,
} from './access-deps.js';
import { editorNow } from './tokens.js';

export type OrganisationChoice = ProjectRole | 'chosen';

export interface SingleRole {
  id: string;
  role: ProjectRole;
}

export interface OrganisationAccess {
  role: OrganisationChoice;
  /** Replaces the roles on single projects of the organisation; left as they are when not given. */
  projects?: SingleRole[];
}

/** Who to add: by id (the installation's Admins) or by their exact email. */
export type NewMember = OrganisationAccess & { id?: string; email?: string };

export const done = <T>(value: T, writes: Write[] = []): Change<Outcome<T>> => ({
  writes,
  result: { ok: true, value },
});
export const refused = <T>(result: Outcome<T>): Change<Outcome<T>> => ({ writes: [], result });

export const noMember = () => fail(404, 'member_not_found', 'No such member; they may be removed already.');
const notAddable = () => fail(404, 'member_not_found', 'That person cannot be added.');
export const noOrganisation = () => fail(404, 'organisation_not_found', 'No such organisation.');
export const forbidden = () => fail(403, 'forbidden_role', 'Your role cannot do that here.');
const ownerFixed = () => fail(403, 'owner_only', 'The Owner’s role cannot be changed.');
const ownerOnly = () => fail(403, 'owner_only', 'Only the Owner gives, changes or removes the Admin role.');
const installationAdmin = () => fail(409, 'installation_admin', 'An installation Admin holds every project.');
const noAccessLeft = () => fail(409, 'no_access_left', 'That leaves no access. Remove the member instead.');
const noSuchProject = () => fail(404, 'project_not_found', 'No such project in this organisation.');
const invalid = (message: string) => fail(400, 'invalid_request', message);

/** The person with this verified email who can be added: not blocked, not an installation Admin and
    holding nothing in the organisation. When more than one account that is not blocked holds the
    address, none is picked: the installation adds one of them by id. Every person is looked at
    whatever the answer, so it takes about the same time for any email. */
export function addableByEmail(state: AccessState, organisation: string, email: string): User | undefined {
  const wanted = normaliseEmail(email);
  const [found, ...others] = state.users.filter((user) => {
    const theirs = user.email === null ? undefined : normaliseEmail(user.email);
    return theirs !== undefined && theirs === wanted && user.verified && !user.blocked;
  });
  if (!found || others.length > 0 || found.role !== null) return undefined;
  return isMember(state, found.actor, organisation) ? undefined : found;
}

interface Planned {
  state: AccessState;
  editor: Editor;
  organisation: string;
  target: User;
}

const inOrganisation = (state: AccessState, organisation: string) =>
  new Set(state.projects.filter((p) => p.organisation === organisation).map((p) => p.id));

/** The state with the person's roles in the organisation replaced. */
function withRoles(
  { state, organisation, target }: Planned,
  role: ProjectRole | null,
  projects: readonly SingleRole[],
): AccessState {
  const holder = target.actor;
  const inside = inOrganisation(state, organisation);
  return {
    ...state,
    grants: [
      ...state.grants.filter((g) => g.holder !== holder || !inside.has(g.project)),
      ...projects.map((p) => ({ holder, project: p.id, role: p.role })),
    ],
    organisationGrants: [
      ...state.organisationGrants.filter((g) => g.holder !== holder || g.organisation !== organisation),
      ...(role ? [{ holder, organisation, role }] : []),
    ],
  };
}

function rolesWrites({ organisation, target }: Planned, after: AccessState): Write[] {
  const holder = target.actor;
  const grants = after.grants.filter((g) => g.holder === holder).map(({ project, role }) => ({ project, role }));
  const role = rolesIn(after, holder, organisation).role;
  return [{ setGrants: { holder, grants } }, { setOrganisationGrant: { holder, organisation, role } }];
}

/** "Reviewer in Juniper Works · Viewer on Mossy". */
function describe({ state, organisation }: Planned, role: ProjectRole | null, projects: readonly SingleRole[]): string {
  const organisationName = state.organisations.find((o) => o.id === organisation)?.name ?? organisation;
  const names = new Map(state.projects.map((p) => [p.id, p.name]));
  const whole = role ? [`${roleWord[role]} in ${organisationName}`] : [];
  return [...whole, ...projects.map((p) => `${roleWord[p.role]} on ${names.get(p.id) ?? p.id}`)].join(' · ');
}

/** Why the editor may not touch this person in this organisation. */
function targetRefusal({ state, editor, organisation, target }: Planned) {
  if (target.role === 'owner') return ownerFixed();
  if (target.role === 'admin') return installationAdmin();
  if (editor.standing.installation === 'owner') return undefined;
  const { role, projects } = rolesIn(state, target.actor, organisation);
  return role === 'admin' || projects.some((p) => p.role === 'admin') ? ownerOnly() : undefined;
}

/** Why the access asked for cannot be given. */
function accessRefusal({ state, editor, organisation }: Planned, access: OrganisationAccess) {
  const ids = access.projects?.map((p) => p.id) ?? [];
  if (new Set(ids).size !== ids.length) return invalid('Name each project once.');
  const givesAdmin = access.role === 'admin' || access.projects?.some((p) => p.role === 'admin');
  if (givesAdmin && editor.standing.installation !== 'owner') return ownerOnly();
  const inside = inOrganisation(state, organisation);
  return ids.every((id) => inside.has(id)) ? undefined : noSuchProject();
}

/** The audit row of a first grant in an organisation, or of a change to one. */
function rolesEvent(
  deps: AccessDeps,
  planned: Planned,
  { role, projects }: { role: ProjectRole | null; projects: readonly SingleRole[] },
) {
  const { state, editor, organisation, target } = planned;
  const label = labelOf(target);
  return auditOf(deps, editor, {
    action: isMember(state, target.actor, organisation) ? 'role_changed' : 'member_added',
    target: label,
    project: projects.length === 1 && !role ? projects[0]?.id : null,
    detail: `${label}: ${describe(planned, role, projects)}`,
  });
}

function setPlan(deps: AccessDeps, planned: Planned, access: OrganisationAccess): Change<Outcome<string>> {
  const { state, editor, organisation, target } = planned;
  const no = targetRefusal(planned) ?? accessRefusal(planned, access);
  if (no) return refused(no);
  const role = access.role === 'chosen' ? null : access.role;
  const projects = access.projects ?? rolesIn(state, target.actor, organisation).projects;
  if (!role && projects.length === 0) return refused(noAccessLeft());
  const after = withRoles(planned, role, projects);
  return done(target.actor, [
    ...rolesWrites(planned, after),
    { audit: rolesEvent(deps, planned, { role, projects }) },
    ...revocationOfLost(deps, { state, after, editor, label: labelOf(target) }),
  ]);
}

/** Why the editor may not manage this organisation's members, asked again inside the change. */
export function organisationRefusal(state: AccessState, editor: Editor, organisation: string) {
  if (!state.organisations.some((o) => o.id === organisation)) return noOrganisation();
  return administers(editor.standing, organisation) ? undefined : forbidden();
}

/** Why the person found cannot be added: an email says nothing more than "cannot". */
function addRefusal({ state, organisation, target }: Planned) {
  if (target.role === null && isMember(state, target.actor, organisation))
    return fail(409, 'already_member', 'They are a member already; change their role instead.');
  return undefined;
}

/** Adds a person who has signed in; answers their id. */
export function addMember(deps: AccessDeps, asked: Editor, organisation: string, member: NewMember) {
  return deps.access.change<Outcome<string>>(deps.now().toISOString(), (state) => {
    const editor = editorNow(state, asked);
    const no = organisationRefusal(state, editor, organisation);
    if (no) return refused(no);
    const { id, email } = member;
    if ((id === undefined) === (email === undefined)) return refused(invalid('Name the person by id or by email.'));
    if (id !== undefined && !runsInstallation(editor.standing)) return refused(forbidden());
    const target =
      id === undefined
        ? addableByEmail(state, organisation, email ?? '')
        : state.users.find((user) => user.actor === id && !user.blocked);
    if (!target) return refused(notAddable());
    const planned = { state, editor, organisation, target };
    const already = addRefusal(planned);
    return already ? refused(already) : setPlan(deps, planned, member);
  });
}

interface MemberId {
  organisation: string;
  id: string;
}

/** Finds a member of the organisation for a change to them. */
function memberPlan(state: AccessState, editor: Editor, { organisation, id }: MemberId): Outcome<Planned> {
  const no = organisationRefusal(state, editor, organisation);
  if (no) return no;
  const target = state.users.find((user) => user.actor === id && !user.blocked);
  if (!target || (target.role === null && !isMember(state, id, organisation))) return noMember();
  return { ok: true, value: { state, editor, organisation, target } };
}

export function setMember(deps: AccessDeps, editor: Editor, at: MemberId, access: OrganisationAccess) {
  return deps.access.change<Outcome<string>>(deps.now().toISOString(), (state) => {
    const found = memberPlan(state, editorNow(state, editor), at);
    return found.ok ? setPlan(deps, found.value, access) : refused(found);
  });
}

/** Takes everything the person holds in the organisation; they stay signed in. */
export function removeFromOrganisation(deps: AccessDeps, asked: Editor, at: MemberId) {
  return deps.access.change<Outcome<null>>(deps.now().toISOString(), (state) => {
    const editor = editorNow(state, asked);
    const found = memberPlan(state, editor, at);
    if (!found.ok) return refused(found);
    const planned = found.value;
    const no = targetRefusal(planned);
    if (no) return refused(no);
    const after = withRoles(planned, null, []);
    const label = labelOf(planned.target);
    const name = state.organisations.find((o) => o.id === at.organisation)?.name ?? at.organisation;
    const event = auditOf(deps, editor, { action: 'member_removed', target: label, detail: `${label}: ${name}` });
    return done(null, [
      ...rolesWrites(planned, after),
      { audit: event },
      ...revocationOfLost(deps, { state, after, editor, label }),
    ]);
  });
}

/** One change to a person across the installation. */
export interface MemberPatch {
  /** Null takes the installation's Admin role away. */
  installation?: 'admin' | null;
  blocked?: boolean;
}

interface Patching {
  state: AccessState;
  editor: Editor;
  target: User;
}

const withoutGrants = (state: AccessState, user: User): AccessState => ({
  ...state,
  users: state.users.map((found) => (found.actor === user.actor ? user : found)),
  grants: state.grants.filter((g) => g.holder !== user.actor),
  organisationGrants: state.organisationGrants.filter((g) => g.holder !== user.actor),
});

/** Ends the person's sessions, with the audit row when there were any. */
export function signOutWrites(deps: AccessDeps, { state, editor, target }: Patching): Write[] {
  const ended = state.sessions[target.actor] ?? 0;
  const writes: Write[] = [{ endSessions: [target.actor] }];
  if (ended === 0) return writes;
  const label = labelOf(target);
  const detail = `${label}: ${browsers(ended)} signed out`;
  return [...writes, { audit: auditOf(deps, editor, { action: 'session_ended', target: label, detail }) }];
}

/** The Owner alone makes and unmakes Admins. Either way the person's other roles go: an Admin holds
    everything, and one no longer Admin is given access again. */
function adminPlan(deps: AccessDeps, input: Patching, role: 'admin' | null): Change<Outcome<string>> {
  const { state, editor, target } = input;
  if (editor.standing.installation !== 'owner') return refused(ownerOnly());
  if (target.blocked) return refused(noMember());
  if (target.role === role) return done(target.actor);
  const user = { ...target, role };
  const label = labelOf(target);
  const detail = `${label}: ${role ? 'installation Admin' : 'no longer installation Admin, no access'}`;
  const event = auditOf(deps, editor, { action: 'role_changed', target: label, detail });
  return done(target.actor, [
    { putUser: user },
    { dropGrantsOf: target.actor },
    { audit: event },
    ...revocationOfLost(deps, { state, after: withoutGrants(state, user), editor, label }),
  ]);
}

/** Blocking takes every role, signs the person out and revokes their tokens. */
function blockPlan(deps: AccessDeps, input: Patching, blocked: boolean): Change<Outcome<string>> {
  const { state, editor, target } = input;
  if (editor.standing.installation !== 'owner' && holdsAdmin(state, target)) return refused(ownerOnly());
  if (target.blocked === blocked) return done(target.actor);
  const label = labelOf(target);
  const action = blocked ? 'member_blocked' : 'member_allowed';
  const event = auditOf(deps, editor, { action, target: label, detail: label });
  const writes: Write[] = [{ putUser: { ...target, role: null, blocked } }, { audit: event }];
  if (!blocked) return done(target.actor, writes);
  return done(target.actor, [
    ...writes,
    { dropGrantsOf: target.actor },
    ...signOutWrites(deps, input),
    ...revocation(deps, { state, editor, owners: [target.actor], label }),
  ]);
}

export function changeMember(deps: AccessDeps, asked: Editor, id: string, patch: MemberPatch) {
  return deps.access.change<Outcome<string>>(deps.now().toISOString(), (state) => {
    const editor = editorNow(state, asked);
    if (!runsInstallation(editor.standing)) return refused(forbidden());
    const target = state.users.find((user) => user.actor === id);
    if (!target) return refused(noMember());
    if (target.role === 'owner') return refused(ownerFixed());
    const input = { state, editor, target };
    return patch.blocked === undefined
      ? adminPlan(deps, input, patch.installation ?? null)
      : blockPlan(deps, input, patch.blocked);
  });
}

export interface ProjectChange {
  project: string;
  id: string;
  /** Null takes the person's role on this project alone away. */
  role: ProjectRole | null;
}

/** Why this project role cannot be set on this person. */
function projectRefusal(state: AccessState, editor: Editor, target: User, change: ProjectChange) {
  if (target.role === 'owner') return ownerFixed();
  if (target.role === 'admin') return installationAdmin();
  if (editor.standing.installation === 'owner') return undefined;
  const organisation = state.projects.find((p) => p.id === change.project)?.organisation;
  const holds = [
    ...state.grants.filter((g) => g.holder === target.actor && g.project === change.project),
    ...state.organisationGrants.filter((g) => g.holder === target.actor && g.organisation === organisation),
  ];
  return change.role === 'admin' || holds.some((g) => g.role === 'admin') ? ownerOnly() : undefined;
}

/** The project, when the editor still manages it: asked again inside the change. */
function managedProject({ state, editor }: { state: AccessState; editor: Editor }, id: string) {
  const project = state.projects.find((p) => p.id === id);
  if (!project) return noSuchProject();
  return allows(roleOn(editor.standing, id), 'manage') ? { ok: true as const, value: project } : forbidden();
}

function projectPlan(
  deps: AccessDeps,
  input: { state: AccessState; editor: Editor },
  change: ProjectChange,
): Change<Outcome<null>> {
  const { state, editor } = input;
  const managed = managedProject(input, change.project);
  if (!managed.ok) return refused(managed);
  const project = managed.value;
  const target = state.users.find((user) => user.actor === change.id && !user.blocked);
  // Only someone with a role in the project's organisation already: new people are added there.
  if (!target || (target.role === null && !isMember(state, target.actor, project.organisation)))
    return refused(noMember());
  const no = projectRefusal(state, editor, target, change);
  if (no) return refused(no);
  const mine = state.grants.filter((g) => g.holder === target.actor);
  const others = mine.filter((g) => g.project !== change.project);
  if (!change.role && others.length === mine.length)
    return refused(fail(404, 'member_not_found', 'They have no role of their own on this project.'));
  const added = change.role ? [{ holder: target.actor, project: project.id, role: change.role }] : [];
  const grants = [...others, ...added];
  const after = { ...state, grants: [...state.grants.filter((g) => g.holder !== target.actor), ...grants] };
  const label = labelOf(target);
  const words = change.role ? roleWord[change.role] : 'No role of their own';
  const event = auditOf(deps, editor, {
    action: 'role_changed',
    target: label,
    project: project.id,
    detail: `${label}: ${words} on ${project.name}`,
  });
  return done(null, [
    { setGrants: { holder: target.actor, grants: grants.map(({ project: id, role }) => ({ project: id, role })) } },
    { audit: event },
    ...revocationOfLost(deps, { state, after, editor, label }),
  ]);
}

export const changeProjectMember = (deps: AccessDeps, editor: Editor, change: ProjectChange) =>
  deps.access.change(deps.now().toISOString(), (state) =>
    projectPlan(deps, { state, editor: editorNow(state, editor) }, change),
  );
