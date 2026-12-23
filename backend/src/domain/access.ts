/* Who may do what (decision 022, stage 3). The installation has one Owner and any number of
   Admins; a person, or an access rule, may also hold a role on every project or on chosen ones.
   A person's role on a project is the highest of those that apply. A person's own role, once set,
   replaces what a rule gives them; until then an exact email rule replaces a domain rule, and a
   role set on one project for them replaces what the rule gives on that project alone. */
import { normaliseEmail, type EntryKind } from './access-entries.js';
import type { ServiceAccount } from './machines.js';

export type ProjectRole = 'admin' | 'reviewer' | 'viewer';
export type Role = 'owner' | ProjectRole;
export type RuleRole = 'reviewer' | 'viewer';
/** What a route needs on its project or the installation (route-access.ts). */
export type Need = 'read' | 'judge' | 'write' | 'manage';

export interface User {
  /** The actor this account writes as: `user:<id>`. */
  actor: string;
  issuer: string;
  subject: string;
  name: string | null;
  email: string | null;
  /** The installation role; Reviewer and Viewer are grants. */
  role: 'owner' | 'admin' | null;
  /** The person's role was set on the person: their grants count, no rule does. */
  own: boolean;
  /** Removed while a domain rule still admits them; refused until allowed again. */
  blocked: boolean;
  createdAt: string;
  signedInAt: string | null;
}

export interface Rule {
  id: string;
  kind: EntryKind;
  value: string;
  role: RuleRole;
  createdAt: string;
  createdBy: string;
}

/** A role held by a person or a rule, on one project or (`project` empty) on every one. A person
    who holds no role of their own (`own`) may still hold one per project, in place of the rule's
    for that project; `none` there takes the rule's role on the project away. */
export interface Grant {
  holder: string;
  project: string;
  role: ProjectRole | 'none';
}

/** A grant that gives a role. */
export interface Held {
  project: string;
  role: ProjectRole;
}

export const everyProject = '';

export interface AccessState {
  users: User[];
  rules: Rule[];
  grants: Grant[];
  /** Live browser sessions by account. */
  sessions: Record<string, number>;
  /** The projects that exist, read with the rest so a change checks them in its transaction. */
  projects: { id: string; name: string }[];
  /** Every live token (not revoked or expired); `owner` null is the Owner's. */
  tokens: { id: string; owner: string | null; name: string }[];
  /** Every live service account. */
  machines: ServiceAccount[];
}

/** What a signed-in person holds now. */
export interface Standing {
  installation: 'owner' | 'admin' | null;
  every: ProjectRole | null;
  projects: ReadonlyMap<string, ProjectRole>;
}

export const ownerStanding: Standing = { installation: 'owner', every: null, projects: new Map() };

const rank: Record<Role, number> = { viewer: 1, reviewer: 2, admin: 3, owner: 4 };
const needed: Record<Need, number> = { read: 1, judge: 2, write: 3, manage: 3 };

export function highest<R extends Role>(roles: readonly (R | null | undefined)[]): R | null {
  let best: R | null = null;
  for (const role of roles) if (role && (!best || rank[role] > rank[best])) best = role;
  return best;
}

export const allows = (role: Role | null, need: Need): boolean => role !== null && rank[role] >= needed[need];

export const roleOn = (standing: Standing, project: string): Role | null =>
  highest<Role>([standing.installation, standing.every, standing.projects.get(project)]);

export const runsInstallation = (standing: Standing): boolean => standing.installation !== null;

/** Grants by holder and rules by what they match, so each email is normalised once. */
export interface AccessIndex {
  grantsOf(holder: string): readonly Grant[];
  /** The email normalised, or undefined when it is none. */
  emailOf(email: string | null): string | undefined;
  exactRule(email: string | null): Rule | undefined;
  domainRule(email: string | null): Rule | undefined;
  /** The rule that speaks for an email: the exact email's when there is one, else the domain's. */
  ruleFor(email: string | null): Rule | undefined;
}

export function accessIndex({ rules, grants }: Pick<AccessState, 'rules' | 'grants'>): AccessIndex {
  const byHolder = new Map<string, Grant[]>();
  for (const grant of grants) {
    const held = byHolder.get(grant.holder);
    if (held) held.push(grant);
    else byHolder.set(grant.holder, [grant]);
  }
  const exact = new Map(rules.filter((rule) => rule.kind === 'email').map((rule) => [rule.value, rule]));
  const domains = new Map(rules.filter((rule) => rule.kind === 'domain').map((rule) => [rule.value, rule]));
  const normal = new Map<string, string | undefined>();
  const emailOf = (email: string | null) => {
    if (!email) return undefined;
    if (!normal.has(email)) normal.set(email, normaliseEmail(email));
    return normal.get(email);
  };
  const exactRule = (email: string | null) => exact.get(emailOf(email) ?? '');
  const domainRule = (email: string | null) => {
    const found = emailOf(email);
    return found === undefined ? undefined : domains.get(found.slice(found.lastIndexOf('@') + 1));
  };
  return {
    grantsOf: (holder) => byHolder.get(holder) ?? [],
    emailOf,
    exactRule,
    domainRule,
    ruleFor: (email) => exactRule(email) ?? domainRule(email),
  };
}

export const realGrants = (grants: readonly Grant[]): Held[] =>
  grants.flatMap(({ project, role }) => (role === 'none' ? [] : [{ project, role }]));

/** The rows that speak for a person under this rule: their own alone when their role is theirs,
    else the rule's with the person's per-project ones in their place. */
export function rowsUnder(index: AccessIndex, user: User, rule: Rule | undefined): readonly Grant[] {
  const mine = index.grantsOf(user.actor);
  if (user.own) return mine;
  const replaced = new Set(mine.map((grant) => grant.project));
  const ruled = rule ? index.grantsOf(rule.id).filter((grant) => !replaced.has(grant.project)) : [];
  return [...ruled, ...mine];
}

export const heldUnder = (index: AccessIndex, user: User, rule: Rule | undefined): Held[] =>
  realGrants(rowsUnder(index, user, rule));

export const heldBy = (index: AccessIndex, user: User): Held[] => heldUnder(index, user, index.ruleFor(user.email));

/** The every-project and per-project roles these grants give. */
export function grantedTo(held: readonly Held[]): Omit<Standing, 'installation'> {
  const projects = new Map<string, ProjectRole>();
  for (const { project, role } of held)
    if (project !== everyProject) projects.set(project, highest([projects.get(project), role]) ?? role);
  const every = highest(held.filter((grant) => grant.project === everyProject).map((grant) => grant.role));
  return { every, projects };
}

/** The standing of one person, or undefined when nothing admits them now: unknown, blocked, or no
    role of their own and no rule for their email. A person whose role is their own stays admitted
    with no project left, and sees nothing. */
export function standingOf(index: AccessIndex, user: User): Standing | undefined {
  const none = { every: null, projects: new Map<string, ProjectRole>() };
  if (user.role === 'owner') return { installation: 'owner', ...none };
  if (user.blocked) return undefined;
  if (user.role === 'admin') return { installation: 'admin', ...none };
  const held = heldBy(index, user);
  if (!user.own && held.length === 0 && !index.ruleFor(user.email)) return undefined;
  return { installation: null, ...grantedTo(held) };
}

/** Whether the person is an Admin anywhere; only the Owner changes such a person. */
export const holdsAdmin = (index: AccessIndex, user: User): boolean =>
  user.role !== null || heldBy(index, user).some((grant) => grant.project !== everyProject && grant.role === 'admin');
