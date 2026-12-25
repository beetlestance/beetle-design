/* Service accounts and seen machines in PostgreSQL (step 6; organisations 12), as adapters/sqlite/machines.ts. */
import type pg from 'pg';
import type { ProjectRef } from '../../domain/access.js';
import { machineLimits, type SeenMachine, type ServiceAccount } from '../../domain/machines.js';
import type { MachineStore } from '../../ports/machines.js';
import {
  joinMachinePermissions,
  joinOrganisations,
  splitMachinePermissions,
  splitOrganisations,
} from '../machine-rows.js';
import { one, rows, transaction, type Sql } from './sql.js';

const columns = `id, issuer, subject, client_id AS "clientId", name, permissions, organisations, disabled,
  created_at AS "createdAt",
  last_used_at AS "lastUsedAt", deleted_at AS "deletedAt"`;

type Row = Omit<ServiceAccount, 'permissions' | 'organisations' | 'disabled'> & {
  permissions: string;
  organisations: string | null;
  disabled: number;
};

const accountOf = (row: Row): ServiceAccount => ({
  ...row,
  permissions: splitMachinePermissions(row.permissions),
  organisations: splitOrganisations(row.organisations),
  disabled: row.disabled === 1,
});

export async function liveAccounts(sql: Sql): Promise<ServiceAccount[]> {
  const found = await rows<Row>(
    sql,
    `SELECT ${columns} FROM service_accounts WHERE deleted_at IS NULL ORDER BY created_at DESC, id DESC`,
  );
  return found.map(accountOf);
}

/** Stores an account as given, keeping only so many deleted ones. */
export async function putAccount(sql: Sql, account: ServiceAccount): Promise<void> {
  await sql.query(
    `INSERT INTO service_accounts
     (id, issuer, subject, client_id, name, permissions, organisations, disabled, created_at, last_used_at,
      deleted_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (id) DO UPDATE SET client_id = excluded.client_id, name = excluded.name,
       permissions = excluded.permissions, organisations = excluded.organisations, disabled = excluded.disabled, deleted_at = excluded.deleted_at`,
    [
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
    ],
  );
  if (account.deletedAt === null) return;
  await sql.query(
    `DELETE FROM service_accounts WHERE id IN
     (SELECT id FROM service_accounts WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC, id OFFSET $1)`,
    [machineLimits.deleted],
  );
}

export const forgetSeen = async (sql: Sql, issuer: string, subject: string): Promise<void> =>
  void (await sql.query('DELETE FROM seen_machines WHERE issuer = $1 AND subject = $2', [issuer, subject]));

async function saw(sql: Sql, machine: Parameters<MachineStore['saw']>[0], keepSince: string): Promise<void> {
  await sql.query(
    `INSERT INTO seen_machines (issuer, subject, client_id, refused, first_seen_at, last_seen_at)
     VALUES ($1, $2, $3, 1, $4, $4)
     ON CONFLICT (issuer, subject) DO UPDATE SET client_id = excluded.client_id,
       refused = seen_machines.refused + 1, last_seen_at = excluded.last_seen_at`,
    [machine.issuer, machine.subject, machine.clientId, machine.lastSeenAt],
  );
  await sql.query('DELETE FROM seen_machines WHERE last_seen_at < $1', [keepSince]);
  await sql.query(
    `DELETE FROM seen_machines WHERE (issuer, subject) IN
     (SELECT issuer, subject FROM seen_machines ORDER BY last_seen_at DESC, issuer, subject OFFSET $1)`,
    [machineLimits.seen],
  );
}

export function postgresMachines(pool: pg.Pool): MachineStore {
  return {
    find: async (issuer, subject) => {
      const found = await one<Row>(
        pool,
        `SELECT ${columns} FROM service_accounts WHERE issuer = $1 AND subject = $2 AND deleted_at IS NULL`,
        [issuer, subject],
      );
      return found && accountOf(found);
    },
    accounts: () => liveAccounts(pool),
    named: async (ids) =>
      rows<{ id: string; name: string }>(pool, 'SELECT id, name FROM service_accounts WHERE id = ANY($1)', [ids]),
    personIssuers: async (subject) =>
      (await rows<{ issuer: string }>(pool, 'SELECT issuer FROM users WHERE subject = $1', [subject])).map(
        (row) => row.issuer,
      ),
    projects: () =>
      rows<ProjectRef>(pool, 'SELECT id, name, organisation_id AS organisation FROM projects ORDER BY id'),
    used: async (id, at) =>
      void (await pool.query('UPDATE service_accounts SET last_used_at = $1 WHERE id = $2', [at, id])),
    // One writer at a time (the transaction holds the installation's lock), so pruning is exact.
    saw: (machine, keepSince) => transaction(pool, (sql) => saw(sql, machine, keepSince)),
    seen: (since) =>
      rows<SeenMachine>(
        pool,
        `SELECT issuer, subject, client_id AS "clientId", refused, first_seen_at AS "firstSeenAt",
           last_seen_at AS "lastSeenAt" FROM seen_machines WHERE last_seen_at >= $1
         ORDER BY last_seen_at DESC, issuer, subject LIMIT $2`,
        [since, machineLimits.seen],
      ),
  };
}
