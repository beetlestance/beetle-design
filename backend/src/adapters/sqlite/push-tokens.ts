import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { ManagedPushTokens } from '../../ports/push-tokens.js';
import { transaction } from './transaction.js';

const digest = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex');

/** Push tokens are stored only as SHA-256 hashes; a token is shown once, when created. */
export function sqlitePushTokens(db: DatabaseSync): ManagedPushTokens & { replace(at: string): string } {
  const find = db.prepare('SELECT 1 FROM push_tokens WHERE hash = ?');
  const current = db.prepare('SELECT id, created_at AS createdAt FROM push_tokens LIMIT 1');
  const version = () => (current.get()?.id as string | undefined) ?? 'none';

  const issue = (at: string) => {
    const token = `bdp_${randomBytes(32).toString('base64url')}`;
    const id = randomUUID();
    db.exec('DELETE FROM push_tokens');
    db.prepare('INSERT INTO push_tokens (id, hash, created_at) VALUES (?, ?, ?)').run(id, digest(token), at);
    return { token, version: id };
  };

  return {
    valid: (token) => /^bdp_[A-Za-z0-9_-]{43}$/.test(token) && find.get(digest(token)) !== undefined,
    version,
    createdAt: () => (current.get()?.createdAt as string | undefined) ?? undefined,
    replace: (at) => transaction(db, () => issue(at).token),
    rotate: (expected, at) => transaction(db, () => (expected === version() ? issue(at) : undefined)),
  };
}
