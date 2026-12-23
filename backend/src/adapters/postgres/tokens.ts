/* Personal access tokens in PostgreSQL (step 5), as adapters/sqlite/tokens.ts. */
import type pg from 'pg';
import { joinPermissions, splitPermissions, type NewToken, type Token } from '../../domain/tokens.js';
import type { NamedToken, TokenQuery, TokenStore } from '../../ports/tokens.js';
import { insertAuditEvent } from './access-store.js';
import { one, rows, transaction, type Sql } from './sql.js';

const columns = `id, owner, name, how, hint, permissions, created_at AS "createdAt", expires_at AS "expiresAt",
  last_used_at AS "lastUsedAt", revoked_at AS "revokedAt"`;

type Row = Omit<Token, 'permissions'> & { permissions: string };

const tokenOf = (row: Row): Token => ({ ...row, permissions: splitPermissions(row.permissions) });

export async function insertToken(sql: Sql, token: NewToken): Promise<void> {
  await sql.query(
    `INSERT INTO tokens (id, owner, name, how, hash, hint, permissions, created_at, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      token.id,
      token.owner,
      token.name,
      token.how,
      token.hash,
      token.hint,
      joinPermissions(token.permissions),
      token.createdAt,
      token.expiresAt,
    ],
  );
}

async function list(sql: Sql, query: TokenQuery): Promise<Token[]> {
  const values: unknown[] = [query.now];
  const next = (value: unknown) => `$${values.push(value)}`;
  const parts = ['revoked_at IS NULL', 'expires_at > $1'];
  if (query.owner !== undefined) parts.push(`owner IS NOT DISTINCT FROM ${next(query.owner)}::text`);
  if (query.before) {
    const at = next(query.before.createdAt);
    parts.push(`(created_at < ${at} OR (created_at = ${at} AND id < ${next(query.before.id)}))`);
  }
  const found = await rows<Row>(
    sql,
    `SELECT ${columns} FROM tokens WHERE ${parts.join(' AND ')} ORDER BY created_at DESC, id DESC LIMIT ${next(query.limit)}`,
    values,
  );
  return found.map(tokenOf);
}

const recorded = async (sql: Sql, id: string) =>
  (await one(sql, 'SELECT 1 FROM audit_events WHERE id = $1', [id])) !== undefined;

export function postgresTokens(pool: pg.Pool): TokenStore {
  return {
    byHash: async (hash) => {
      const found = await one<Row>(pool, `SELECT ${columns} FROM tokens WHERE hash = $1`, [hash]);
      return found && tokenOf(found);
    },
    named: async (ids) => rows<NamedToken>(pool, 'SELECT id, name, owner FROM tokens WHERE id = ANY($1)', [ids]),
    list: async (query) => list(pool, query),
    used: async (id, at) => void (await pool.query('UPDATE tokens SET last_used_at = $1 WHERE id = $2', [at, id])),
    recorded: (id) => recorded(pool, id),
    record: (event) =>
      transaction(pool, async (sql) => {
        if (!(await recorded(sql, event.id))) await insertAuditEvent(sql, event);
      }),
    recordExpired: (now, rowFor) =>
      transaction(pool, async (sql) => {
        const found = await rows<Row>(
          sql,
          `SELECT ${columns} FROM tokens
           WHERE expiry_recorded = 0 AND revoked_at IS NULL AND expires_at <= $1 LIMIT 1000`,
          [now],
        );
        for (const token of found.map(tokenOf)) {
          await insertAuditEvent(sql, rowFor(token));
          await sql.query('UPDATE tokens SET expiry_recorded = 1 WHERE id = $1', [token.id]);
        }
      }),
  };
}
