/* The owner's allow-list and Viewers' identities in PostgreSQL, as adapters/sqlite/viewer-store.ts.
   Removing an entry and ending the sessions it no longer admits is one transaction holding the
   write lock, and so is checking that an entry admits a Viewer and storing their new session. */
import type pg from 'pg';
import { admits } from '../../domain/viewer-entries.js';
import type { Identity, ViewerEntry, ViewerSession, ViewerStore } from '../../ports/viewers.js';
import { changed, isUnique, one, rows, transaction, type Sql } from './sql.js';

const entryColumns = 'id, kind, value, created_at AS "createdAt", created_by AS "createdBy"';
const identityColumns = 'actor, issuer, subject, name, email, signed_in_at AS "signedInAt"';

const q = {
  list: `SELECT ${entryColumns} FROM viewer_entries ORDER BY created_at, id`,
  insert: 'INSERT INTO viewer_entries (id, kind, value, created_at, created_by) VALUES ($1, $2, $3, $4, $5)',
  live: `SELECT s.id, s.account, i.email FROM sessions s LEFT JOIN identities i ON i.actor = s.account
         WHERE s.role = 'viewer' AND s.expires_at > $1 ORDER BY s.id`,
  start: `INSERT INTO sessions (id, token_hash, created_at, expires_at, account, role, browser, address)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
  upsert: `INSERT INTO identities (actor, issuer, subject, name, email, signed_in_at) VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (actor) DO UPDATE SET name = coalesce(excluded.name, identities.name),
             email = coalesce(excluded.email, identities.email), signed_in_at = excluded.signed_in_at`,
};

const entries = (sql: Sql) => rows<ViewerEntry>(sql, q.list);
const liveSessions = (sql: Sql, now: string) => rows<ViewerSession>(sql, q.live, [now]);

async function add(sql: Sql, entry: ViewerEntry, limit: number) {
  if (((await one<{ n: number }>(sql, 'SELECT count(*) AS n FROM viewer_entries'))?.n ?? 0) >= limit) return 'full';
  // A savepoint keeps the transaction usable after a duplicate.
  await sql.query('SAVEPOINT entry');
  try {
    await sql.query(q.insert, [entry.id, entry.kind, entry.value, entry.createdAt, entry.createdBy]);
  } catch (error) {
    await sql.query('ROLLBACK TO SAVEPOINT entry');
    if (isUnique(error)) return 'exists';
    throw error;
  }
  return 'added';
}

async function remove(sql: Sql, id: string, now: string) {
  if ((await changed(sql, 'DELETE FROM viewer_entries WHERE id = $1', [id])) === 0) return undefined;
  const remaining = await entries(sql);
  // A session whose identity has no email cannot be admitted by any entry.
  const ending = (await liveSessions(sql, now)).filter((s) => !s.email || !admits(remaining, s.email));
  for (const session of ending) await sql.query('DELETE FROM sessions WHERE id = $1', [session.id]);
  return { sessionsEnded: ending.length };
}

export function postgresViewerStore(pool: pg.Pool): ViewerStore {
  return {
    entries: () => entries(pool),
    add: (entry, limit) => transaction(pool, (sql) => add(sql, entry, limit)),
    remove: (id, now) => transaction(pool, (sql) => remove(sql, id, now)),
    remember: async (i) =>
      void (await pool.query(q.upsert, [i.actor, i.issuer, i.subject, i.name, i.email, i.signedInAt])),
    identity: (actor) => one<Identity>(pool, `SELECT ${identityColumns} FROM identities WHERE actor = $1`, [actor]),
    viewers: () => rows<Identity>(pool, `SELECT ${identityColumns} FROM identities ORDER BY signed_in_at DESC, actor`),
    liveSessions: (now) => liveSessions(pool, now),
    startSession: (s, email) =>
      transaction(pool, async (sql) => {
        if (!admits(await entries(sql), email)) return false;
        await sql.query(q.start, [
          s.id,
          s.tokenHash,
          s.createdAt,
          s.expiresAt,
          s.account,
          s.role,
          s.browser,
          s.address,
        ]);
        return true;
      }),
  };
}
