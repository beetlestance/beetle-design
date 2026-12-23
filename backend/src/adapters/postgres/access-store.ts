/* People, access rules, grants and the audit list in PostgreSQL (step 4). A change holds the
   installation's write lock while it reads and writes, as SQLite's transaction does. */
import type pg from 'pg';
import type { AccessState, Grant, Rule, User } from '../../domain/access.js';
import { normaliseEmail } from '../../domain/access-entries.js';
import { repeatWindowMs, type AuditEvent, type AuditQuery } from '../../domain/audit.js';
import type { AccessStore, Write } from '../../ports/access.js';
import { forgetSeen, liveAccounts, putAccount } from './machines.js';
import { applySignIn, readAuthorization } from './oauth.js';
import { insertToken } from './tokens.js';
import { changed, one, rows, transaction, type Sql } from './sql.js';

const users = `SELECT actor, issuer, subject, name, email, role, own, blocked, created_at AS "createdAt",
  signed_in_at AS "signedInAt" FROM users`;
const rules = 'SELECT id, kind, value, role, created_at AS "createdAt", created_by AS "createdBy" FROM access_rules';
const events = `SELECT id, at, kind, action, actor, target, project, address, outcome, detail,
  repeat_key AS "repeatKey", count, owner FROM audit_events`;

type UserRow = Omit<User, 'own' | 'blocked'> & { own: number; blocked: number };

const userOf = (row: UserRow): User => ({ ...row, own: row.own === 1, blocked: row.blocked === 1 });

async function allUsers(sql: Sql): Promise<User[]> {
  return (await rows<UserRow>(sql, `${users} ORDER BY created_at, actor`)).map(userOf);
}

async function stateOf(sql: Sql, now: string): Promise<AccessState> {
  const found = await allUsers(sql);
  const allRules = await rows<Rule>(sql, `${rules} ORDER BY created_at, id`);
  const grants = await rows<Grant>(sql, 'SELECT holder, project, role FROM grants ORDER BY holder, project');
  const live = await rows<{ account: string; n: number }>(
    sql,
    'SELECT account, count(*) AS n FROM sessions WHERE expires_at > $1 AND account IS NOT NULL GROUP BY account',
    [now],
  );
  const sessions = Object.fromEntries(live.map((row) => [row.account, Number(row.n)]));
  const projects = await rows<{ id: string; name: string }>(sql, 'SELECT id, name FROM projects ORDER BY id');
  const tokens = await rows<AccessState['tokens'][number]>(
    sql,
    'SELECT id, owner, name FROM tokens WHERE revoked_at IS NULL AND expires_at > $1',
    [now],
  );
  const machines = await liveAccounts(sql);
  return { users: found, rules: allRules, grants, sessions, projects, tokens, machines };
}

async function stateFor(sql: Sql, actor: string): Promise<AccessState> {
  const found = await one<UserRow>(sql, `${users} WHERE actor = $1`, [actor]);
  if (!found) return { users: [], rules: [], grants: [], sessions: {}, projects: [], tokens: [], machines: [] };
  const user = userOf(found);
  const email = user.email ? normaliseEmail(user.email) : undefined;
  const matching = email
    ? await rows<Rule>(sql, `${rules} WHERE (kind = 'email' AND value = $1) OR (kind = 'domain' AND value = $2)`, [
        email,
        email.slice(email.lastIndexOf('@') + 1),
      ])
    : [];
  const holders = [actor, ...matching.map((rule) => rule.id)];
  const grants = await rows<Grant>(sql, 'SELECT holder, project, role FROM grants WHERE holder = ANY($1)', [holders]);
  return { users: [user], rules: matching, grants, sessions: {}, projects: [], tokens: [], machines: [] };
}

/** One audit row, also written by the project removal inside its transaction. */
export async function insertAuditEvent(sql: Sql, e: AuditEvent): Promise<void> {
  const since = new Date(Date.parse(e.at) - repeatWindowMs).toISOString();
  const repeat = 'UPDATE audit_events SET count = count + 1, at = $1, address = $2 WHERE repeat_key = $3 AND at >= $4';
  if (e.repeatKey && (await changed(sql, repeat, [e.at, e.address, e.repeatKey, since])) > 0) return;
  await sql.query(
    `INSERT INTO audit_events
     (id, at, kind, action, actor, target, project, address, outcome, detail, repeat_key, count, owner)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [
      ...[e.id, e.at, e.kind, e.action, e.actor, e.target, e.project, e.address, e.outcome, e.detail],
      ...[e.repeatKey, e.count, e.owner ?? null],
    ],
  );
}

async function putUser(sql: Sql, u: User): Promise<void> {
  await sql.query(
    `INSERT INTO users (actor, issuer, subject, name, email, role, own, blocked, created_at, signed_in_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (actor) DO UPDATE SET name = excluded.name, email = excluded.email, role = excluded.role,
       own = excluded.own, blocked = excluded.blocked, signed_in_at = excluded.signed_in_at`,
    [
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
    ],
  );
}

async function setGrants(sql: Sql, holder: string, grants: readonly Omit<Grant, 'holder'>[]): Promise<void> {
  await sql.query('DELETE FROM grants WHERE holder = $1', [holder]);
  for (const grant of grants)
    await sql.query('INSERT INTO grants (holder, project, role) VALUES ($1, $2, $3)', [
      holder,
      grant.project,
      grant.role,
    ]);
}

async function applyPeople(sql: Sql, write: Write): Promise<void> {
  if ('putUser' in write) await putUser(sql, write.putUser);
  else if ('setGrants' in write) await setGrants(sql, write.setGrants.holder, write.setGrants.grants);
  else if ('addRule' in write) {
    const r = write.addRule;
    await sql.query(
      'INSERT INTO access_rules (id, kind, value, role, created_at, created_by) VALUES ($1, $2, $3, $4, $5, $6)',
      [r.id, r.kind, r.value, r.role, r.createdAt, r.createdBy],
    );
  } else if ('dropRule' in write) {
    await sql.query('DELETE FROM access_rules WHERE id = $1', [write.dropRule]);
    await setGrants(sql, write.dropRule, []);
  }
}

async function endAccounts(sql: Sql, accounts: readonly (string | null)[]): Promise<void> {
  const named = accounts.filter((account): account is string => account !== null);
  await sql.query('DELETE FROM sessions WHERE account = ANY($1) OR ($2 AND account IS NULL)', [
    named,
    accounts.includes(null),
  ]);
}

async function apply(sql: Sql, write: Write): Promise<void> {
  if ('endSessions' in write) await endAccounts(sql, write.endSessions);
  else if ('endSession' in write) await sql.query('DELETE FROM sessions WHERE id = $1', [write.endSession]);
  else if ('addSession' in write) {
    const s = write.addSession;
    await sql.query(
      `INSERT INTO sessions (id, token_hash, created_at, expires_at, account, browser, address)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [s.id, s.tokenHash, s.createdAt, s.expiresAt, s.account, s.browser, s.address],
    );
  } else if ('audit' in write) await insertAuditEvent(sql, write.audit);
  else if ('addToken' in write) await insertToken(sql, write.addToken);
  else if ('revokeTokens' in write)
    await sql.query('UPDATE tokens SET revoked_at = $1 WHERE id = ANY($2) AND revoked_at IS NULL', [
      write.revokeTokens.at,
      write.revokeTokens.ids,
    ]);
  else if ('putMachine' in write) await putAccount(sql, write.putMachine);
  else if ('forgetSeen' in write) await forgetSeen(sql, write.forgetSeen.issuer, write.forgetSeen.subject);
  else if (!(await applySignIn(sql, write))) await applyPeople(sql, write);
}

/** The WHERE of an audit page, with its values. */
function filterOf(query: AuditQuery): { sql: string; values: unknown[] } {
  const values: unknown[] = [query.since];
  const parts = ['at >= $1'];
  const next = (value: unknown) => `$${values.push(value)}`;
  const equals: [string, string | undefined][] = [
    ['actor', query.actor],
    ['kind', query.kind],
    ['project', query.project],
  ];
  for (const [column, value] of equals) if (value !== undefined) parts.push(`${column} = ${next(value)}`);
  if (query.own !== undefined) {
    const own = next(query.own);
    parts.push(`((actor = ${own} AND kind IN ('sign-in', 'token'))
      OR (kind = 'token' AND (owner = ${own} OR actor IN (SELECT 'token:' || id FROM tokens WHERE owner = ${own}))))`);
  }
  if (query.before) {
    const at = next(query.before.at);
    parts.push(`(at < ${at} OR (at = ${at} AND id < ${next(query.before.id)}))`);
  }
  return { sql: parts.join(' AND '), values };
}

export function postgresAccessStore(pool: pg.Pool): AccessStore {
  return {
    state: async (now) => stateOf(pool, now),
    stateFor: async (actor) => stateFor(pool, actor),
    users: async () => allUsers(pool),
    owner: async () => {
      const found = await one<UserRow>(pool, `${users} WHERE role = 'owner'`);
      return found && userOf(found);
    },
    change: async (now, plan) =>
      transaction(pool, async (sql) => {
        const { writes, result } = plan(await stateOf(sql, now));
        for (const write of writes) await apply(sql, write);
        return result;
      }),
    authorization: async (now, named, plan) =>
      transaction(pool, async (sql) => {
        const { writes, result } = plan(await stateOf(sql, now), await readAuthorization(sql, named));
        for (const write of writes) await apply(sql, write);
        return result;
      }),
    audit: async (query) => {
      const filter = filterOf(query);
      const limit = `$${filter.values.push(query.limit)}`;
      const sql = `${events} WHERE ${filter.sql} ORDER BY at DESC, id DESC LIMIT ${limit}`;
      return rows<AuditEvent>(pool, sql, filter.values);
    },
    auditActors: async (since, own) => {
      const filter = filterOf({ since, limit: 0, ...(own === undefined ? {} : { own }) });
      const sql = `SELECT DISTINCT actor FROM audit_events WHERE actor IS NOT NULL AND ${filter.sql} ORDER BY actor`;
      return (await rows<{ actor: string }>(pool, sql, filter.values)).map((row) => row.actor);
    },
    purgeAudit: async (before) => void (await pool.query('DELETE FROM audit_events WHERE at < $1', [before])),
  };
}
