/* Personal access tokens (decision 022, stage 3). A token acts as its person, with the powers of
   its permissions and the person's role on the project, whichever is less. Only its SHA-256 is
   stored. */
import { allows, everyProject, highest, type ProjectRole, type Role, type Standing } from './access.js';

export const tokenPermissions = ['read', 'comment', 'upload', 'edit_designs'] as const;
export type TokenPermission = (typeof tokenPermissions)[number];

export const tokenLimits = { perPerson: 50, days: 365, defaultDays: 90, name: 60, page: 100 } as const;

export interface Token {
  id: string;
  /** The person's actor; null is the installation's Owner, claimed or not. */
  owner: string | null;
  name: string;
  how: 'created' | 'mcp' | 'migrated';
  /** The secret's last four characters, to tell tokens apart; null for a migrated token. */
  hint: string | null;
  permissions: TokenPermission[];
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface NewToken extends Token {
  hash: string;
}

/** What a token stores as, and is read back from, one column. */
export const joinPermissions = (permissions: readonly TokenPermission[]): string => permissions.join(',');
export const splitPermissions = (stored: string): TokenPermission[] =>
  tokenPermissions.filter((permission) => stored.split(',').includes(permission));

export const permissionWords: Record<TokenPermission, string> = {
  read: 'read',
  comment: 'comment and decide',
  upload: 'upload',
  edit_designs: 'edit designs',
};

/** Personal tokens start `bd_`; the former push token, migrated with its hash, `bdp_`. */
export const secretPattern = /^bdp?_[A-Za-z0-9_-]{43}$/;

/** The actor a token writes as. */
export const tokenActor = (id: string): string => `token:${id}`;

/** The highest role the person holds anywhere: what their tokens can ever do. */
export const bestRole = (standing: Standing): Role | null =>
  highest<Role>([
    standing.installation,
    standing.every,
    ...[...standing.projects].filter(([project]) => project !== everyProject).map(([, role]): ProjectRole => role),
  ]);

/** The permissions this person's role can use somewhere. */
export function grantable(standing: Standing): TokenPermission[] {
  const role = bestRole(standing);
  const need: Record<TokenPermission, 'read' | 'judge' | 'write'> = {
    read: 'read',
    comment: 'judge',
    upload: 'write',
    edit_designs: 'write',
  };
  return tokenPermissions.filter((permission) => permission === 'read' || allows(role, need[permission]));
}

/** A name as sent: trimmed, 1 to 60 characters, nothing invisible and nothing that reads as a
    secret; undefined when refused. */
export function tokenName(sent: string): string | undefined {
  const name = sent.trim();
  // eslint-disable-next-line no-control-regex -- control characters are what it matches
  if (/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069]/.test(name)) return undefined;
  if (/bdp?_[A-Za-z0-9_-]{43}/.test(name)) return undefined;
  return name && [...name].length <= tokenLimits.name ? name : undefined;
}
