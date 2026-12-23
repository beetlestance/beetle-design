/* People, access rules, grants and the audit list in SQLite (schema 13; tokens 14; service
   accounts 15; MCP sign-in's writes 16). */
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { AccessState, Grant, Rule, User } from '../../domain/access.js';
import { normaliseEmail } from '../../domain/access-entries.js';
import { repeatWindowMs, type AuditEvent, type AuditQuery } from '../../domain/audit.js';
import type { AccessStore, Write } from '../../ports/access.js';
import { forgetSeen, liveAccounts, putAccount } from './machines.js';
import { applySignIn, readAuthorization } from './oauth.js';
import { insertToken } from './tokens.js';
import { transaction } from './transaction.js';

const users = `SELECT actor, issuer, subject, name, email, role, own, blocked, created_at AS createdAt,
  signed_in_at AS signedInAt FROM users`;
const rules = 'SELECT id, kind, value, role, created_at AS createdAt, created_by AS createdBy FROM access_rules';
const events = `SELECT id, at, kind, action, actor, target, project, address, outcome, detail,
  repeat_key AS repeatKey, count, owner FROM audit_events`;

type UserRow = Omit<User, 'own' | 'blocked'> & { own: number; blocked: number };

const userOf = (row: unknown): User => {
  const found = row as UserRow;
  return { ...found, own: found.own === 1, blocked: found.blocked === 1 };
};

function statements(db: DatabaseSync) {
  return {
    users: db.prepare(`${users} ORDER BY created_at, actor`),
    user: db.prepare(`${users} WHERE actor = ?`),
    owner: db.prepare(`${users} WHERE role = 'owner'`),
    rules: db.prepare(`${rules} ORDER BY created_at, id`),
    matching: db.prepare(`${rules} WHERE (kind = 'email' AND value = ?) OR (kind = 'domain' AND value = ?)`),
    grants: db.prepare('SELECT holder, project, role FROM grants ORDER BY holder, project'),
    grantsOf: db.prepare('SELECT holder, project, role FROM grants WHERE holder = ?'),
    sessions: db.prepare(
      'SELECT account, count(*) AS n FROM sessions WHERE expires_at > ? AND account IS NOT NULL GROUP BY account',
    ),
    putUser: db.prepare(
      `INSERT INTO users (actor, issuer, subject, name, email, role, own, blocked, created_at, signed_in_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (actor) DO UPDATE SET name = excluded.name, email = excluded.email, role = excluded.role,
         own = excluded.own, blocked = excluded.blocked, signed_in_at = excluded.signed_in_at`,
    ),
    dropGrants: db.prepare('DELETE FROM grants WHERE holder = ?'),
    putGrant: db.prepare('INSERT INTO grants (holder, project, role) VALUES (?, ?, ?)'),
    addRule: db.prepare(
      'INSERT INTO access_rules (id, kind, value, role, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?)',
    ),
    dropRule: db.prepare('DELETE FROM access_rules WHERE id = ?'),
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
    projects: db.prepare('SELECT id, name FROM projects ORDER BY id'),
    tokens: db.prepare('SELECT id, owner, name FROM tokens WHERE revoked_at IS NULL AND expires_at > ?'),
    revokeToken: db.prepare('UPDATE tokens SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL'),
    purge: db.prepare('DELETE FROM audit_events WHERE at < ?'),
  };
}

type Statements = ReturnType<typeof statements>;

function stateOf(db: DatabaseSync, q: Statements, now: string): AccessState {
  const live = q.sessions.all(now) as unknown as { account: string; n: number }[];
  return {
    users: q.users.all().map(userOf),
    rules: q.rules.all() as unknown as Rule[],
    grants: q.grants.all() as unknown as Grant[],
    sessions: Object.fromEntries(live.map((row) => [row.account, Number(row.n)])),
    projects: q.projects.all() as unknown as AccessState['projects'],
    tokens: q.tokens.all(now) as unknown as AccessState['tokens'],
    machines: liveAccounts(db),
  };
}

function stateFor(q: Statements, actor: string): AccessState {
  const found = q.user.get(actor);
  if (!found) return { users: [], rules: [], grants: [], sessions: {}, projects: [], tokens: [], machines: [] };
  const user = userOf(found);
  const email = user.email ? normaliseEmail(user.email) : undefined;
  const matching = email ? (q.matching.all(email, email.slice(email.lastIndexOf('@') + 1)) as unknown as Rule[]) : [];
  const holders = [actor, ...matching.map((rule) => rule.id)];
  const grants = holders.flatMap((holder) => q.grantsOf.all(holder) as unknown as Grant[]);
  return { users: [user], rules: matching, grants, sessions: {}, projects: [], tokens: [], machines: [] };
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

function applyPeople(q: Statements, write: Write): void {
  if ('putUser' in write) {
    const u = write.putUser;
    q.putUser.run(
      u.actor,
      u.issuer,
      u.subject,
      u.name,
      u.email,
      u.role,
      Number(u.own),
      Number(u.blocked),
      u.createdAt,
      u.signedInAt,
    );
  } else if ('setGrants' in write) setGrants(q, write.setGrants.holder, write.setGrants.grants);
  else if ('addRule' in write) {
    const r = write.addRule;
    q.addRule.run(r.id, r.kind, r.value, r.role, r.createdAt, r.createdBy);
  } else if ('dropRule' in write) {
    q.dropRule.run(write.dropRule);
    q.dropGrants.run(write.dropRule);
  }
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
