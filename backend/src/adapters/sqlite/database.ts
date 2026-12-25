import { DatabaseSync } from 'node:sqlite';
import { accountActor } from '../actor-id.js';
import { migrations, newInstallation, schemaVersion } from './migrations.js';
import type { Step } from './organisations-step.js';

export type SchemaState = { kind: 'current' } | { kind: 'behind'; found: number } | { kind: 'newer'; found: number };

/** Opens the installation database with the storage pragmas Beetle Lab uses. */
export function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 100;');
  return db;
}

function userVersion(db: DatabaseSync): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number } | undefined;
  return row?.user_version ?? 0;
}

export function schemaState(db: DatabaseSync): SchemaState {
  const found = userVersion(db);
  if (found === schemaVersion) return { kind: 'current' };
  return found > schemaVersion ? { kind: 'newer', found } : { kind: 'behind', found };
}

/** A step is SQL, or SQL around a conversion that SQL alone cannot say. */
function apply(db: DatabaseSync, step: Step): void {
  if (typeof step === 'string') return db.exec(step);
  db.exec(step.before);
  step.convert(db);
  db.exec(step.after);
}

/** Applies every missing step in one transaction, so a failure at any step leaves the schema the
    previous release knows. Refuses a newer database. `steps` is this release's list; tests pass
    a longer one. No step may use a statement that cannot run in a transaction (`VACUUM`,
    `PRAGMA journal_mode` or `foreign_keys`): a release that ever needs one documents it. */
export function migrate(db: DatabaseSync, steps: readonly Step[] = migrations): { from: number; to: number } {
  const from = userVersion(db);
  const to = steps.length;
  if (from > to) throw new Error(`schema_newer: database is at ${from}, this release knows ${to}`);
  if (from === to) return { from, to };
  // Step 13 names the owner's actor, a hash SQLite has no function for.
  db.function('beetle_actor', (issuer, subject) => accountActor(String(issuer), String(subject)));
  db.exec('BEGIN IMMEDIATE');
  try {
    for (let step = from; step < to; step++) apply(db, steps[step] ?? '');
    if (from === 0 && to >= migrations.length) db.exec(newInstallation);
    db.exec(`PRAGMA user_version = ${to}`);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return { from, to };
}
