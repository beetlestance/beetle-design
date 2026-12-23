/* Changing what a person, or an invited email, holds (decision 022, stage 3): their role on every
   project, their roles on chosen ones, removal and allowing again. Only the Owner gives, changes
   or removes the Admin role; an Admin manages Reviewers and Viewers and never the Owner or another
   Admin. Each change and its audit row are planned here and applied in one transaction. */
import {
  everyProject,
  grantedTo,
  holdersOf,
  holdsAdmin,
  rulesFor,
  standingOf,
  type AccessState,
  type Grant,
  type ProjectRole,
  type Rule,
  type RuleRole,
  type User,
} from '../domain/access.js';
import { entryLabel, normaliseEmail, sameEmail } from '../domain/access-entries.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { Change, Write } from '../ports/access.js';
import {
  auditOf,
  browsers,
  describeGrants,
  projectNames,
  type AccessDeps,
  type Editor,
  type Names,
} from './access-deps.js';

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

type Held = Omit<Grant, 'holder'>[];

/** An email rule nobody has signed in with is an invited member. */
export const pendingInvites = (state: AccessState): Rule[] =>
  state.rules.filter((rule) => rule.kind === 'email' && !state.users.some((user) => sameEmail(user.email, rule.value)));

export function targetOf(state: AccessState, id: string): Target | undefined {
  const user = state.users.find((found) => found.actor === id);
  if (user) return { user };
  const rule = pendingInvites(state).find((found) => found.id === id);
  return rule && { rule };
}

export const labelOf = (target: Target): string =>
  'user' in target ? (target.user.name ?? target.user.email ?? 'Member') : entryLabel(target.rule);

/** The grants that count for the target now, as a list. */
export function heldBy(state: AccessState, target: Target): Held {
  const holders = 'user' in target ? holdersOf(state.rules, target.user) : [target.rule.id];
  const { every, projects } = grantedTo(state.grants, holders);
  return [
    ...(every ? [{ project: everyProject, role: every }] : []),
    ...[...projects].map(([project, role]) => ({ project, role })),
  ];
}

const noMember = () => fail(404, 'member_not_found', 'No such member; they may be removed already.');
const ownerFixed = () => fail(403, 'owner_only', 'The Owner’s role cannot be changed.');
const ownerOnly = () => fail(403, 'owner_only', 'Only the Owner gives, changes or removes the Admin role.');
const notSignedIn = () => fail(409, 'not_signed_in', 'Admin can only be given to a person who has signed in.');

/** Why the editor may not touch this target; `project` narrows the question to one project. */
function refusal(state: AccessState, editor: Editor, target: Target, project?: string) {
  if (!('user' in target)) return undefined;
  if (target.user.role === 'owner') return ownerFixed();
  if (editor.standing.installation === 'owner') return undefined;
  const admin =
    project === undefined
      ? holdsAdmin(state, target.user)
      : target.user.role === 'admin' || heldBy(state, target).some((g) => g.project === project && g.role === 'admin');
  return admin ? ownerOnly() : undefined;
}

const done = <T>(value: T, writes: Write[] = []): Change<Outcome<T>> => ({ writes, result: { ok: true, value } });
const refused = <T>(result: Outcome<T>): Change<Outcome<T>> => ({ writes: [], result });

/** A person's grants become their own; the exact-email rule that invited them goes. */
function ownWrites(state: AccessState, user: User, role: User['role'], grants: Held): Write[] {
  const invites = state.rules.filter((rule) => rule.kind === 'email' && sameEmail(user.email, rule.value));
  return [
    { putUser: { ...user, role, own: true } },
    { setGrants: { holder: user.actor, grants } },
    ...invites.map((rule): Write => ({ dropRule: rule.id })),
  ];
}

function ruleWrites(rule: Rule, grants: Held): Write[] {
  // The rule keeps the higher of its roles; rules never hold Admin.
  const role: RuleRole = grants.some((grant) => grant.role === 'reviewer') ? 'reviewer' : 'viewer';
  return [{ dropRule: rule.id }, { addRule: { ...rule, role } }, { setGrants: { holder: rule.id, grants } }];
}

/** The grants after a patch: the role first, then the chosen projects. */
function patched(current: Held, patch: MemberPatch): Held {
  let grants = current;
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
  editor: Editor;
  target: Target;
  patch: MemberPatch;
  names: Names;
}

function allowAgain(deps: AccessDeps, input: PatchInput): Change<Outcome<null>> {
  const { editor, target } = input;
  if (!('user' in target) || !target.user.blocked) return done(null);
  const label = labelOf(target);
  const event = auditOf(deps, editor, { action: 'member_allowed', target: label, detail: label });
  return done(null, [{ putUser: { ...target.user, blocked: false } }, { audit: event }]);
}

function rolePlan(deps: AccessDeps, input: PatchInput): Change<Outcome<null>> {
  const { state, target, patch, names, editor } = input;
  const grants = patched(heldBy(state, target), patch);
  const role = patch.role === 'admin' ? 'admin' : null;
  const summary = role ? 'Admin' : describeGrants(grants, names);
  const event = auditOf(deps, editor, {
    action: 'role_changed',
    target: labelOf(target),
    project: patch.projects?.length === 1 ? patch.projects[0]?.id : null,
    detail: `${labelOf(target)}: ${summary}`,
  });
  if ('rule' in target) return done(null, [...ruleWrites(target.rule, grants), { audit: event }]);
  // An Admin of the installation stays one unless the patch names another role.
  const kept = patch.role === undefined && target.user.role === 'admin';
  if (kept) return done(null);
  return done(null, [...ownWrites(state, target.user, role, grants), { audit: event }]);
}

function patchPlan(deps: AccessDeps, input: Omit<PatchInput, 'target'>, id: string): Change<Outcome<null>> {
  const { state, editor, patch, names } = input;
  const target = targetOf(state, id);
  if (!target) return refused(noMember());
  const no = refusal(state, editor, target);
  if (no) return refused(no);
  if (givesAdmin(patch) && editor.standing.installation !== 'owner') return refused(ownerOnly());
  if (givesAdmin(patch) && 'rule' in target) return refused(notSignedIn());
  if (patch.projects?.some((project) => !names.has(project.id)))
    return refused(fail(404, 'project_not_found', 'No such project.'));
  const full = { ...input, target };
  if (patch.blocked === false) return allowAgain(deps, full);
  return rolePlan(deps, full);
}

export async function changeMember(deps: AccessDeps, editor: Editor, id: string, patch: MemberPatch) {
  const names = await projectNames(deps);
  return deps.access.change(deps.now().toISOString(), (state) => patchPlan(deps, { state, editor, patch, names }, id));
}

export interface Removed {
  sessionsEnded: number;
  /** A domain rule still admits them: refused until allowed again. */
  blocked: boolean;
}

function removeUser(deps: AccessDeps, state: AccessState, editor: Editor, user: User): Change<Outcome<Removed>> {
  const invites = state.rules.filter((rule) => rule.kind === 'email' && sameEmail(user.email, rule.value));
  const email = user.email ? normaliseEmail(user.email) : undefined;
  const blocked =
    rulesFor(
      state.rules.filter((rule) => rule.kind === 'domain'),
      email ?? null,
    ).length > 0;
  const ended = state.sessions[user.actor] ?? 0;
  const target = labelOf({ user });
  const writes: Write[] = [
    { putUser: { ...user, role: null, own: false, blocked } },
    { setGrants: { holder: user.actor, grants: [] } },
    ...invites.map((rule): Write => ({ dropRule: rule.id })),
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
        kind: 'sign-in',
        action: 'session_ended',
        target,
        detail: `${target}: ${browsers(ended)} signed out`,
      }),
    });
  return done({ sessionsEnded: ended, blocked }, writes);
}

export function removeMember(deps: AccessDeps, editor: Editor, id: string) {
  return deps.access.change<Outcome<Removed>>(deps.now().toISOString(), (state) => {
    const target = targetOf(state, id);
    if (!target) return refused(noMember());
    const no = refusal(state, editor, target);
    if (no) return refused(no);
    if ('user' in target) return removeUser(deps, state, editor, target.user);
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

/** Why this project role cannot be set on this target. */
function projectRefusal(state: AccessState, editor: Editor, target: Target, change: ProjectChange) {
  const no = refusal(state, editor, target, change.project);
  if (no) return no;
  if (change.role === 'admin' && editor.standing.installation !== 'owner') return ownerOnly();
  if ('rule' in target) return change.role === 'admin' ? notSignedIn() : undefined;
  if (target.user.role === 'admin')
    return fail(409, 'installation_admin', 'An installation Admin holds every project.');
  // Only someone with access now: a project role never brings a removed person back.
  return target.user.blocked || !standingOf(state, target.user) ? noMember() : undefined;
}

function projectPlan(
  deps: AccessDeps,
  input: { state: AccessState; editor: Editor; names: Names },
  change: ProjectChange,
): Change<Outcome<null>> {
  const { state, editor, names } = input;
  const target = targetOf(state, change.id);
  if (!target) return refused(noMember());
  const no = projectRefusal(state, editor, target, change);
  if (no) return refused(no);
  const held = heldBy(state, target);
  if (change.role === null && !held.some((grant) => grant.project === change.project))
    return refused(fail(404, 'member_not_found', 'They have no role of their own on this project.'));
  const grants = held.filter((grant) => grant.project !== change.project);
  if (change.role) grants.push({ project: change.project, role: change.role });
  const name = names.get(change.project) ?? change.project;
  const role = change.role ? describeGrants([{ project: change.project, role: change.role }], names) : null;
  const event = auditOf(deps, editor, {
    action: 'role_changed',
    target: labelOf(target),
    project: change.project,
    detail: `${labelOf(target)}: ${role ?? `no role of their own on ${name}`}`,
  });
  const writes = 'rule' in target ? ruleWrites(target.rule, grants) : ownWrites(state, target.user, null, grants);
  return done(null, [...writes, { audit: event }]);
}

export async function changeProjectMember(deps: AccessDeps, editor: Editor, change: ProjectChange) {
  const names = await projectNames(deps);
  if (!names.has(change.project)) return fail(404, 'project_not_found', 'No such project.');
  return deps.access.change(deps.now().toISOString(), (state) => projectPlan(deps, { state, editor, names }, change));
}
