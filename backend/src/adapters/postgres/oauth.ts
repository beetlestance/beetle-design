/* MCP sign-in's clients and authorizations in PostgreSQL (step 7), as adapters/sqlite/oauth.ts. */
import type pg from 'pg';
import { oauthLimits, type Authorization, type OAuthClient } from '../../domain/oauth.js';
import { joinPermissions, splitPermissions } from '../../domain/tokens.js';
import type { Write } from '../../ports/access.js';
import type { OAuthStore } from '../../ports/oauth.js';
import { insertAuditEvent } from './access-store.js';
import { changed, one, transaction, type Sql } from './sql.js';

const clientColumns = `id, name, redirect_uris AS "redirectUris", address, created_at AS "createdAt",
  used_until AS "usedUntil"`;
const columns = `id, client_id AS "clientId", redirect_uri AS "redirectUri", state,
  code_challenge AS "codeChallenge", resource, address, created_at AS "createdAt", expires_at AS "expiresAt",
  code_hash AS "codeHash", actor, owner, permissions, token_id AS "tokenId"`;

type ClientRow = Omit<OAuthClient, 'redirectUris'> & { redirectUris: string };
type Row = Omit<Authorization, 'permissions'> & { permissions: string | null };

export async function readAuthorization(
  sql: Sql,
  named: { id: string } | { codeHash: string },
): Promise<Authorization | undefined> {
  const column = 'id' in named ? 'id' : 'code_hash';
  const value = 'id' in named ? named.id : named.codeHash;
  const found = await one<Row>(sql, `SELECT ${columns} FROM oauth_authorizations WHERE ${column} = $1`, [value]);
  return found && { ...found, permissions: found.permissions === null ? null : splitPermissions(found.permissions) };
}

/** The writes of an approval or an exchange; false for any other write. */
export async function applySignIn(sql: Sql, write: Write): Promise<boolean> {
  if ('putAuthorization' in write) {
    const a = write.putAuthorization;
    await sql.query(
      `UPDATE oauth_authorizations SET expires_at = $1, code_hash = $2, actor = $3, owner = $4, permissions = $5,
         token_id = $6 WHERE id = $7`,
      [a.expiresAt, a.codeHash, a.actor, a.owner, a.permissions && joinPermissions(a.permissions), a.tokenId, a.id],
    );
  } else if ('dropAuthorization' in write)
    await sql.query('DELETE FROM oauth_authorizations WHERE id = $1', [write.dropAuthorization]);
  else if ('clientUsed' in write)
    await sql.query("UPDATE oauth_clients SET used_until = GREATEST(COALESCE(used_until, ''), $1) WHERE id = $2", [
      write.clientUsed.until,
      write.clientUsed.id,
    ]);
  else return false;
  return true;
}

/** The address's own oldest clients without a token, past its most; one with a sign-in under
    way is kept longest. */
async function capAddress(sql: Sql, address: string, now: string): Promise<void> {
  await sql.query(
    `DELETE FROM oauth_clients WHERE id IN (SELECT id FROM oauth_clients c
       WHERE used_until IS NULL AND address = $1
       ORDER BY EXISTS (SELECT 1 FROM oauth_authorizations a WHERE a.client_id = c.id AND a.expires_at > $2) DESC,
         created_at DESC, id DESC OFFSET $3)`,
    [address, now, oauthLimits.unusedPerAddress - 1],
  );
}

/** Makes room for one more client; false when every one has a token or a sign-in under way. A
    client that ever received a token is never dropped here. */
async function makeRoom(sql: Sql, address: string, now: string): Promise<boolean> {
  await capAddress(sql, address, now);
  const found = await one<{ n: number | string }>(sql, 'SELECT count(*) AS n FROM oauth_clients');
  if (Number(found?.n) < oauthLimits.clients) return true;
  const dropped = await changed(
    sql,
    `DELETE FROM oauth_clients WHERE id = (SELECT id FROM oauth_clients c WHERE used_until IS NULL
       AND NOT EXISTS (SELECT 1 FROM oauth_authorizations a WHERE a.client_id = c.id AND a.expires_at > $1)
       ORDER BY created_at, id LIMIT 1)`,
    [now],
  );
  return dropped > 0;
}

/** Drops pending authorizations so that one more fits: the address's own first, so one source
    cannot push out another's, then the client's (this address's before others'), then the
    oldest of all. */
async function capPending(sql: Sql, a: Authorization): Promise<void> {
  await sql.query(
    `DELETE FROM oauth_authorizations WHERE id IN (SELECT id FROM oauth_authorizations
       WHERE code_hash IS NULL AND address = $1 ORDER BY created_at DESC, id DESC OFFSET $2)`,
    [a.address, oauthLimits.pendingEach - 1],
  );
  await sql.query(
    `DELETE FROM oauth_authorizations WHERE id IN (SELECT id FROM oauth_authorizations
       WHERE code_hash IS NULL AND client_id = $1
       ORDER BY (address = $2), created_at DESC, id DESC OFFSET $3)`,
    [a.clientId, a.address, oauthLimits.pendingEach - 1],
  );
  await sql.query(
    `DELETE FROM oauth_authorizations WHERE id IN (SELECT id FROM oauth_authorizations WHERE code_hash IS NULL
       ORDER BY created_at DESC, id DESC OFFSET $1)`,
    [oauthLimits.pending - 1],
  );
}

async function addRequest(sql: Sql, a: Authorization): Promise<boolean> {
  if (!(await one(sql, 'SELECT 1 FROM oauth_clients WHERE id = $1', [a.clientId]))) return false;
  await sql.query('DELETE FROM oauth_authorizations WHERE expires_at <= $1', [a.createdAt]);
  await capPending(sql, a);
  await sql.query(
    `INSERT INTO oauth_authorizations (id, client_id, redirect_uri, state, code_challenge, resource, address,
       created_at, expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [a.id, a.clientId, a.redirectUri, a.state, a.codeChallenge, a.resource, a.address, a.createdAt, a.expiresAt],
  );
  return true;
}

export function postgresOAuth(pool: pg.Pool): OAuthStore {
  return {
    register: async (client, audit) =>
      transaction(pool, async (sql) => {
        if (!(await makeRoom(sql, client.address, client.createdAt))) return false;
        await sql.query(
          'INSERT INTO oauth_clients (id, name, redirect_uris, address, created_at) VALUES ($1, $2, $3, $4, $5)',
          [client.id, client.name, JSON.stringify(client.redirectUris), client.address, client.createdAt],
        );
        await insertAuditEvent(sql, audit);
        return true;
      }),
    client: async (id) => {
      const found = await one<ClientRow>(pool, `SELECT ${clientColumns} FROM oauth_clients WHERE id = $1`, [id]);
      return found && { ...found, redirectUris: JSON.parse(found.redirectUris) as string[] };
    },
    addRequest: async (authorization) => transaction(pool, (sql) => addRequest(sql, authorization)),
    request: async (id) => readAuthorization(pool, { id }),
    purge: async (now, unusedSince) =>
      transaction(pool, async (sql) => {
        await sql.query('DELETE FROM oauth_authorizations WHERE expires_at <= $1', [now]);
        await sql.query(
          `DELETE FROM oauth_clients WHERE COALESCE(used_until, created_at) < $1
             AND id NOT IN (SELECT client_id FROM oauth_authorizations)`,
          [unusedSince],
        );
      }),
  };
}
