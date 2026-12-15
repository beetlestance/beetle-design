import type { DatabaseSync } from 'node:sqlite';
import type { SessionStore } from '../../ports/sessions.js';

export function sqliteSessionStore(db: DatabaseSync): SessionStore {
  const insert = db.prepare('INSERT INTO sessions (id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?)');
  const find = db.prepare('SELECT id, expires_at AS expiresAt FROM sessions WHERE token_hash = ? AND expires_at > ?');
  const revoke = db.prepare('DELETE FROM sessions WHERE id = ?');
  const purge = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');
  return {
    create: (id, tokenHash, createdAt, expiresAt) => void insert.run(id, tokenHash, createdAt, expiresAt),
    find: (tokenHash, now) => find.get(tokenHash, now) as { id: string; expiresAt: string } | undefined,
    revoke: (id) => void revoke.run(id),
    purge: (now) => void purge.run(now),
  };
}
