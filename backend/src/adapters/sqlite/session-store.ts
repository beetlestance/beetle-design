import type { DatabaseSync } from 'node:sqlite';
import type { SessionStore } from '../../ports/sessions.js';
import { transaction } from './transaction.js';

export function sqliteSessionStore(db: DatabaseSync): SessionStore & {
  /** Replaces any outstanding pairing code (setup pair). */
  replacePairing(codeHash: string, expiresAt: string): void;
} {
  const q = {
    insert: db.prepare('INSERT INTO sessions (id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?)'),
    find: db.prepare('SELECT id, expires_at AS expiresAt FROM sessions WHERE token_hash = ? AND expires_at > ?'),
    revoke: db.prepare('DELETE FROM sessions WHERE id = ?'),
    purgeSessions: db.prepare('DELETE FROM sessions WHERE expires_at <= ?'),
    purgeCodes: db.prepare('DELETE FROM pairing_codes WHERE expires_at <= ?'),
    consume: db.prepare('DELETE FROM pairing_codes WHERE hash = ? AND expires_at > ?'),
    insertCode: db.prepare('INSERT INTO pairing_codes (hash, expires_at) VALUES (?, ?)'),
  };
  return {
    create: (id, tokenHash, createdAt, expiresAt) => void q.insert.run(id, tokenHash, createdAt, expiresAt),
    find: (tokenHash, now) => q.find.get(tokenHash, now) as { id: string; expiresAt: string } | undefined,
    revoke: (id) => void q.revoke.run(id),
    purge: (now) =>
      transaction(db, () => {
        q.purgeSessions.run(now);
        q.purgeCodes.run(now);
      }),
    consumePairing: (codeHash, now) => Number(q.consume.run(codeHash, now).changes) === 1,
    replacePairing: (codeHash, expiresAt) =>
      transaction(db, () => {
        db.exec('DELETE FROM pairing_codes');
        q.insertCode.run(codeHash, expiresAt);
      }),
  };
}
