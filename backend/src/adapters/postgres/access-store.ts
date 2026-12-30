/* People, organisations, grants and the audit list in PostgreSQL (step 4; organisations 12). A change holds the
   installation's write lock while it reads and writes, as SQLite's transaction does. */
import type pg from 'pg';
import type { AccessState, Grant, Organisation, OrganisationGrant, ProjectRef, User } from '../../domain/access.js';
import { repeatWindowMs, type AuditEvent, type AuditQuery } from '../../domain/audit.js';
import type { AccessStore, FullState, Write } from '../../ports/access.js';
import { forgetSeen, liveAccounts, putAccount } from './machines.js';
import { applySignIn, readAuthorization } from './oauth.js';
import { insertToken } from './tokens.js';
import { changed, one, rows, transaction, type Sql } from './sql.js';

const users = `SELECT actor, issuer, subject, name, email, verified, role, blocked, created_at AS "createdAt",
  signed_in_at AS "signedInAt" FROM users`;
const organisations = 'SELECT id, name, created_at AS "createdAt" FROM organisations ORDER BY created_at, id';
const projects = `SELECT id, name, organisation_id AS organisation, largest_text AS "largestText"
  FROM projects ORDER BY id`;
const organisationGrants = 'SELECT holder, organisation, role FROM organisation_grants';
const events = `SELECT id, at, kind, action, actor, target, project, address, outcome, detail,
  repeat_key AS "repeatKey", count, owner FROM audit_events`;

type UserRow = Omit<User, 'verified' | 'blocked'> & { verified: number; blocked: number };

const userOf = (row: UserRow): User => ({ ...row, verified: row.verified === 1, blocked: row.blocked === 1 });

async function usersWhere(sql: Sql, where: string): Promise<User[]> {
  return (await rows<UserRow>(sql, `${users} ${where} ORDER BY created_at, actor`)).map(userOf);
}

async function stateOf(sql: Sql, now: string): Promise<FullState> {
  const found = await usersWhere(sql, 'WHERE removed = 0');
  const grants = await rows<Grant>(sql, 'SELECT holder, project, role FROM grants ORDER BY holder, project');
  const wholes = await rows<OrganisationGrant>(sql, `${organisationGrants} ORDER BY holder, organisation`);
  const live = await rows<{ account: string; n: number }>(
    sql,
    'SELECT account, count(*) AS n FROM sessions WHERE expires_at > $1 AND account IS NOT NULL GROUP BY account',
    [now],
  );
  const tokens = await rows<AccessState['tokens'][number]>(
    sql,
    'SELECT id, owner, name FROM tokens WHERE revoked_at IS NULL AND expires_at > $1',
    [now],
  );
  return {
    users: found,
    grants,
    organisationGrants: wholes,
    organisations: await rows<Organisation>(sql, organisations),
    sessions: Object.fromEntries(live.map((row) => [row.account, Number(row.n)])),
    projects: await rows<ProjectRef>(sql, projects),
    tokens,
    machines: await liveAccounts(sql),
  };
}

/** What one person's request needs: their own row and grants, and where every project is. */
async function stateFor(sql: Sql, actor: string): Promise<FullState> {
  const found = await one<UserRow>(sql, `${users} WHERE actor = $1 AND removed = 0`, [actor]);
  return {
    users: found ? [userOf(found)] : [],
    grants: await rows<Grant>(sql, 'SELECT holder, project, role FROM grants WHERE holder = $1', [actor]),
    organisationGrants: await rows<OrganisationGrant>(sql, `${organisationGrants} WHERE holder = $1`, [actor]),
    organisations: await rows<Organisation>(sql, organisations),
    sessions: {},
    projects: await rows<ProjectRef>(sql, projects),
    tokens: [],
    machines: [],
  };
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
    `INSERT INTO users (actor, issuer, subject, name, email, verified, role, blocked, created_at, signed_in_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (actor) DO UPDATE SET name = excluded.name, email = excluded.email, verified = excluded.verified,
       role = excluded.role, blocked = excluded.blocked, created_at = excluded.created_at,
       signed_in_at = excluded.signed_in_at, removed = 0`,
    [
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

async function applyOrganisations(sql: Sql, write: Write): Promise<void> {
  if ('putOrganisation' in write) {
    const o = write.putOrganisation;
    await sql.query(
      `INSERT INTO organisations (id, name, created_at) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name`,
      [o.id, o.name, o.createdAt],
    );
  } else if ('dropOrganisation' in write) {
    await sql.query('DELETE FROM organisations WHERE id = $1', [write.dropOrganisation]);
  } else if ('setProject' in write) {
    const { project, name, largestText } = write.setProject;
    await sql.query('UPDATE projects SET name = $1, largest_text = $2 WHERE id = $3', [name, largestText, project]);
  } else if ('moveProject' in write) {
    const { project, organisation } = write.moveProject;
    await sql.query('UPDATE projects SET organisation_id = $1 WHERE id = $2', [organisation, project]);
    await sql.query('DELETE FROM grants WHERE project = $1', [project]);
  }
}

async function applyPeople(sql: Sql, write: Write): Promise<void> {
  if ('putUser' in write) await putUser(sql, write.putUser);
  else if ('removeUser' in write)
    await sql.query('UPDATE users SET removed = 1, blocked = 0, role = NULL WHERE actor = $1', [write.removeUser]);
  else if ('setGrants' in write) await setGrants(sql, write.setGrants.holder, write.setGrants.grants);
  else if ('setOrganisationGrant' in write) {
    const { holder, organisation, role } = write.setOrganisationGrant;
    await sql.query('DELETE FROM organisation_grants WHERE holder = $1 AND organisation = $2', [holder, organisation]);
    if (role)
      await sql.query('INSERT INTO organisation_grants (holder, organisation, role) VALUES ($1, $2, $3)', [
        holder,
        organisation,
        role,
      ]);
  } else if ('dropGrantsOf' in write) {
    await setGrants(sql, write.dropGrantsOf, []);
    await sql.query('DELETE FROM organisation_grants WHERE holder = $1', [write.dropGrantsOf]);
  } else await applyOrganisations(sql, write);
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

/** The access state and its writes, for another store's transaction: a publication asks who may,
    and a project's removal revokes tokens. */
export const postgresAccessIn = (sql: Sql) => ({
  state: (now: string): Promise<FullState> => stateOf(sql, now),
  apply: async (writes: readonly Write[]): Promise<void> => {
    for (const write of writes) await apply(sql, write);
  },
});

export function postgresAccessStore(pool: pg.Pool): AccessStore {
  return {
    state: async (now) => stateOf(pool, now),
    stateFor: async (actor) => stateFor(pool, actor),
    users: async () => usersWhere(pool, ''),
    organisations: async () => rows<Organisation>(pool, organisations),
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
