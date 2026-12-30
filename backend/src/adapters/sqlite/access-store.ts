/* People, organisations, grants and the audit list in SQLite (schema 13; tokens 14; service
   accounts 15; MCP sign-in's writes 16; organisations 21). */
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { AccessState, Grant, Organisation, OrganisationGrant, ProjectRef, User } from '../../domain/access.js';
import { repeatWindowMs, type AuditEvent, type AuditQuery } from '../../domain/audit.js';
import type { AccessStore, FullState, Write } from '../../ports/access.js';
import { forgetSeen, liveAccounts, putAccount } from './machines.js';
import { applySignIn, readAuthorization } from './oauth.js';
import { insertToken } from './tokens.js';
import { transaction } from './transaction.js';

const users = `SELECT actor, issuer, subject, name, email, verified, role, blocked, created_at AS createdAt,
  signed_in_at AS signedInAt FROM users`;
const organisations = 'SELECT id, name, created_at AS createdAt FROM organisations ORDER BY created_at, id';
const projects = `SELECT id, name, organisation_id AS organisation, largest_text AS "largestText"
  FROM projects ORDER BY id`;
const organisationGrants = 'SELECT holder, organisation, role FROM organisation_grants';
const events = `SELECT id, at, kind, action, actor, target, project, address, outcome, detail,
  repeat_key AS repeatKey, count, owner FROM audit_events`;

type UserRow = Omit<User, 'verified' | 'blocked'> & { verified: number; blocked: number };

const userOf = (row: unknown): User => {
  const found = row as UserRow;
  return { ...found, verified: found.verified === 1, blocked: found.blocked === 1 };
};

function statements(db: DatabaseSync) {
  return {
    users: db.prepare(`${users} ORDER BY created_at, actor`),
    present: db.prepare(`${users} WHERE removed = 0 ORDER BY created_at, actor`),
    user: db.prepare(`${users} WHERE actor = ? AND removed = 0`),
    owner: db.prepare(`${users} WHERE role = 'owner'`),
    organisations: db.prepare(organisations),
    grants: db.prepare('SELECT holder, project, role FROM grants ORDER BY holder, project'),
    grantsOf: db.prepare('SELECT holder, project, role FROM grants WHERE holder = ?'),
    organisationGrants: db.prepare(`${organisationGrants} ORDER BY holder, organisation`),
    organisationGrantsOf: db.prepare(`${organisationGrants} WHERE holder = ?`),
    sessions: db.prepare(
      'SELECT account, count(*) AS n FROM sessions WHERE expires_at > ? AND account IS NOT NULL GROUP BY account',
    ),
    putUser: db.prepare(
      `INSERT INTO users (actor, issuer, subject, name, email, verified, role, blocked, created_at, signed_in_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (actor) DO UPDATE SET name = excluded.name, email = excluded.email, verified = excluded.verified,
         role = excluded.role, blocked = excluded.blocked, created_at = excluded.created_at,
         signed_in_at = excluded.signed_in_at, removed = 0`,
    ),
    removeUser: db.prepare('UPDATE users SET removed = 1, blocked = 0, role = NULL WHERE actor = ?'),
    dropGrants: db.prepare('DELETE FROM grants WHERE holder = ?'),
    putGrant: db.prepare('INSERT INTO grants (holder, project, role) VALUES (?, ?, ?)'),
    dropProjectGrants: db.prepare('DELETE FROM grants WHERE project = ?'),
    dropOrganisationGrants: db.prepare('DELETE FROM organisation_grants WHERE holder = ?'),
    dropOrganisationGrant: db.prepare('DELETE FROM organisation_grants WHERE holder = ? AND organisation = ?'),
    putOrganisationGrant: db.prepare('INSERT INTO organisation_grants (holder, organisation, role) VALUES (?, ?, ?)'),
    putOrganisation: db.prepare(
      `INSERT INTO organisations (id, name, created_at) VALUES (?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name`,
    ),
    dropOrganisation: db.prepare('DELETE FROM organisations WHERE id = ?'),
    moveProject: db.prepare('UPDATE projects SET organisation_id = ? WHERE id = ?'),
    setProject: db.prepare('UPDATE projects SET name = ?, largest_text = ? WHERE id = ?'),
    endAccount: db.prepare('DELETE FROM sessions WHERE account = ?'),
    endUnnamed: db.prepare('DELETE FROM sessions WHERE account IS NULL'),
    endSession: db.prepare('DELETE FROM sessions WHERE id = ?'),
    addSession: db.prepare(
      'INSERT INTO sessions (id, token_hash, created_at, expires_at, account, browser, address) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ),
    repeat: db.prepare(
      'UPDATE audit_events SET count = count + 1, at = ?, address = ? WHERE repeat_key = ? AND at >= ?',
    ),
    addEvent: db.prepare(
      `INSERT INTO audit_events
       (id, at, kind, action, actor, target, project, address, outcome, detail, repeat_key, count, owner)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ),
    projects: db.prepare(projects),
    tokens: db.prepare('SELECT id, owner, name FROM tokens WHERE revoked_at IS NULL AND expires_at > ?'),
    revokeToken: db.prepare('UPDATE tokens SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL'),
    purge: db.prepare('DELETE FROM audit_events WHERE at < ?'),
  };
}

type Statements = ReturnType<typeof statements>;

function stateOf(db: DatabaseSync, q: Statements, now: string): FullState {
  const live = q.sessions.all(now) as unknown as { account: string; n: number }[];
  return {
    users: q.present.all().map(userOf),
    grants: q.grants.all() as unknown as Grant[],
    organisationGrants: q.organisationGrants.all() as unknown as OrganisationGrant[],
    organisations: q.organisations.all() as unknown as Organisation[],
    sessions: Object.fromEntries(live.map((row) => [row.account, Number(row.n)])),
    projects: q.projects.all() as unknown as ProjectRef[],
    tokens: q.tokens.all(now) as unknown as AccessState['tokens'],
    machines: liveAccounts(db),
  };
}

/** What one person's request needs: their own row and grants, and where every project is. */
function stateFor(q: Statements, actor: string): FullState {
  const found = q.user.get(actor);
  return {
    users: found ? [userOf(found)] : [],
    grants: q.grantsOf.all(actor) as unknown as Grant[],
    organisationGrants: q.organisationGrantsOf.all(actor) as unknown as OrganisationGrant[],
    organisations: q.organisations.all() as unknown as Organisation[],
    sessions: {},
    projects: q.projects.all() as unknown as ProjectRef[],
    tokens: [],
    machines: [],
  };
}

/** The access state and its writes, for another store's transaction: a publication asks who may,
    and a project's removal revokes tokens. */
export function sqliteAccessIn(db: DatabaseSync) {
  const q = statements(db);
  return {
    state: (now: string): FullState => stateOf(db, q, now),
    apply: (writes: readonly Write[]): void => {
      for (const write of writes) apply(db, q, write);
    },
  };
}

/** One audit row, also written by the project removal inside its transaction. */
export const insertAuditEvent = (db: DatabaseSync, event: AuditEvent): void => addEvent(statements(db), event);

function addEvent(q: Statements, e: AuditEvent): void {
  const since = new Date(Date.parse(e.at) - repeatWindowMs).toISOString();
  if (e.repeatKey && Number(q.repeat.run(e.at, e.address, e.repeatKey, since).changes) > 0) return;
  q.addEvent.run(
    e.id,
    e.at,
    e.kind,
    e.action,
    e.actor,
    e.target,
    e.project,
    e.address,
    e.outcome,
    e.detail,
    e.repeatKey,
    e.count,
    e.owner ?? null,
  );
}

function setGrants(q: Statements, holder: string, grants: readonly Omit<Grant, 'holder'>[]): void {
  q.dropGrants.run(holder);
  for (const grant of grants) q.putGrant.run(holder, grant.project, grant.role);
}

function putUser(q: Statements, u: User): void {
  q.putUser.run(
    u.actor,
    u.issuer,
    u.subject,
    u.name,
    u.email,
    Number(u.verified),
    u.role,
    Number(u.blocked),
    u.createdAt,
    u.signedInAt,
  );
}

function applyOrganisations(q: Statements, write: Write): void {
  if ('putOrganisation' in write) {
    const o = write.putOrganisation;
    q.putOrganisation.run(o.id, o.name, o.createdAt);
  } else if ('dropOrganisation' in write) q.dropOrganisation.run(write.dropOrganisation);
  else if ('setProject' in write) {
    const { project, name, largestText } = write.setProject;
    q.setProject.run(name, largestText, project);
  } else if ('moveProject' in write) {
    q.moveProject.run(write.moveProject.organisation, write.moveProject.project);
    q.dropProjectGrants.run(write.moveProject.project);
  }
}

function applyPeople(q: Statements, write: Write): void {
  if ('putUser' in write) putUser(q, write.putUser);
  else if ('removeUser' in write) q.removeUser.run(write.removeUser);
  else if ('setGrants' in write) setGrants(q, write.setGrants.holder, write.setGrants.grants);
  else if ('setOrganisationGrant' in write) {
    const { holder, organisation, role } = write.setOrganisationGrant;
    q.dropOrganisationGrant.run(holder, organisation);
    if (role) q.putOrganisationGrant.run(holder, organisation, role);
  } else if ('dropGrantsOf' in write) {
    q.dropGrants.run(write.dropGrantsOf);
    q.dropOrganisationGrants.run(write.dropGrantsOf);
  } else applyOrganisations(q, write);
}

// eslint-disable-next-line complexity -- one branch per kind of write
function apply(db: DatabaseSync, q: Statements, write: Write): void {
  if ('endSessions' in write)
    for (const account of write.endSessions) void (account === null ? q.endUnnamed.run() : q.endAccount.run(account));
  else if ('endSession' in write) q.endSession.run(write.endSession);
  else if ('addSession' in write) {
    const s = write.addSession;
    q.addSession.run(s.id, s.tokenHash, s.createdAt, s.expiresAt, s.account, s.browser, s.address);
  } else if ('audit' in write) addEvent(q, write.audit);
  else if ('addToken' in write) insertToken(db, write.addToken);
  else if ('revokeTokens' in write)
    for (const id of write.revokeTokens.ids) q.revokeToken.run(write.revokeTokens.at, id);
  else if ('putMachine' in write) putAccount(db, write.putMachine);
  else if ('forgetSeen' in write) forgetSeen(db, write.forgetSeen.issuer, write.forgetSeen.subject);
  else if (!applySignIn(db, write)) applyPeople(q, write);
}

/** The WHERE of an audit page, with its values. */
function filterOf(query: AuditQuery): { sql: string; values: SQLInputValue[] } {
  const parts = ['at >= ?'];
  const values: SQLInputValue[] = [query.since];
  const equals: [string, string | undefined][] = [
    ['actor', query.actor],
    ['kind', query.kind],
    ['project', query.project],
  ];
  for (const [column, value] of equals)
    if (value !== undefined) {
      parts.push(`${column} = ?`);
      values.push(value);
    }
  if (query.own !== undefined) {
    parts.push(`((actor = ? AND kind IN ('sign-in', 'token'))
      OR (kind = 'token' AND (owner = ? OR actor IN (SELECT 'token:' || id FROM tokens WHERE owner = ?))))`);
    values.push(query.own, query.own, query.own);
  }
  if (query.before) {
    parts.push('(at < ? OR (at = ? AND id < ?))');
    values.push(query.before.at, query.before.at, query.before.id);
  }
  return { sql: parts.join(' AND '), values };
}

export function sqliteAccessStore(db: DatabaseSync): AccessStore {
  const q = statements(db);
  return {
    state: async (now) => stateOf(db, q, now),
    stateFor: async (actor) => stateFor(q, actor),
    users: async () => q.users.all().map(userOf),
    organisations: async () => q.organisations.all() as unknown as Organisation[],
    owner: async () => {
      const found = q.owner.get();
      return found ? userOf(found) : undefined;
    },
    change: async (now, plan) =>
      transaction(db, () => {
        const { writes, result } = plan(stateOf(db, q, now));
        for (const write of writes) apply(db, q, write);
        return result;
      }),
    authorization: async (now, named, plan) =>
      transaction(db, () => {
        const { writes, result } = plan(stateOf(db, q, now), readAuthorization(db, named));
        for (const write of writes) apply(db, q, write);
        return result;
      }),
    audit: async (query) => {
      const filter = filterOf(query);
      const sql = `${events} WHERE ${filter.sql} ORDER BY at DESC, id DESC LIMIT ?`;
      return db.prepare(sql).all(...filter.values, query.limit) as unknown as AuditEvent[];
    },
    auditActors: async (since, own) => {
      const filter = filterOf({ since, limit: 0, ...(own === undefined ? {} : { own }) });
      const sql = `SELECT DISTINCT actor FROM audit_events WHERE actor IS NOT NULL AND ${filter.sql} ORDER BY actor`;
      return (db.prepare(sql).all(...filter.values) as unknown as { actor: string }[]).map((row) => row.actor);
    },
    purgeAudit: async (before) => void q.purge.run(before),
  };
}
