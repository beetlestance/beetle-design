/* Import tool entry (`node /app/import-sqlite.js` in the backend image): copies the installation's
   SQLite database into the empty PostgreSQL schema that BEETLE_DESIGN_POSTGRES_URL and
   BEETLE_DESIGN_POSTGRES_SCHEMA name, in one transaction, and checks it before committing. Run it
   with the backend stopped. The SQLite file is opened read-only and never changed or deleted: it
   is the way back. Exits 0 when imported, 1 when refused or failed (nothing was written), 2 for a
   configuration problem. */
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { connectPostgres, describePostgres } from '../adapters/postgres/connection.js';
import { migrate } from '../adapters/postgres/database.js';
import { importSqlite } from '../adapters/postgres/import-sqlite.js';
import { schemaState } from '../adapters/sqlite/database.js';
import { loadConfig } from './config.js';

const fail = (line: string, code: number): never => {
  console.error(line);
  process.exit(code);
};

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

const config = loadConfig(process.env);
const settings =
  config.postgres ?? fail('Set BEETLE_DESIGN_POSTGRES_URL to the PostgreSQL database to import into.', 2);
if (!existsSync(config.databasePath)) fail(`No database at ${config.databasePath}; nothing to import.`, 2);
const db = new DatabaseSync(config.databasePath, { readOnly: true });
const state = schemaState(db);
if (state.kind !== 'current')
  fail(
    `The SQLite database is at schema ${state.found}, not this release's; start this release's backend once first.`,
    2,
  );

const pool = await connectPostgres(settings).catch((error: unknown) => fail(message(error), 1));
console.log(`Importing ${config.databasePath} into ${describePostgres(settings)}.`);
try {
  const { from, to } = await migrate(pool, settings.schema);
  if (from !== to) console.log(`PostgreSQL schema migrated from ${from} to ${to}.`);
  const result = await importSqlite(db, pool);
  for (const { table, count } of result.rows) console.log(`${table}: ${count} rows`);
  const total = result.rows.reduce((sum, r) => sum + r.count, 0);
  console.log(`Imported ${total} rows; row counts, ${result.reviews} review versions and revision links match.`);
  console.log(`The SQLite file is unchanged; keep it, with a backup, until the installation has been checked.`);
} catch (error) {
  console.error(`Nothing was imported: ${message(error)}`);
  process.exitCode = 1;
} finally {
  db.close();
  await pool.end();
}
