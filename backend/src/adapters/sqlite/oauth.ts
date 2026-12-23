/* MCP sign-in's clients and authorizations in SQLite (schema 16). Only a code's SHA-256 is
   stored. */
import type { DatabaseSync } from 'node:sqlite';
import { oauthLimits, type Authorization, type OAuthClient } from '../../domain/oauth.js';
import { joinPermissions, splitPermissions } from '../../domain/tokens.js';
import type { Write } from '../../ports/access.js';
import type { OAuthStore } from '../../ports/oauth.js';
import { insertAuditEvent } from './access-store.js';
import { transaction } from './transaction.js';

const clientColumns = 'id, name, redirect_uris AS redirectUris, created_at AS createdAt, used_until AS usedUntil';
const columns = `id, client_id AS clientId, redirect_uri AS redirectUri, state, code_challenge AS codeChallenge,
  resource, created_at AS createdAt, expires_at AS expiresAt, code_hash AS codeHash, actor, owner,
  permissions, token_id AS tokenId`;

type ClientRow = Omit<OAuthClient, 'redirectUris'> & { redirectUris: string };
type Row = Omit<Authorization, 'permissions'> & { permissions: string | null };

const authorizationOf = (row: unknown): Authorization | undefined => {
  if (!row) return undefined;
  const found = row as Row;
  return { ...found, permissions: found.permissions === null ? null : splitPermissions(found.permissions) };
};

export function readAuthorization(db: DatabaseSync, named: { id: string } | { codeHash: string }) {
  const column = 'id' in named ? 'id' : 'code_hash';
  const value = 'id' in named ? named.id : named.codeHash;
  return authorizationOf(db.prepare(`SELECT ${columns} FROM oauth_authorizations WHERE ${column} = ?`).get(value));
}

/** The writes of an approval or an exchange; false for any other write. */
export function applySignIn(db: DatabaseSync, write: Write): boolean {
  if ('putAuthorization' in write) {
    const a = write.putAuthorization;
    db.prepare(
      `UPDATE oauth_authorizations SET expires_at = ?, code_hash = ?, actor = ?, owner = ?, permissions = ?,
         token_id = ? WHERE id = ?`,
    ).run(a.expiresAt, a.codeHash, a.actor, a.owner, a.permissions && joinPermissions(a.permissions), a.tokenId, a.id);
  } else if ('dropAuthorization' in write)
    db.prepare('DELETE FROM oauth_authorizations WHERE id = ?').run(write.dropAuthorization);
  else if ('clientUsed' in write)
    db.prepare("UPDATE oauth_clients SET used_until = max(coalesce(used_until, ''), ?) WHERE id = ?").run(
      write.clientUsed.until,
      write.clientUsed.id,
    );
  else return false;
  return true;
}

/** Makes room for one more client; false when every one has a token or a sign-in under way. */
function makeRoom(db: DatabaseSync, now: string): boolean {
  const { n } = db.prepare('SELECT count(*) AS n FROM oauth_clients').get() as { n: number };
  if (Number(n) < oauthLimits.clients) return true;
  const dropped = db
    .prepare(
      `DELETE FROM oauth_clients WHERE id = (SELECT id FROM oauth_clients c WHERE used_until IS NULL
         AND NOT EXISTS (SELECT 1 FROM oauth_authorizations a WHERE a.client_id = c.id AND a.expires_at > ?)
         ORDER BY created_at, id LIMIT 1)`,
    )
    .run(now);
  return Number(dropped.changes) > 0;
}

function addRequest(db: DatabaseSync, a: Authorization): boolean {
  if (!db.prepare('SELECT 1 FROM oauth_clients WHERE id = ?').get(a.clientId)) return false;
  db.prepare('DELETE FROM oauth_authorizations WHERE expires_at <= ?').run(a.createdAt);
  db.prepare(
    `DELETE FROM oauth_authorizations WHERE id IN (SELECT id FROM oauth_authorizations WHERE code_hash IS NULL
       ORDER BY created_at DESC, id DESC LIMIT -1 OFFSET ?)`,
  ).run(oauthLimits.pending - 1);
  db.prepare(
    `INSERT INTO oauth_authorizations (id, client_id, redirect_uri, state, code_challenge, resource,
       created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(a.id, a.clientId, a.redirectUri, a.state, a.codeChallenge, a.resource, a.createdAt, a.expiresAt);
  return true;
}

export function sqliteOAuth(db: DatabaseSync): OAuthStore {
  return {
    register: async (client, audit) =>
      transaction(db, () => {
        if (!makeRoom(db, client.createdAt)) return false;
        db.prepare('INSERT INTO oauth_clients (id, name, redirect_uris, created_at) VALUES (?, ?, ?, ?)').run(
          client.id,
          client.name,
          JSON.stringify(client.redirectUris),
          client.createdAt,
        );
        insertAuditEvent(db, audit);
        return true;
      }),
    client: async (id) => {
      const found = db.prepare(`SELECT ${clientColumns} FROM oauth_clients WHERE id = ?`).get(id) as
        ClientRow | undefined;
      return found && { ...found, redirectUris: JSON.parse(found.redirectUris) as string[] };
    },
    addRequest: async (authorization) => transaction(db, () => addRequest(db, authorization)),
    request: async (id) => readAuthorization(db, { id }),
    purge: async (now, unusedSince) =>
      transaction(db, () => {
        db.prepare('DELETE FROM oauth_authorizations WHERE expires_at <= ?').run(now);
        db.prepare(
          `DELETE FROM oauth_clients WHERE coalesce(used_until, created_at) < ?
             AND id NOT IN (SELECT client_id FROM oauth_authorizations)`,
        ).run(unusedSince);
      }),
  };
}
