/* What the Members screens read: people and invited emails, the access rules, and the people with
   a role on one project. Emails are for these screens only. */
import {
  everyProject,
  roleOn,
  rulesFor,
  standingOf,
  grantedTo,
  type AccessState,
  type ProjectRole,
  type Role,
  type Rule,
  type Standing,
  type User,
} from '../domain/access.js';
import { heldBy, labelOf, pendingInvites, type Target } from './member-changes.js';
import { losing } from './rule-changes.js';

export interface Member {
  id: string;
  status: 'active' | 'invited' | 'blocked';
  name: string | null;
  email: string | null;
  /** Null: no role on every project, only on chosen ones. */
  role: Role | null;
  projects: { id: string; role: ProjectRole }[];
  you: boolean;
  lastSeenAt: string | null;
  invitedAt: string | null;
  sessions: number;
}

function rolesOf(state: AccessState, target: Target): Pick<Member, 'role' | 'projects'> {
  if ('user' in target && target.user.role) return { role: target.user.role, projects: [] };
  const held = heldBy(state, target);
  return {
    role: held.find((grant) => grant.project === everyProject)?.role ?? null,
    projects: held
      .filter((grant) => grant.project !== everyProject)
      .map((grant) => ({ id: grant.project, role: grant.role })),
  };
}

const person = (state: AccessState, user: User, you: string): Member => ({
  id: user.actor,
  status: user.blocked ? 'blocked' : 'active',
  name: user.name,
  email: user.email,
  ...rolesOf(state, { user }),
  you: user.actor === you,
  lastSeenAt: user.signedInAt,
  invitedAt: null,
  sessions: state.sessions[user.actor] ?? 0,
});

const invited = (state: AccessState, rule: Rule): Member => ({
  id: rule.id,
  status: 'invited',
  name: null,
  email: labelOf({ rule }),
  ...rolesOf(state, { rule }),
  you: false,
  lastSeenAt: null,
  invitedAt: rule.createdAt,
  sessions: 0,
});

const order = (member: Member) => (member.role === 'owner' ? 0 : member.status === 'invited' ? 2 : 1);

/** People with access now or blocked, the Owner first, then invited emails. */
export function members(state: AccessState, you: string): Member[] {
  const people = state.users.filter((user) => user.blocked || standingOf(state, user));
  return [
    ...people.map((user) => person(state, user, you)),
    ...pendingInvites(state).map((rule) => invited(state, rule)),
  ].sort((a, b) => order(a) - order(b));
}

export function ruleView(state: AccessState, rule: Rule) {
  const { every, projects } = grantedTo(state.grants, [rule.id]);
  const admitted = state.users.filter(
    (user) => !user.own && !user.role && !user.blocked && rulesFor(state.rules, user.email).includes(rule),
  );
  return {
    id: rule.id,
    kind: rule.kind,
    value: rule.value,
    role: every ?? rule.role,
    projects: every ? null : [...projects].map(([id, role]) => ({ id, role })),
    createdAt: rule.createdAt,
    people: admitted.length,
    sessionsEnding: losing(state, rule).reduce((sum, user) => sum + (state.sessions[user.actor] ?? 0), 0),
  };
}

const standingOfInvite = (state: AccessState, rule: Rule): Standing => ({
  installation: null,
  ...grantedTo(state.grants, [rule.id]),
});

export interface ProjectMember {
  id: string;
  status: Member['status'];
  name: string | null;
  email: string | null;
  role: Role;
}

/** Everyone with a role on the project, and the role that applies. */
export function projectMembers(state: AccessState, project: string, you: string): ProjectMember[] {
  const found: ProjectMember[] = [];
  for (const member of members(state, you)) {
    const user = state.users.find((candidate) => candidate.actor === member.id);
    const rule = state.rules.find((candidate) => candidate.id === member.id);
    const standing = user ? standingOf(state, user) : rule && standingOfInvite(state, rule);
    const role = standing && roleOn(standing, project);
    const { id, status, name, email } = member;
    if (role) found.push({ id, status, name, email, role });
  }
  return found;
}
