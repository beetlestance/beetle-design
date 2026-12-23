/* What the Members screens read: people and invited emails, the access rules, and the people with
   a role on one project. Emails are for these screens only. */
import {
  accessIndex,
  grantedTo,
  realGrants,
  roleOn,
  rowsUnder,
  standingOf,
  type AccessIndex,
  type AccessState,
  type ProjectRole,
  type Role,
  type Rule,
  type Standing,
  type User,
} from '../domain/access.js';
import { labelOf, pendingInvites, targetHolds, type Target } from './member-changes.js';
import { reachOfRules, type RuleReach } from './rule-changes.js';

export interface Member {
  id: string;
  status: 'active' | 'invited' | 'blocked';
  name: string | null;
  email: string | null;
  /** Null: no role on every project, only on chosen ones. */
  role: Role | null;
  /** `none`: the role on that project was taken away, and nothing else gives one. */
  projects: { id: string; role: ProjectRole | 'none' }[];
  you: boolean;
  lastSeenAt: string | null;
  invitedAt: string | null;
  sessions: number;
}

/** The projects the target's rows say `none` for. */
function takenFrom(index: AccessIndex, target: Target): string[] {
  const rows =
    'user' in target ? rowsUnder(index, target.user, index.ruleFor(target.user.email)) : index.grantsOf(target.rule.id);
  return rows.filter((grant) => grant.role === 'none').map((grant) => grant.project);
}

function rolesOf(index: AccessIndex, target: Target): Pick<Member, 'role' | 'projects'> {
  if ('user' in target && target.user.role) return { role: target.user.role, projects: [] };
  const { every, projects } = grantedTo(targetHolds(index, target));
  const held = [...projects].map(([id, role]) => ({ id, role }));
  // With a role on every project, taking one project's away changes nothing to show.
  const taken = every ? [] : takenFrom(index, target).map((id) => ({ id, role: 'none' as const }));
  return { role: every, projects: [...held, ...taken] };
}

const person = (state: AccessState, index: AccessIndex, user: User, you: string): Member => ({
  id: user.actor,
  status: user.blocked ? 'blocked' : 'active',
  name: user.name,
  email: user.email,
  ...rolesOf(index, { user }),
  you: user.actor === you,
  lastSeenAt: user.signedInAt,
  invitedAt: null,
  sessions: state.sessions[user.actor] ?? 0,
});

const invited = (index: AccessIndex, rule: Rule): Member => ({
  id: rule.id,
  status: 'invited',
  name: null,
  email: labelOf({ rule }),
  ...rolesOf(index, { rule }),
  you: false,
  lastSeenAt: null,
  invitedAt: rule.createdAt,
  sessions: 0,
});

const order = (member: Member) => (member.role === 'owner' ? 0 : member.status === 'invited' ? 2 : 1);

/** People with access now or blocked, the Owner first, then invited emails. */
export function members(state: AccessState, you: string, index = accessIndex(state)): Member[] {
  const people = state.users.filter((user) => user.blocked || standingOf(index, user));
  return [
    ...people.map((user) => person(state, index, user, you)),
    ...pendingInvites(state, index).map((rule) => invited(index, rule)),
  ].sort((a, b) => order(a) - order(b));
}

function ruleView(index: AccessIndex, sessions: AccessState['sessions'], rule: Rule, reach: RuleReach) {
  const { every, projects } = grantedTo(realGrants(index.grantsOf(rule.id)));
  return {
    id: rule.id,
    kind: rule.kind,
    value: rule.value,
    role: every ?? rule.role,
    projects: every ? null : [...projects].map(([id, role]) => ({ id, role })),
    createdAt: rule.createdAt,
    people: reach.admitted,
    sessionsEnding: reach.losing.reduce((sum, user) => sum + (sessions[user.actor] ?? 0), 0),
  };
}

/** Every rule as the Members screen shows it, or those asked for. */
export function ruleViews(state: AccessState, rules: readonly Rule[] = state.rules) {
  const index = accessIndex(state);
  const reach = reachOfRules(state, index);
  return rules.map((rule) => ruleView(index, state.sessions, rule, reach(rule)));
}

const standingOfInvite = (index: AccessIndex, rule: Rule): Standing => ({
  installation: null,
  ...grantedTo(realGrants(index.grantsOf(rule.id))),
});

export interface ProjectMember {
  id: string;
  status: Member['status'];
  name: string | null;
  email: string | null;
  role: Role | 'none';
}

/** Everyone with a role on the project, and the role that applies. */
export function projectMembers(state: AccessState, project: string, you: string): ProjectMember[] {
  const index = accessIndex(state);
  const users = new Map(state.users.map((user) => [user.actor, user]));
  const rules = new Map(state.rules.map((rule) => [rule.id, rule]));
  const found: ProjectMember[] = [];
  for (const member of members(state, you, index)) {
    const user = users.get(member.id);
    const rule = rules.get(member.id);
    const standing = user ? standingOf(index, user) : rule && standingOfInvite(index, rule);
    const taken = member.projects.some((held) => held.id === project && held.role === 'none');
    const role = (standing && roleOn(standing, project)) ?? (taken ? 'none' : null);
    const { id, status, name, email } = member;
    if (role) found.push({ id, status, name, email, role });
  }
  return found;
}
