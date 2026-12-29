import { DatabaseSync } from 'node:sqlite';
import { baseVersion, createSchema, laterSteps, olderSchema, schemaVersion } from './migrations.js';

export type SchemaState = { kind: 'current' } | { kind: 'behind'; found: number } | { kind: 'newer'; found: number };

/** Opens the installation database with the storage pragmas Beetle Lab uses. The journal mode is
    written into the file, so one that `migrate` will refuse keeps its own. */
export function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 100;');
  const found = userVersion(db);
  if (found === 0 || (found >= baseVersion && found <= schemaVersion)) db.exec('PRAGMA journal_mode = WAL');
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

/** Creates a new database's tables, then applies every missing step, in one transaction, so a failure
    leaves the schema the previous release knows. Refuses a database older than `baseVersion` or
    newer than this release before changing anything, and leaves a current one alone. No step may
    use a statement that cannot run in a transaction (`VACUUM`, `PRAGMA journal_mode` or
    `foreign_keys`): a release that ever needs one documents it. */
export function migrate(db: DatabaseSync): { from: number; to: number } {
  const from = userVersion(db);
  const to = schemaVersion;
  if (from > to) throw new Error(`schema_newer: database is at ${from}, this release knows ${to}`);
  if (from > 0 && from < baseVersion) throw new Error(olderSchema(from));
  if (from === to) return { from, to };
  db.exec('BEGIN IMMEDIATE');
  try {
    if (from === 0) db.exec(createSchema);
    for (const step of laterSteps.slice(Math.max(from - baseVersion, 0))) db.exec(step);
    db.exec(`PRAGMA user_version = ${to}`);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return { from, to };
}
