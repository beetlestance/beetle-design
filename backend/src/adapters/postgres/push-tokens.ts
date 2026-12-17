/* Push tokens in PostgreSQL, stored only as SHA-256 hashes, as adapters/sqlite/push-tokens.ts. */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { ManagedPushTokens } from '../../ports/push-tokens.js';
import { one, transaction, type Sql } from './sql.js';

const digest = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex');

const current = (sql: Sql) =>
  one<{ id: string; createdAt: string }>(sql, 'SELECT id, created_at AS "createdAt" FROM push_tokens LIMIT 1');

async function issue(sql: Sql, at: string) {
  const token = `bdp_${randomBytes(32).toString('base64url')}`;
  const id = randomUUID();
  await sql.query('DELETE FROM push_tokens');
  await sql.query('INSERT INTO push_tokens (id, hash, created_at) VALUES ($1, $2, $3)', [id, digest(token), at]);
  return { token, version: id };
}

export function postgresPushTokens(pool: pg.Pool): ManagedPushTokens & { replace(at: string): Promise<string> } {
  return {
    valid: async (token) =>
      /^bdp_[A-Za-z0-9_-]{43}$/.test(token) &&
      (await one(pool, 'SELECT 1 FROM push_tokens WHERE hash = $1', [digest(token)])) !== undefined,
    version: async () => (await current(pool))?.id ?? 'none',
    createdAt: async () => (await current(pool))?.createdAt,
    replace: (at) => transaction(pool, async (sql) => (await issue(sql, at)).token),
    // The version check and the replacement are one transaction holding the write lock, so two
    // rotations from the same ETag cannot both succeed.
    rotate: (expected, at) =>
      transaction(pool, async (sql) =>
        expected === ((await current(sql))?.id ?? 'none') ? issue(sql, at) : undefined,
      ),
  };
}
