/* Who may do what (decision 022, stage 3). The installation has one Owner and any number of
   Admins; a person, or an access rule, may also hold a role on every project or on chosen ones.
   A person's role on a project is the highest of those that apply. A person's own role, once set,
   replaces what a rule gives them; until then an exact email rule replaces a domain rule. */
import { entryMatches, type EntryKind } from './access-entries.js';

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

/** A role held by a person or a rule, on one project or (`project` empty) on every one. */
export interface Grant {
  holder: string;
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

/** The rules that speak for an email: the exact email's when there is one, else the domains'. */
export function rulesFor(rules: readonly Rule[], email: string | null): Rule[] {
  if (!email) return [];
  const matching = rules.filter((rule) => entryMatches(rule, email));
  const exact = matching.filter((rule) => rule.kind === 'email');
  return exact.length > 0 ? exact : matching;
}

/** Who holds the grants that count for this person: themself, or the rules that admit their email. */
export const holdersOf = (rules: readonly Rule[], user: User): string[] =>
  user.own ? [user.actor] : rulesFor(rules, user.email).map((rule) => rule.id);

/** The every-project and per-project roles these holders give. */
export function grantedTo(grants: readonly Grant[], holders: readonly string[]): Omit<Standing, 'installation'> {
  const held = grants.filter((grant) => holders.includes(grant.holder));
  const projects = new Map<string, ProjectRole>();
  for (const { project, role } of held)
    if (project !== everyProject) projects.set(project, highest([projects.get(project), role]) ?? role);
  const every = highest(held.filter((grant) => grant.project === everyProject).map((grant) => grant.role));
  return { every, projects };
}

/** The standing of one person, or undefined when nothing admits them now: unknown, blocked, or no
    role of their own and no rule for their email. */
export function standingOf(state: Pick<AccessState, 'rules' | 'grants'>, user: User): Standing | undefined {
  const none = { every: null, projects: new Map<string, ProjectRole>() };
  if (user.role === 'owner') return { installation: 'owner', ...none };
  if (user.blocked) return undefined;
  if (user.role === 'admin') return { installation: 'admin', ...none };
  const holders = holdersOf(state.rules, user);
  if (!user.own && holders.length === 0) return undefined;
  return { installation: null, ...grantedTo(state.grants, holders) };
}

/** Whether the person is an Admin anywhere; only the Owner changes such a person. */
export const holdsAdmin = (state: Pick<AccessState, 'rules' | 'grants'>, user: User): boolean =>
  user.role !== null || [...grantedTo(state.grants, holdersOf(state.rules, user)).projects.values()].includes('admin');
