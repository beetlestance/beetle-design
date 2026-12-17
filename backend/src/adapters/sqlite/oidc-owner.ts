import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { OwnerRef } from '../../domain/people.js';
import { transaction } from './transaction.js';

/** A provider account's actor id: `user:` and 16 hex digits of the SHA-256 of issuer and subject. */
export const accountActor = (issuer: string, subject: string): string =>
  `user:${createHash('sha256').update(`${issuer}\n${subject}`, 'utf8').digest('hex').slice(0, 16)}`;

/** The owner as the Installation page shows it. */
export interface OwnerProfile extends OwnerRef {
  email: string | null;
}

/** What a sign-in says about the owner, already cleaned (domain/people.ts). */
export interface ProfileUpdate {
  name: string | undefined;
  email: string | undefined;
}

interface OwnerRow {
  issuer: string;
  subject: string;
  name: string | null;
  email: string | null;
}

/** The installation's owner: the first verified OIDC account, bound for good. */
export interface OidcOwnerStore {
  /** Whether this account owns the installation, claiming it first when `eligible` and unowned. */
  owns(issuer: string, subject: string, eligible: boolean): Promise<boolean>;
  /** Whether the first sign-in has chosen an owner yet. */
  owned(): Promise<boolean>;
  remember(issuer: string, subject: string, profile: ProfileUpdate): Promise<void>;
  owner(): Promise<OwnerProfile | undefined>;
}

export function sqliteOidcOwner(db: DatabaseSync): OidcOwnerStore {
  const claim = db.prepare(
    'INSERT INTO oidc_owner (singleton, issuer, subject) VALUES (1, ?, ?) ON CONFLICT (singleton) DO NOTHING',
  );
  const matches = db.prepare('SELECT 1 FROM oidc_owner WHERE singleton = 1 AND issuer = ? AND subject = ?');
  const row = db.prepare('SELECT issuer, subject, name, email FROM oidc_owner WHERE singleton = 1');
  const update = db.prepare(
    'UPDATE oidc_owner SET name = coalesce(?, name), email = coalesce(?, email) WHERE singleton = 1 AND issuer = ? AND subject = ?',
  );
  return {
    async owns(issuer: string, subject: string, eligible: boolean): Promise<boolean> {
      // The singleton constraint makes two concurrent first sign-ins pick only one owner; the
      // claim and the check are one transaction.
      return transaction(db, () => {
        if (eligible) claim.run(issuer, subject);
        return matches.get(issuer, subject) !== undefined;
      });
    },
    /** Whether the first sign-in has chosen an owner yet. */
    owned: async (): Promise<boolean> => row.get() !== undefined,
    /** Keeps the owner's name and email as the provider last said; a claim left out keeps its value. */
    async remember(issuer: string, subject: string, profile: ProfileUpdate): Promise<void> {
      update.run(profile.name ?? null, profile.email ?? null, issuer, subject);
    },
    /** The provider account that owns the installation, if one does. */
    async owner(): Promise<OwnerProfile | undefined> {
      const found = row.get() as OwnerRow | undefined;
      return found && { actor: accountActor(found.issuer, found.subject), name: found.name, email: found.email };
    },
  };
}
