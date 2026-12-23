/* Personal access tokens in SQLite (schema 14). Only a secret's SHA-256 is stored. */
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { joinPermissions, splitPermissions, type NewToken, type Token } from '../../domain/tokens.js';
import type { NamedToken, TokenQuery, TokenStore } from '../../ports/tokens.js';
import { insertAuditEvent } from './access-store.js';
import { transaction } from './transaction.js';

const columns = `id, owner, name, how, hint, permissions, created_at AS createdAt, expires_at AS expiresAt,
  last_used_at AS lastUsedAt, revoked_at AS revokedAt`;

type Row = Omit<Token, 'permissions'> & { permissions: string };

const tokenOf = (row: unknown): Token => {
  const found = row as Row;
  return { ...found, permissions: splitPermissions(found.permissions) };
};

export function insertToken(db: DatabaseSync, token: NewToken): void {
  db.prepare(
    `INSERT INTO tokens (id, owner, name, how, hash, hint, permissions, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    token.id,
    token.owner,
    token.name,
    token.how,
    token.hash,
    token.hint,
    joinPermissions(token.permissions),
    token.createdAt,
    token.expiresAt,
  );
}

function list(db: DatabaseSync, query: TokenQuery): Token[] {
  const parts = ['revoked_at IS NULL', 'expires_at > ?'];
  const values: SQLInputValue[] = [query.now];
  if (query.owner !== undefined) {
    parts.push('owner IS ?');
    values.push(query.owner);
  }
  if (query.before) {
    parts.push('(created_at < ? OR (created_at = ? AND id < ?))');
    values.push(query.before.createdAt, query.before.createdAt, query.before.id);
  }
  const sql = `SELECT ${columns} FROM tokens WHERE ${parts.join(' AND ')} ORDER BY created_at DESC, id DESC LIMIT ?`;
  return db
    .prepare(sql)
    .all(...values, query.limit)
    .map(tokenOf);
}

export function sqliteTokens(db: DatabaseSync): TokenStore {
  const byHash = db.prepare(`SELECT ${columns} FROM tokens WHERE hash = ?`);
  const named = db.prepare('SELECT id, name, owner FROM tokens WHERE id = ?');
  const used = db.prepare('UPDATE tokens SET last_used_at = ? WHERE id = ?');
  const recorded = db.prepare('SELECT 1 FROM audit_events WHERE id = ?');
  const expired = db.prepare(
    `SELECT ${columns} FROM tokens WHERE expiry_recorded = 0 AND revoked_at IS NULL AND expires_at <= ? LIMIT 1000`,
  );
  const mark = db.prepare('UPDATE tokens SET expiry_recorded = 1 WHERE id = ?');
  return {
    byHash: async (hash) => {
      const found = byHash.get(hash);
      return found ? tokenOf(found) : undefined;
    },
    named: async (ids) => ids.flatMap((id) => named.all(id) as unknown as NamedToken[]),
    list: async (query) => list(db, query),
    used: async (id, at) => void used.run(at, id),
    recorded: async (id) => recorded.get(id) !== undefined,
    record: async (event) =>
      transaction(db, () => {
        if (recorded.get(event.id) === undefined) insertAuditEvent(db, event);
      }),
    recordExpired: async (now, rowFor) =>
      transaction(db, () => {
        for (const token of expired.all(now).map(tokenOf)) {
          insertAuditEvent(db, rowFor(token));
          mark.run(token.id);
        }
      }),
  };
}
