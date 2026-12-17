/* The installation's OIDC owner in PostgreSQL, as adapters/sqlite/oidc-owner.ts. */
import type pg from 'pg';
import { accountActor, type OidcOwnerStore } from '../sqlite/oidc-owner.js';
import { one, transaction } from './sql.js';

interface OwnerRow {
  issuer: string;
  subject: string;
  name: string | null;
  email: string | null;
}

const matches = 'SELECT 1 FROM oidc_owner WHERE singleton = 1 AND issuer = $1 AND subject = $2';

export function postgresOidcOwner(pool: pg.Pool): OidcOwnerStore {
  const row = () => one<OwnerRow>(pool, 'SELECT issuer, subject, name, email FROM oidc_owner WHERE singleton = 1');
  return {
    // The singleton key makes two concurrent first sign-ins pick only one owner; the claim and the
    // check are one transaction.
    owns: (issuer, subject, eligible) =>
      transaction(pool, async (sql) => {
        if (eligible)
          await sql.query(
            'INSERT INTO oidc_owner (singleton, issuer, subject) VALUES (1, $1, $2) ON CONFLICT (singleton) DO NOTHING',
            [issuer, subject],
          );
        return (await one(sql, matches, [issuer, subject])) !== undefined;
      }),
    owned: async () => (await row()) !== undefined,
    remember: async (issuer, subject, profile) =>
      void (await pool.query(
        `UPDATE oidc_owner SET name = coalesce($1, name), email = coalesce($2, email)
         WHERE singleton = 1 AND issuer = $3 AND subject = $4`,
        [profile.name ?? null, profile.email ?? null, issuer, subject],
      )),
    owner: async () => {
      const found = await row();
      return found && { actor: accountActor(found.issuer, found.subject), name: found.name, email: found.email };
    },
  };
}
