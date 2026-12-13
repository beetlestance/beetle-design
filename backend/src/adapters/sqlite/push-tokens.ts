import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { PushTokens } from '../../ports/push-tokens.js';
import { transaction } from './transaction.js';

const digest = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex');

/** Push tokens are stored only as SHA-256 hashes; a token is shown once, when created. */
export function sqlitePushTokens(db: DatabaseSync): PushTokens & { replace(at: string): string } {
  const find = db.prepare('SELECT 1 FROM push_tokens WHERE hash = ?');
  return {
    valid: (token) => /^bdp_[A-Za-z0-9_-]{43}$/.test(token) && find.get(digest(token)) !== undefined,
    replace: (at) => {
      const token = `bdp_${randomBytes(32).toString('base64url')}`;
      transaction(db, () => {
        db.exec('DELETE FROM push_tokens');
        db.prepare('INSERT INTO push_tokens (id, hash, created_at) VALUES (?, ?, ?)').run(
          randomUUID(),
          digest(token),
          at,
        );
      });
      return token;
    },
  };
}
