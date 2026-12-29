/* The installation's schema in PostgreSQL: creating it, reading its version and migrating it. */
import type pg from 'pg';
import { olderSchema } from '../sqlite/migrations.js';
import { baseVersion, createSchema, laterSteps, schemaVersion } from './migrations.js';
import { one, type Sql } from './sql.js';

export type SchemaState = { kind: 'current' } | { kind: 'behind'; found: number } | { kind: 'newer'; found: number };

const migrationTable = `CREATE TABLE IF NOT EXISTS beetle_design_migrations (
  version integer PRIMARY KEY,
  applied_at text NOT NULL
)`;

/** A session-scoped advisory lock per schema, so two backends starting at once migrate in turn. */
const migrationLock = 'SELECT pg_advisory_lock(1111770440, hashtext(current_schema()))';
const migrationUnlock = 'SELECT pg_advisory_unlock(1111770440, hashtext(current_schema()))';

/** The last step applied; 0 for a schema without the migrations table. */
async function versionOf(sql: Sql): Promise<number> {
  const table = await one<{ found: string | null }>(sql, "SELECT to_regclass('beetle_design_migrations') AS found");
  if (!table?.found) return 0;
  const row = await one<{ version: number | null }>(
    sql,
    'SELECT max(version) AS version FROM beetle_design_migrations',
  );
  return row?.version ?? 0;
}

export async function schemaState(sql: Sql): Promise<SchemaState> {
  const found = await versionOf(sql);
  if (found === schemaVersion) return { kind: 'current' };
  return found > schemaVersion ? { kind: 'newer', found } : { kind: 'behind', found };
}

/** Creates the schema when it does not exist yet; an existing one needs no CREATE privilege. */
async function ensureSchema(sql: Sql, schema: string): Promise<void> {
  const exists = await one(sql, 'SELECT 1 FROM pg_namespace WHERE nspname = $1', [schema]);
  if (!exists) await sql.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
}

const record = (client: pg.PoolClient, version: number) =>
  client.query('INSERT INTO beetle_design_migrations (version, applied_at) VALUES ($1, $2)', [
    version,
    new Date().toISOString(),
  ]);

/** A new schema's tables, with a row for every version up to the one they are. */
async function create(client: pg.PoolClient): Promise<void> {
  await client.query(migrationTable);
  await client.query(createSchema);
  for (let version = 1; version <= baseVersion; version++) await record(client, version);
}

/** The new tables if there are none, then every missing step, each with its row, in one transaction. */
async function apply(client: pg.PoolClient, from: number): Promise<void> {
  if (from === schemaVersion) return;
  await client.query('BEGIN');
  try {
    if (from === 0) await create(client);
    let version = Math.max(from, baseVersion);
    for (const step of laterSteps.slice(version - baseVersion)) {
      await client.query(step);
      await record(client, ++version);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

/** Creates or migrates the schema under the advisory lock, in one transaction, so a failure leaves
    the schema the previous release knows. Refuses a schema older than `baseVersion` or newer than
    this release before changing anything, and leaves a current one alone. No step may use a
    statement that cannot run in a transaction (`CREATE INDEX CONCURRENTLY`): a release that ever
    needs one documents it. */
export async function migrate(pool: pg.Pool, schema: string): Promise<{ from: number; to: number }> {
  const client = await pool.connect();
  try {
    await ensureSchema(client, schema);
    await client.query(migrationLock);
    try {
      const from = await versionOf(client);
      const to = schemaVersion;
      if (from > to) throw new Error(`schema_newer: database is at ${from}, this release knows ${to}`);
      if (from > 0 && from < baseVersion) throw new Error(olderSchema(from));
      await apply(client, from);
      return { from, to };
    } finally {
      await client.query(migrationUnlock);
    }
  } finally {
    client.release();
  }
}
