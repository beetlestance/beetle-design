/* Service accounts and seen machines in SQLite (schema 15; organisations 21). */
import type { DatabaseSync } from 'node:sqlite';
import type { ProjectRef } from '../../domain/access.js';
import { machineLimits, type SeenMachine, type ServiceAccount } from '../../domain/machines.js';
import type { MachineStore } from '../../ports/machines.js';
import {
  joinMachinePermissions,
  joinOrganisations,
  splitMachinePermissions,
  splitOrganisations,
} from '../machine-rows.js';
import { transaction } from './transaction.js';

const columns = `id, issuer, subject, client_id AS clientId, name, permissions, organisations, disabled,
  created_at AS createdAt,
  last_used_at AS lastUsedAt, deleted_at AS deletedAt`;

type Row = Omit<ServiceAccount, 'permissions' | 'organisations' | 'disabled'> & {
  permissions: string;
  organisations: string | null;
  disabled: number;
};

const accountOf = (row: unknown): ServiceAccount => {
  const found = row as Row;
  return {
    ...found,
    permissions: splitMachinePermissions(found.permissions),
    organisations: splitOrganisations(found.organisations),
    disabled: found.disabled === 1,
  };
};

export const liveAccounts = (db: DatabaseSync): ServiceAccount[] =>
  db
    .prepare(`SELECT ${columns} FROM service_accounts WHERE deleted_at IS NULL ORDER BY created_at DESC, id DESC`)
    .all()
    .map(accountOf);

/** Stores an account as given, keeping only so many deleted ones. */
export function putAccount(db: DatabaseSync, account: ServiceAccount): void {
  db.prepare(
    `INSERT INTO service_accounts
     (id, issuer, subject, client_id, name, permissions, organisations, disabled, created_at, last_used_at,
      deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET client_id = excluded.client_id, name = excluded.name,
       permissions = excluded.permissions, organisations = excluded.organisations, disabled = excluded.disabled, deleted_at = excluded.deleted_at`,
  ).run(
    account.id,
    account.issuer,
    account.subject,
    account.clientId,
    account.name,
    joinMachinePermissions(account.permissions),
    joinOrganisations(account.organisations),
    Number(account.disabled),
    account.createdAt,
    account.lastUsedAt,
    account.deletedAt,
  );
  if (account.deletedAt === null) return;
  db.prepare(
    `DELETE FROM service_accounts WHERE id IN
     (SELECT id FROM service_accounts WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC, id LIMIT -1 OFFSET ?)`,
  ).run(machineLimits.deleted);
}

export const forgetSeen = (db: DatabaseSync, issuer: string, subject: string): void =>
  void db.prepare('DELETE FROM seen_machines WHERE issuer = ? AND subject = ?').run(issuer, subject);

export function sqliteMachines(db: DatabaseSync): MachineStore {
  const find = db.prepare(
    `SELECT ${columns} FROM service_accounts WHERE issuer = ? AND subject = ? AND deleted_at IS NULL`,
  );
  const named = db.prepare('SELECT id, name FROM service_accounts WHERE id = ?');
  const people = db.prepare('SELECT issuer FROM users WHERE subject = ?');
  const projects = db.prepare('SELECT id, name, organisation_id AS organisation FROM projects ORDER BY id');
  const used = db.prepare('UPDATE service_accounts SET last_used_at = ? WHERE id = ?');
  const saw = db.prepare(
    `INSERT INTO seen_machines (issuer, subject, client_id, refused, first_seen_at, last_seen_at)
     VALUES (?, ?, ?, 1, ?, ?)
     ON CONFLICT (issuer, subject) DO UPDATE SET client_id = excluded.client_id, refused = refused + 1,
       last_seen_at = excluded.last_seen_at`,
  );
  const stale = db.prepare('DELETE FROM seen_machines WHERE last_seen_at < ?');
  const over = db.prepare(
    `DELETE FROM seen_machines WHERE (issuer, subject) IN
     (SELECT issuer, subject FROM seen_machines ORDER BY last_seen_at DESC, issuer, subject LIMIT -1 OFFSET ?)`,
  );
  const list = db.prepare(
    `SELECT issuer, subject, client_id AS clientId, refused, first_seen_at AS firstSeenAt,
       last_seen_at AS lastSeenAt FROM seen_machines WHERE last_seen_at >= ?
     ORDER BY last_seen_at DESC, issuer, subject LIMIT ?`,
  );
  return {
    find: async (issuer, subject) => {
      const found = find.get(issuer, subject);
      return found ? accountOf(found) : undefined;
    },
    accounts: async () => liveAccounts(db),
    named: async (ids) => ids.flatMap((id) => named.all(id) as unknown as { id: string; name: string }[]),
    personIssuers: async (subject) => (people.all(subject) as unknown as { issuer: string }[]).map((r) => r.issuer),
    projects: async () => projects.all() as unknown as ProjectRef[],
    used: async (id, at) => void used.run(at, id),
    saw: async ({ issuer, subject, clientId, lastSeenAt }, keepSince) =>
      transaction(db, () => {
        saw.run(issuer, subject, clientId, lastSeenAt, lastSeenAt);
        stale.run(keepSince);
        over.run(machineLimits.seen);
      }),
    seen: async (since) => list.all(since, machineLimits.seen) as unknown as SeenMachine[],
  };
}
