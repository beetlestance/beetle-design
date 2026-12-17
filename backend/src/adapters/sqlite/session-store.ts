import type { DatabaseSync } from 'node:sqlite';
import type { SessionListing, SessionRecord, SessionStore } from '../../ports/sessions.js';

/** `account IN (…)`, where null stands for sessions from before accounts were recorded. */
function accountFilter(accounts: readonly (string | null)[]): { sql: string; values: string[] } {
  const named = accounts.filter((a): a is string => a !== null);
  const parts = [
    ...(named.length > 0 ? [`account IN (${named.map(() => '?').join(', ')})`] : []),
    ...(accounts.includes(null) ? ['account IS NULL'] : []),
  ];
  return { sql: parts.length > 0 ? `(${parts.join(' OR ')})` : '0', values: named };
}

export function sqliteSessionStore(db: DatabaseSync): SessionStore {
  const insert = db.prepare(
    'INSERT INTO sessions (id, token_hash, created_at, expires_at, account, role, browser, address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const find = db.prepare(
    'SELECT id, expires_at AS expiresAt, account, role FROM sessions WHERE token_hash = ? AND expires_at > ?',
  );
  const revoke = db.prepare('DELETE FROM sessions WHERE id = ?');
  const purge = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');
  const columns = 'id, created_at AS createdAt, expires_at AS expiresAt, account, role, browser, address';
  return {
    create: async (s) =>
      void insert.run(s.id, s.tokenHash, s.createdAt, s.expiresAt, s.account, s.role, s.browser, s.address),
    find: async (tokenHash, now) => find.get(tokenHash, now) as SessionRecord | undefined,
    list: async (accounts, now, limit) => {
      const filter = accountFilter(accounts);
      const where = `WHERE ${filter.sql} AND expires_at > ?`;
      const count = db.prepare(`SELECT count(*) AS n FROM sessions ${where}`).get(...filter.values, now) as {
        n: number;
      };
      const rows = db
        .prepare(`SELECT ${columns} FROM sessions ${where} ORDER BY created_at DESC, id LIMIT ?`)
        .all(...filter.values, now, limit) as unknown as SessionListing[];
      return { total: count.n, sessions: rows };
    },
    has: async (id, accounts, now) => {
      const filter = accountFilter(accounts);
      const sql = `SELECT 1 FROM sessions WHERE id = ? AND ${filter.sql} AND expires_at > ?`;
      return db.prepare(sql).get(id, ...filter.values, now) !== undefined;
    },
    revoke: async (id) => void revoke.run(id),
    revokeAll: async (accounts) => {
      const filter = accountFilter(accounts);
      db.prepare(`DELETE FROM sessions WHERE ${filter.sql}`).run(...filter.values);
    },
    purge: async (now) => void purge.run(now),
  };
}
