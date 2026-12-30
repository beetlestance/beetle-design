/* Who may do what (decision 022, stage 3, and organisations). The installation has one Owner and
   any number of Admins. Every project is in one organisation. A person holds a role on a whole
   organisation, which covers its projects, later ones too, or on single projects in it; on a
   project the highest of those that apply counts. Someone with no role signs in and sees
   nothing. */
import type { LargestText } from './project.js';

export type ProjectRole = 'admin' | 'reviewer' | 'viewer';
export type Role = 'owner' | ProjectRole;
/** What a route needs on its project, organisation or the installation (route-access.ts). */
export type Need = 'read' | 'judge' | 'write' | 'manage';

export interface User {
  /** The actor this account writes as: `user:<id>`. */
  actor: string;
  issuer: string;
  subject: string;
  name: string | null;
  email: string | null;
  /** The sign-in provider vouched for the email; only such an email is ever matched. */
  verified: boolean;
  /** The installation role; every other role is a grant. */
  role: 'owner' | 'admin' | null;
  /** Refused at sign-in until allowed again. */
  blocked: boolean;
  createdAt: string;
  signedInAt: string | null;
}

export interface Organisation {
  id: string;
  name: string;
  createdAt: string;
}

/** A project and the organisation it is in. */
export interface ProjectRef {
  /** Read with the access state, where a setting's change is planned. */
  largestText?: LargestText;
  id: string;
  name: string;
  organisation: string;
}

/** A role on one project. */
export interface Grant {
  holder: string;
  project: string;
  role: ProjectRole;
}

/** A role on a whole organisation. */
export interface OrganisationGrant {
  holder: string;
  organisation: string;
  role: ProjectRole;
}

export interface AccessState {
  users: User[];
  grants: Grant[];
  organisationGrants: OrganisationGrant[];
  /** Oldest first: the first is where a project goes when nothing says otherwise. */
  organisations: Organisation[];
  /** Live browser sessions by account. */
  sessions: Record<string, number>;
  /** The projects that exist, read with the rest so a change checks them in its transaction. */
  projects: ProjectRef[];
  /** Every live token (not revoked or expired); `owner` null is the Owner's. */
  tokens: { id: string; owner: string | null; name: string }[];
}

/** What a signed-in person holds now. */
export interface Standing {
  installation: 'owner' | 'admin' | null;
  /** Roles on whole organisations. */
  organisations: ReadonlyMap<string, ProjectRole>;
  /** The role that applies on each project there is one on. */
  projects: ReadonlyMap<string, ProjectRole>;
  /** The organisations seen: a role on them or on a project in them. */
  seen: ReadonlySet<string>;
}

const nothing = { organisations: new Map(), projects: new Map(), seen: new Set<string>() } as const;

export const ownerStanding: Standing = { installation: 'owner', ...nothing };
/** Holds nothing: blocked, unknown or with no role. */
export const noStanding: Standing = { installation: null, ...nothing };

const rank: Record<Role, number> = { viewer: 1, reviewer: 2, admin: 3, owner: 4 };
const needed: Record<Need, number> = { read: 1, judge: 2, write: 3, manage: 3 };

export function highest<R extends Role>(roles: readonly (R | null | undefined)[]): R | null {
  let best: R | null = null;
  for (const role of roles) if (role && (!best || rank[role] > rank[best])) best = role;
  return best;
}

export const allows = (role: Role | null, need: Need): boolean => role !== null && rank[role] >= needed[need];

export const roleOn = (standing: Standing, project: string): Role | null =>
  highest<Role>([standing.installation, standing.projects.get(project)]);

export const runsInstallation = (standing: Standing): boolean => standing.installation !== null;

/** Admin of the organisation; the installation's Owner and Admins are of every one. */
export const administers = (standing: Standing, organisation: string): boolean =>
  runsInstallation(standing) || standing.organisations.get(organisation) === 'admin';

export const sees = (standing: Standing, organisation: string): boolean =>
  runsInstallation(standing) || standing.seen.has(organisation);

/** Whether the person holds anything at all. */
export const hasAccess = (standing: Standing): boolean => runsInstallation(standing) || standing.seen.size > 0;

type Held = Pick<AccessState, 'grants' | 'organisationGrants' | 'projects'>;

/** The standing the person's grants give; undefined when blocked. Someone with no role has an
    empty standing: they may sign in, and see nothing. */
export function standingOf(state: Held, user: User): Standing | undefined {
  if (user.role === 'owner') return ownerStanding;
  if (user.blocked) return undefined;
  if (user.role === 'admin') return { installation: 'admin', ...nothing };
  const organisations = new Map(
    state.organisationGrants.filter((g) => g.holder === user.actor).map((g) => [g.organisation, g.role]),
  );
  const own = new Map(state.grants.filter((g) => g.holder === user.actor).map((g) => [g.project, g.role]));
  const projects = new Map<string, ProjectRole>();
  const seen = new Set(organisations.keys());
  for (const { id, organisation } of state.projects) {
    const role = highest([organisations.get(organisation), own.get(id)]);
    if (!role) continue;
    projects.set(id, role);
    seen.add(organisation);
  }
  return { installation: null, organisations, projects, seen };
}

/** A person's roles inside one organisation: on the whole of it, and on single projects of it. */
export function rolesIn(state: Held, holder: string, organisation: string) {
  const inside = new Set(state.projects.filter((p) => p.organisation === organisation).map((p) => p.id));
  const role = state.organisationGrants.find((g) => g.holder === holder && g.organisation === organisation)?.role;
  const projects = state.grants
    .filter((g) => g.holder === holder && inside.has(g.project))
    .map(({ project, role }) => ({ id: project, role }));
  return { role: role ?? null, projects };
}

/** Whether the person has a role in the organisation or on a project of it. */
export function isMember(state: Held, holder: string, organisation: string): boolean {
  const { role, projects } = rolesIn(state, holder, organisation);
  return role !== null || projects.length > 0;
}

/** Whether the person is an Admin anywhere; only the Owner blocks such a person. */
export const holdsAdmin = (state: Held, user: User): boolean =>
  user.role !== null ||
  [...state.grants, ...state.organisationGrants].some((g) => g.holder === user.actor && g.role === 'admin');
