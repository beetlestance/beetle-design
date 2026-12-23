/* Service accounts (decision 022, stage 3): machines whose identity belongs to the sign-in
   provider. No secret is stored. A service account holds no role: its permissions alone grant
   read, upload and design edits on every project that exists, and never a comment or decision. */
import type { ProjectRole, Standing } from './access.js';

export const machinePermissions = ['read', 'upload', 'edit_designs'] as const;
export type MachinePermission = (typeof machinePermissions)[number];

export const machineLimits = {
  /** Live service accounts. */
  accounts: 100,
  /** Deleted ones kept so what they did stays named. */
  deleted: 1000,
  /** Verified, unregistered machines listed, and how long one stays. */
  seen: 100,
  seenDays: 30,
  subject: 255,
  clientId: 200,
} as const;

export interface ServiceAccount {
  id: string;
  /** The configured issuer it was registered under. */
  issuer: string;
  subject: string;
  /** When set, a token's `azp` or `client_id` must equal it. */
  clientId: string | null;
  name: string;
  permissions: MachinePermission[];
  disabled: boolean;
  createdAt: string;
  lastUsedAt: string | null;
  /** A deleted account accepts nothing; it only names what it did. */
  deletedAt: string | null;
}

/** A machine the provider vouched for that no account registers. */
export interface SeenMachine {
  issuer: string;
  subject: string;
  clientId: string | null;
  refused: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

/** The actor a service account writes as. */
export const serviceActor = (id: string): string => `service:${id}`;

/** The service account ids among these actors: the names a directory needs. */
export const serviceIdsIn = (actors: Iterable<string | null>): string[] =>
  [...new Set(actors)].flatMap((actor) => (actor?.startsWith('service:') ? [actor.slice('service:'.length)] : []));

/** Read is always on; the order is fixed. */
export const orderedPermissions = (chosen: readonly string[]): MachinePermission[] =>
  machinePermissions.filter((permission) => permission === 'read' || chosen.includes(permission));

/** What the route checks see for a machine: a role on each project that exists and nothing on the
    installation, so it creates no project. Which routes it reaches is its permissions. */
export function machineStanding(permissions: readonly MachinePermission[], projects: readonly string[]): Standing {
  const role: ProjectRole = permissions.some((permission) => permission !== 'read') ? 'admin' : 'viewer';
  return { installation: null, every: null, projects: new Map(projects.map((project) => [project, role])) };
}

/** Whether two issuer strings name the same issuer URL (a bare origin may end in a slash). */
export const sameIssuer = (a: string, b: string): boolean =>
  URL.canParse(a) && URL.canParse(b) && new URL(a).href === new URL(b).href;

// eslint-disable-next-line no-control-regex -- control characters are what it matches
const invisible = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069]/;

/** A subject or client id exactly as the provider sends it: 1 to `max` visible characters with no
    space at either end; undefined otherwise. It is compared as it stands, never rewritten. */
export function providerValue(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string' || value !== value.trim() || invisible.test(value)) return undefined;
  return value && [...value].length <= max ? value : undefined;
}
