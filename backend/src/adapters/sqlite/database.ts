import { DatabaseSync } from 'node:sqlite';
import { migrations, schemaVersion } from './migrations.js';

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

/** Applies every missing step, each in its own transaction. Refuses a newer database. */
export function migrate(db: DatabaseSync): { from: number; to: number } {
  const from = userVersion(db);
  if (from > schemaVersion)
    throw new Error(`schema_newer: database is at ${from}, this release knows ${schemaVersion}`);
  for (let step = from; step < schemaVersion; step++) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(migrations[step] ?? '');
      db.exec(`PRAGMA user_version = ${step + 1}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  return { from, to: schemaVersion };
}
