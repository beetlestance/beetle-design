/* Changing what a person, or an invited email, holds (decision 022, stage 3): their role on every
   project, their roles on chosen ones, removal and allowing again. Only the Owner gives, changes
   or removes the Admin role; an Admin manages Reviewers and Viewers and never the Owner or another
   Admin. Each change and its audit row are planned here and applied in one transaction. */
import {
  accessIndex,
  everyProject,
  heldBy,
  heldUnder,
  holdsAdmin,
  realGrants,
  standingOf,
  type AccessIndex,
  type AccessState,
  type Grant,
  type Held,
  type ProjectRole,
  type Rule,
  type RuleRole,
  type User,
} from '../domain/access.js';
import { entryLabel } from '../domain/access-entries.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { Change, Write } from '../ports/access.js';
import { auditOf, browsers, describeGrants, namesOf, type AccessDeps, type Editor, type Names } from './access-deps.js';

export interface MemberPatch {
  /** The every-project or installation role; `chosen` leaves only the chosen projects. */
  role?: ProjectRole | 'chosen';
  /** Replaces the roles on chosen projects. */
  projects?: { id: string; role: ProjectRole }[];
  /** `false` allows a blocked person again. */
  blocked?: false;
}

/** A member as named by the API: a person, or an email invited and not yet signed in. */
export type Target = { user: User } | { rule: Rule };

type Grants = Omit<Grant, 'holder'>[];

/** An email rule nobody has signed in with is an invited member. */
export function pendingInvites(state: AccessState, index: AccessIndex): Rule[] {
  const taken = new Set(state.users.map((user) => index.emailOf(user.email)));
  return state.rules.filter((rule) => rule.kind === 'email' && !taken.has(rule.value));
}

export function targetOf(state: AccessState, index: AccessIndex, id: string): Target | undefined {
  const user = state.users.find((found) => found.actor === id);
  if (user) return { user };
  const rule = pendingInvites(state, index).find((found) => found.id === id);
  return rule && { rule };
}

export const labelOf = (target: Target): string =>
  'user' in target ? (target.user.name ?? target.user.email ?? 'Member') : entryLabel(target.rule);

/** The grants that count for the target now. */
export const targetHolds = (index: AccessIndex, target: Target): Held[] =>
  'user' in target ? heldBy(index, target.user) : realGrants(index.grantsOf(target.rule.id));

const noMember = () => fail(404, 'member_not_found', 'No such member; they may be removed already.');
const ownerFixed = () => fail(403, 'owner_only', 'The Owner’s role cannot be changed.');
const ownerOnly = () => fail(403, 'owner_only', 'Only the Owner gives, changes or removes the Admin role.');
const notSignedIn = () => fail(409, 'not_signed_in', 'Admin can only be given to a person who has signed in.');

/** Why the editor may not touch this target; `project` narrows the question to one project. */
function refusal(index: AccessIndex, editor: Editor, target: Target, project?: string) {
  if (!('user' in target)) return undefined;
  if (target.user.role === 'owner') return ownerFixed();
  if (editor.standing.installation === 'owner') return undefined;
  const admin =
    project === undefined
      ? holdsAdmin(index, target.user)
      : target.user.role === 'admin' ||
        heldBy(index, target.user).some((grant) => grant.project === project && grant.role === 'admin');
  return admin ? ownerOnly() : undefined;
}

const done = <T>(value: T, writes: Write[] = []): Change<Outcome<T>> => ({ writes, result: { ok: true, value } });
const refused = <T>(result: Outcome<T>): Change<Outcome<T>> => ({ writes: [], result });

/** The exact-email rule for the person, which only they are admitted by. */
const inviteOf = (index: AccessIndex, user: User): Write[] => {
  const invite = index.exactRule(user.email);
  return invite ? [{ dropRule: invite.id }] : [];
};

/** A person's grants become their own; the exact-email rule that invited them goes. */
const ownWrites = (index: AccessIndex, user: User, role: User['role'], grants: Grants): Write[] => [
  { putUser: { ...user, role, own: true } },
  { setGrants: { holder: user.actor, grants } },
  ...inviteOf(index, user),
];

function ruleWrites(rule: Rule, grants: Grants): Write[] {
  // The rule keeps the higher of its roles; rules never hold Admin.
  const role: RuleRole = grants.some((grant) => grant.role === 'reviewer') ? 'reviewer' : 'viewer';
  return [{ dropRule: rule.id }, { addRule: { ...rule, role } }, { setGrants: { holder: rule.id, grants } }];
}

/** The grants after a patch: the role first, then the chosen projects. */
function patched(current: Held[], patch: MemberPatch): Grants {
  let grants: Grants = current;
  if (patch.role !== undefined) {
    const chosen = grants.filter((grant) => grant.project !== everyProject);
    if (patch.role === 'admin') return [];
    grants = patch.role === 'chosen' ? chosen : [{ project: everyProject, role: patch.role }, ...chosen];
  }
  if (patch.projects === undefined) return grants;
  const every = grants.filter((grant) => grant.project === everyProject);
  return [...every, ...patch.projects.map((p) => ({ project: p.id, role: p.role }))];
}

const givesAdmin = (patch: MemberPatch) => patch.role === 'admin' || patch.projects?.some((p) => p.role === 'admin');

interface PatchInput {
  state: AccessState;
  index: AccessIndex;
  editor: Editor;
  target: Target;
  patch: MemberPatch;
  names: Names;
}

const invalid = (message: string) => fail(400, 'invalid_request', message);
const noSuchProject = () => fail(404, 'project_not_found', 'No such project.');
const installationAdmin = () => fail(409, 'installation_admin', 'An installation Admin holds every project.');
const noAccessLeft = () => fail(409, 'no_access_left', 'That leaves no access. Remove the member instead.');

/** Why the patch contradicts itself. */
function malformed(patch: MemberPatch) {
  if (patch.blocked === false && (patch.role !== undefined || patch.projects !== undefined))
    return invalid('Send blocked on its own.');
  const ids = patch.projects?.map((project) => project.id) ?? [];
  return new Set(ids).size === ids.length ? undefined : invalid('Name each project once.');
}

/** Projects named for a person who is, or is made, an installation Admin would change nothing. */
const namesAdminProjects = ({ patch, target }: PatchInput) =>
  patch.projects !== undefined &&
  (patch.role === 'admin' || (patch.role === undefined && 'user' in target && target.user.role === 'admin'));

function allowAgain(deps: AccessDeps, input: PatchInput): Change<Outcome<null>> {
  const { editor, target } = input;
  if (!('user' in target) || !target.user.blocked) return done(null);
  const label = labelOf(target);
  const event = auditOf(deps, editor, { action: 'member_allowed', target: label, detail: label });
  return done(null, [{ putUser: { ...target.user, blocked: false } }, { audit: event }]);
}

function rolePlan(deps: AccessDeps, input: PatchInput): Change<Outcome<null>> {
  const { index, target, patch, names, editor } = input;
  if (namesAdminProjects(input)) return refused(installationAdmin());
  const grants = patched(targetHolds(index, target), patch);
  const role = patch.role === 'admin' ? 'admin' : null;
  if (!role && grants.length === 0) return refused(noAccessLeft());
  const summary = role ? 'Admin' : describeGrants(grants, names);
  const event = auditOf(deps, editor, {
    action: 'role_changed',
    target: labelOf(target),
    project: patch.projects?.length === 1 ? patch.projects[0]?.id : null,
    detail: `${labelOf(target)}: ${summary}`,
  });
  if ('rule' in target) return done(null, [...ruleWrites(target.rule, grants), { audit: event }]);
  return done(null, [...ownWrites(index, target.user, role, grants), { audit: event }]);
}

type Planning = Omit<PatchInput, 'target' | 'index' | 'names'>;

/** Why this editor may not make this change to this member. */
function patchRefusal({ index, editor, patch, names, target }: PatchInput) {
  const no = refusal(index, editor, target);
  if (no) return no;
  if (givesAdmin(patch) && editor.standing.installation !== 'owner') return ownerOnly();
  if (givesAdmin(patch) && 'rule' in target) return notSignedIn();
  return patch.projects?.some((project) => !names.has(project.id)) ? noSuchProject() : undefined;
}

function patchPlan(deps: AccessDeps, input: Planning, id: string): Change<Outcome<null>> {
  const { state, patch } = input;
  const index = accessIndex(state);
  const target = targetOf(state, index, id);
  if (!target) return refused(noMember());
  const full = { ...input, index, names: namesOf(state.projects), target };
  const no = patchRefusal(full) ?? malformed(patch);
  if (no) return refused(no);
  return patch.blocked === false ? allowAgain(deps, full) : rolePlan(deps, full);
}

export const changeMember = (deps: AccessDeps, editor: Editor, id: string, patch: MemberPatch) =>
  deps.access.change(deps.now().toISOString(), (state) => patchPlan(deps, { state, editor, patch }, id));

export interface Removed {
  sessionsEnded: number;
  /** A domain rule still admits them: refused until allowed again. */
  blocked: boolean;
}

interface Removal {
  state: AccessState;
  index: AccessIndex;
  editor: Editor;
  user: User;
}

/** Takes everything a person holds and ends their sessions. While a domain rule matches their
    email they are blocked, so that the rule does not let them back. */
function removeUser(deps: AccessDeps, { state, index, editor, user }: Removal): Change<Outcome<Removed>> {
  const blocked = index.domainRule(user.email) !== undefined;
  const ended = state.sessions[user.actor] ?? 0;
  const target = labelOf({ user });
  const writes: Write[] = [
    { putUser: { ...user, role: null, own: false, blocked } },
    { setGrants: { holder: user.actor, grants: [] } },
    ...inviteOf(index, user),
    { endSessions: [user.actor] },
    {
      audit: auditOf(deps, editor, {
        action: blocked ? 'member_blocked' : 'member_removed',
        target,
        detail: blocked ? `${target}: a domain still admits them, so they are blocked` : target,
      }),
    },
  ];
  if (ended > 0)
    writes.push({
      audit: auditOf(deps, editor, {
        action: 'session_ended',
        target,
        detail: `${target}: ${browsers(ended)} signed out`,
      }),
    });
  return done({ sessionsEnded: ended, blocked }, writes);
}

export function removeMember(deps: AccessDeps, editor: Editor, id: string) {
  return deps.access.change<Outcome<Removed>>(deps.now().toISOString(), (state) => {
    const index = accessIndex(state);
    const target = targetOf(state, index, id);
    if (!target) return refused(noMember());
    const no = refusal(index, editor, target);
    if (no) return refused(no);
    if ('user' in target) return removeUser(deps, { state, index, editor, user: target.user });
    const label = labelOf(target);
    const event = auditOf(deps, editor, { action: 'member_removed', target: label, detail: label });
    return done({ sessionsEnded: 0, blocked: false }, [{ dropRule: target.rule.id }, { audit: event }]);
  });
}

interface ProjectChange {
  project: string;
  id: string;
  /** Null takes the person's role on this project away. */
  role: ProjectRole | null;
}

interface ProjectInput {
  state: AccessState;
  index: AccessIndex;
  editor: Editor;
  target: Target;
  change: ProjectChange;
}

/** Why this project role cannot be set on this target. */
function projectRefusal({ index, editor, target, change }: ProjectInput) {
  const no = refusal(index, editor, target, change.project);
  if (no) return no;
  if (change.role === 'admin' && editor.standing.installation !== 'owner') return ownerOnly();
  if ('rule' in target) {
    if (change.role === 'admin') return notSignedIn();
  } else {
    if (target.user.role === 'admin') return installationAdmin();
    // Only someone with access now: a project role never brings a removed person back.
    if (!standingOf(index, target.user)) return noMember();
  }
  if (change.role || targetHolds(index, target).some((grant) => grant.project === change.project)) return undefined;
  return fail(404, 'member_not_found', 'They have no role of their own on this project.');
}

/** The person's own rows with this project's replaced, or with none left for it. */
function projectRows({ index, target, change }: ProjectInput & { target: { user: User } }): Grants {
  const { user } = target;
  const others = index.grantsOf(user.actor).filter((grant) => grant.project !== change.project);
  if (change.role) return [...others, { project: change.project, role: change.role }];
  const rule = user.own ? undefined : index.ruleFor(user.email);
  const ruled = rule && index.grantsOf(rule.id).some((grant) => grant.project === change.project);
  // A role the rule gives on this project is taken away from this person alone.
  return ruled ? [...others, { project: change.project, role: 'none' }] : others;
}

/** Writes this project's role alone: the person's other roles, and the rules, stay as they are.
    A person left with nothing is removed, so nobody signs in to no access. */
function userProjectWrites(deps: AccessDeps, input: ProjectInput & { target: { user: User } }): Write[] {
  const { index, target } = input;
  const { user } = target;
  const grants = projectRows(input);
  const after = accessIndex({
    rules: input.state.rules,
    grants: [
      ...input.state.grants.filter((grant) => grant.holder !== user.actor),
      ...grants.map((grant) => ({ holder: user.actor, ...grant })),
    ],
  });
  if (heldUnder(after, user, index.ruleFor(user.email)).length > 0)
    return [{ setGrants: { holder: user.actor, grants } }];
  return removeUser(deps, { ...input, user }).writes;
}

/** An invite's role on this project; an invite left with no role is withdrawn. */
function inviteProjectWrites({ index, change }: ProjectInput, rule: Rule): Write[] {
  const others = index.grantsOf(rule.id).filter((grant) => grant.project !== change.project);
  const grants = change.role ? [...others, { project: change.project, role: change.role }] : others;
  return grants.length > 0 ? [{ setGrants: { holder: rule.id, grants } }] : [{ dropRule: rule.id }];
}

function projectPlan(
  deps: AccessDeps,
  input: { state: AccessState; editor: Editor },
  change: ProjectChange,
): Change<Outcome<null>> {
  const { state, editor } = input;
  const names = namesOf(state.projects);
  if (!names.has(change.project)) return refused(noSuchProject());
  const index = accessIndex(state);
  const target = targetOf(state, index, change.id);
  if (!target) return refused(noMember());
  const full = { state, index, editor, target, change };
  const no = projectRefusal(full);
  if (no) return refused(no);
  const name = names.get(change.project) ?? change.project;
  const role = change.role ? describeGrants([{ project: change.project, role: change.role }], names) : null;
  const event = auditOf(deps, editor, {
    action: 'role_changed',
    target: labelOf(target),
    project: change.project,
    detail: `${labelOf(target)}: ${role ?? `no role of their own on ${name}`}`,
  });
  const writes =
    'rule' in target ? inviteProjectWrites(full, target.rule) : userProjectWrites(deps, { ...full, target });
  return done(null, [...writes, { audit: event }]);
}

export const changeProjectMember = (deps: AccessDeps, editor: Editor, change: ProjectChange) =>
  deps.access.change(deps.now().toISOString(), (state) => projectPlan(deps, { state, editor }, change));
