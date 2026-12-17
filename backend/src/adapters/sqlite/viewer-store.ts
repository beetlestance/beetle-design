/* The owner's allow-list (`viewer_entries`) and Viewers' identities (`identities`), schema 9.
   Removing an entry and ending the sessions it no longer admits is one transaction, and so is
   checking that an entry admits a Viewer and storing their new session. */
import type { DatabaseSync } from 'node:sqlite';
import { admits } from '../../domain/viewer-entries.js';
import type { Identity, ViewerEntry, ViewerSession, ViewerStore } from '../../ports/viewers.js';
import { transaction } from './transaction.js';

const entryColumns = 'id, kind, value, created_at AS createdAt, created_by AS createdBy';
const identityColumns = 'actor, issuer, subject, name, email, signed_in_at AS signedInAt';

const isUnique = (error: unknown) => error instanceof Error && /UNIQUE constraint failed/.test(error.message);

export function sqliteViewerStore(db: DatabaseSync): ViewerStore {
  const list = db.prepare(`SELECT ${entryColumns} FROM viewer_entries ORDER BY created_at, id`);
  const count = db.prepare('SELECT count(*) AS n FROM viewer_entries');
  const insert = db.prepare(
    'INSERT INTO viewer_entries (id, kind, value, created_at, created_by) VALUES (?, ?, ?, ?, ?)',
  );
  const drop = db.prepare('DELETE FROM viewer_entries WHERE id = ?');
  const live = db.prepare(
    `SELECT s.id, s.account, i.email FROM sessions s LEFT JOIN identities i ON i.actor = s.account
     WHERE s.role = 'viewer' AND s.expires_at > ? ORDER BY s.id`,
  );
  const end = db.prepare('DELETE FROM sessions WHERE id = ?');
  const start = db.prepare(
    'INSERT INTO sessions (id, token_hash, created_at, expires_at, account, role, browser, address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const upsert = db.prepare(
    `INSERT INTO identities (actor, issuer, subject, name, email, signed_in_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (actor) DO UPDATE SET name = coalesce(excluded.name, name),
       email = coalesce(excluded.email, email), signed_in_at = excluded.signed_in_at`,
  );
  const one = db.prepare(`SELECT ${identityColumns} FROM identities WHERE actor = ?`);
  const all = db.prepare(`SELECT ${identityColumns} FROM identities ORDER BY signed_in_at DESC, actor`);

  const entries = () => list.all() as unknown as ViewerEntry[];
  const liveSessions = (now: string) => live.all(now) as unknown as ViewerSession[];

  return {
    entries: async () => entries(),
    add: async (entry, limit) =>
      transaction(db, () => {
        if ((count.get() as { n: number }).n >= limit) return 'full';
        try {
          insert.run(entry.id, entry.kind, entry.value, entry.createdAt, entry.createdBy);
        } catch (error) {
          if (isUnique(error)) return 'exists';
          throw error;
        }
        return 'added';
      }),
    remove: async (id, now) =>
      transaction(db, () => {
        if (drop.run(id).changes === 0) return undefined;
        const remaining = entries();
        // A session whose identity has no email cannot be admitted by any entry.
        const ending = liveSessions(now).filter((s) => !s.email || !admits(remaining, s.email));
        for (const session of ending) end.run(session.id);
        return { sessionsEnded: ending.length };
      }),
    remember: async (i) => void upsert.run(i.actor, i.issuer, i.subject, i.name, i.email, i.signedInAt),
    identity: async (actor) => one.get(actor) as Identity | undefined,
    viewers: async () => all.all() as unknown as Identity[],
    liveSessions: async (now) => liveSessions(now),
    startSession: async (s, email) =>
      transaction(db, () => {
        if (!admits(entries(), email)) return false;
        start.run(s.id, s.tokenHash, s.createdAt, s.expiresAt, s.account, s.role, s.browser, s.address);
        return true;
      }),
  };
}
