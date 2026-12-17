/* Browser sessions in PostgreSQL, as adapters/sqlite/session-store.ts. An account list becomes an
   array parameter, and a null in it stands for sessions from before accounts were recorded. */
import type pg from 'pg';
import type { SessionListing, SessionRecord, SessionStore } from '../../ports/sessions.js';
import { one, rows } from './sql.js';

/** `account` is one of `$1` (an array), or null when `$2` is true. */
const ofAccounts = '(account = ANY($1::text[]) OR ($2::boolean AND account IS NULL))';

const accountValues = (accounts: readonly (string | null)[]) => [
  accounts.filter((a): a is string => a !== null),
  accounts.includes(null),
];

const columns = 'id, created_at AS "createdAt", expires_at AS "expiresAt", account, role, browser, address';

export function postgresSessionStore(pool: pg.Pool): SessionStore {
  return {
    create: async (s) =>
      void (await pool.query(
        `INSERT INTO sessions (id, token_hash, created_at, expires_at, account, role, browser, address)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [s.id, s.tokenHash, s.createdAt, s.expiresAt, s.account, s.role, s.browser, s.address],
      )),
    find: (tokenHash, now) =>
      one<SessionRecord>(
        pool,
        'SELECT id, expires_at AS "expiresAt", account, role FROM sessions WHERE token_hash = $1 AND expires_at > $2',
        [tokenHash, now],
      ),
    list: async (accounts, now, limit) => {
      const where = `WHERE ${ofAccounts} AND expires_at > $3`;
      const values = [...accountValues(accounts), now];
      const count = await one<{ n: number }>(pool, `SELECT count(*) AS n FROM sessions ${where}`, values);
      const sessions = await rows<SessionListing>(
        pool,
        `SELECT ${columns} FROM sessions ${where} ORDER BY created_at DESC, id LIMIT $4`,
        [...values, limit],
      );
      return { total: count?.n ?? 0, sessions };
    },
    has: async (id, accounts, now) =>
      (await one(pool, `SELECT 1 FROM sessions WHERE ${ofAccounts} AND expires_at > $3 AND id = $4`, [
        ...accountValues(accounts),
        now,
        id,
      ])) !== undefined,
    revoke: async (id) => void (await pool.query('DELETE FROM sessions WHERE id = $1', [id])),
    revokeAll: async (accounts) =>
      void (await pool.query(`DELETE FROM sessions WHERE ${ofAccounts}`, accountValues(accounts))),
    purge: async (now) => void (await pool.query('DELETE FROM sessions WHERE expires_at <= $1', [now])),
  };
}
