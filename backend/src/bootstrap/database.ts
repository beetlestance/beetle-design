/* Chooses where durable metadata lives: SQLite on the data volume (bootstrap/prepare.ts), or the
   PostgreSQL that BEETLE_DESIGN_POSTGRES_URL names, which must answer before the backend starts. */
import { connectPostgres, describePostgres, type PostgresCheck } from '../adapters/postgres/connection.js';
import { migrate, schemaState } from '../adapters/postgres/database.js';
import { baseVersion } from '../adapters/postgres/migrations.js';
import type { Config } from './config.js';
import { notCurrent } from './not-current.js';
import { afterMigrate, dataFolders, prepare, type PrepareConfig, type PrepareLog } from './prepare.js';
import { postgresStores, sqliteStores, type DataStores } from './stores.js';

type StoresConfig = PrepareConfig & Pick<Config, 'postgres'>;

/** One line for the startup log saying where metadata is kept. */
export function describeDatabase(config: Pick<Config, 'postgres' | 'databasePath'>): string {
  if (!config.postgres) return `Metadata is stored in SQLite at ${config.databasePath}.`;
  return `Metadata is stored in PostgreSQL: ${describePostgres(config.postgres)}.`;
}

/** Connects, migrates the installation's schema, then runs the same steps as SQLite's start. */
async function preparePostgres(config: StoresConfig, log: PrepareLog, check?: PostgresCheck): Promise<DataStores> {
  const settings = config.postgres;
  if (!settings) throw new Error('PostgreSQL is not configured');
  await dataFolders(config.dataDir);
  const pool = await connectPostgres(settings, check);
  try {
    const { from, to } = await migrate(pool, settings.schema);
    log.info(
      from === to
        ? `PostgreSQL schema is current at ${to}.`
        : `PostgreSQL schema migrated from ${from} to ${to}${from === 0 ? ' (a new installation)' : ''}.`,
    );
    const stores = postgresStores(pool);
    const setup = {
      stores,
      dataDir: config.dataDir,
      sampleDir: config.sampleDir,
      sampleDesignDir: config.sampleDesignDir,
      ...(config.blobs && { blobs: config.blobs }),
    };
    await afterMigrate(stores.uploads, setup, config, log);
    return stores;
  } catch (error) {
    await pool.end().catch(() => undefined);
    throw error;
  }
}

/** The migrated stores for this configuration. Throws, naming the setting, the host and an error
    code, when PostgreSQL cannot be reached after a bounded retry, and `schema_newer` for a
    database from a newer release. */
export async function openStores(
  config: StoresConfig,
  log: PrepareLog = console,
  check?: PostgresCheck,
): Promise<DataStores> {
  if (config.postgres) return preparePostgres(config, log, check);
  return sqliteStores(await prepare(config, log));
}

/** Stores for an offline tool: connected, but neither migrated nor prepared. Throws when the
    PostgreSQL schema is not this release's. */
export async function openPostgresAsIs(config: Pick<Config, 'postgres'>): Promise<DataStores> {
  const settings = config.postgres;
  if (!settings) throw new Error('PostgreSQL is not configured');
  const pool = await connectPostgres(settings);
  const state = await schemaState(pool);
  if (state.kind === 'current') return postgresStores(pool);
  await pool.end();
  throw new Error(notCurrent('PostgreSQL schema', state.found, baseVersion));
}
