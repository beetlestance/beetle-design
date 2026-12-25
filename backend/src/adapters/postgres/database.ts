/* The installation's schema in PostgreSQL: creating it, reading its version and migrating it. */
import type pg from 'pg';
import { newInstallation } from '../sqlite/migrations.js';
import { migrations, schemaVersion } from './migrations.js';
import type { Step } from './organisations-step.js';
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

/** A step is SQL, or SQL around a conversion that SQL alone cannot say. */
async function applyStep(client: pg.PoolClient, step: Step): Promise<void> {
  if (typeof step === 'string') return void (await client.query(step));
  await client.query(step.before);
  await step.convert(client);
  await client.query(step.after);
}

/** Every missing step and its rows in `beetle_design_migrations`, in one transaction. */
async function applySteps(client: pg.PoolClient, from: number, steps: readonly Step[]): Promise<void> {
  if (from === steps.length) return;
  await client.query('BEGIN');
  try {
    for (let step = from; step < steps.length; step++) {
      await applyStep(client, steps[step] ?? '');
      await client.query('INSERT INTO beetle_design_migrations (version, applied_at) VALUES ($1, $2)', [
        step + 1,
        new Date().toISOString(),
      ]);
    }
    if (from === 0 && steps.length >= migrations.length) await client.query(newInstallation);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

/** Applies every missing step in one transaction under the advisory lock, so a failure at any step
    leaves the schema the previous release knows. Refuses a newer schema. `steps` is this
    release's list; tests pass a longer one. No step may use a statement that cannot run in a
    transaction (`CREATE INDEX CONCURRENTLY`): a release that ever needs one documents it. */
export async function migrate(
  pool: pg.Pool,
  schema: string,
  steps: readonly Step[] = migrations,
): Promise<{ from: number; to: number }> {
  const client = await pool.connect();
  try {
    await ensureSchema(client, schema);
    await client.query(migrationLock);
    try {
      await client.query(migrationTable);
      const from = await versionOf(client);
      const to = steps.length;
      if (from > to) throw new Error(`schema_newer: database is at ${from}, this release knows ${to}`);
      await applySteps(client, from, steps);
      return { from, to };
    } finally {
      await client.query(migrationUnlock);
    }
  } finally {
    client.release();
  }
}
