/* The offline import of an installation's SQLite database into an empty PostgreSQL schema. Reads
   the SQLite file only. Everything is copied in one transaction holding the write lock, checked
   (row counts per table, every review's version, every upload's revision) and only then
   committed: a refusal or any failure leaves the PostgreSQL schema as empty as it was. */
import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import type pg from 'pg';
import { tables } from './migrations.js';
import { one, rows, transaction, type Sql } from './sql.js';

export type Table = (typeof tables)[number];

export interface ImportResult {
  rows: { table: Table; count: number }[];
  reviews: number;
}

/** Why an import stopped; nothing was written. */
export class ImportRefused extends Error {}

type Row = Record<string, SQLOutputValue>;

const batchRows = 500;

/** The column names of a table, in their declared order. */
function sqliteColumns(db: DatabaseSync, table: Table): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
}

async function postgresColumns(sql: Sql, table: Table): Promise<string[]> {
  const found = await rows<{ name: string }>(
    sql,
    `SELECT column_name AS name FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = $1 ORDER BY column_name`,
    [table],
  );
  return found.map((c) => c.name);
}

/** The same columns on both sides, or the schemas are not the ones this release knows. */
async function columnsOf(db: DatabaseSync, sql: Sql, table: Table): Promise<string[]> {
  const columns = sqliteColumns(db, table);
  const target = await postgresColumns(sql, table);
  if ([...columns].sort().join() !== target.join())
    throw new ImportRefused(`Table ${table} has different columns in SQLite and PostgreSQL; nothing was imported.`);
  return columns;
}

/** A value as PostgreSQL takes it: an upload is linked to its revision afterwards (they name each
    other), and no upload is being checked while the backend is stopped. */
function valueOf(table: Table, column: string, value: SQLOutputValue): unknown {
  if (table === 'uploads' && column === 'revision_id') return null;
  if (table === 'uploads' && column === 'checking') return false;
  return value;
}

async function insertBatch(sql: Sql, table: Table, columns: string[], batch: Row[]): Promise<void> {
  const values: unknown[] = [];
  const tuples = batch.map((row) => {
    const start = values.length;
    for (const column of columns) values.push(valueOf(table, column, row[column] ?? null));
    return `(${columns.map((_, i) => `$${start + i + 1}`).join(', ')})`;
  });
  await sql.query(`INSERT INTO ${table} (${columns.join(', ')}) VALUES ${tuples.join(', ')}`, values);
}

async function copyTable(db: DatabaseSync, sql: Sql, table: Table): Promise<void> {
  const columns = await columnsOf(db, sql, table);
  let batch: Row[] = [];
  for (const row of db.prepare(`SELECT ${columns.join(', ')} FROM ${table}`).iterate() as Iterable<Row>) {
    batch.push(row);
    if (batch.length === batchRows) {
      await insertBatch(sql, table, columns, batch);
      batch = [];
    }
  }
  if (batch.length) await insertBatch(sql, table, columns, batch);
}

async function linkRevisions(db: DatabaseSync, sql: Sql): Promise<void> {
  const links = db.prepare('SELECT id, revision_id AS revision FROM uploads WHERE revision_id IS NOT NULL').all() as {
    id: string;
    revision: string;
  }[];
  await sql.query(
    `UPDATE uploads u SET revision_id = v.revision
     FROM unnest($1::text[], $2::text[]) AS v(id, revision) WHERE u.id = v.id`,
    [links.map((l) => l.id), links.map((l) => l.revision)],
  );
}

const sqliteCount = (db: DatabaseSync, from: string) =>
  Number((db.prepare(`SELECT count(*) AS n FROM ${from}`).get() as { n: number }).n);
const postgresCount = async (sql: Sql, from: string) =>
  (await one<{ n: number }>(sql, `SELECT count(*) AS n FROM ${from}`))?.n ?? 0;

/** The rows a new schema's migration makes, which the SQLite database's own replace. */
const made: readonly Table[] = ['organisations', 'installation_settings'];

async function refuseNonEmpty(sql: Sql): Promise<void> {
  for (const table of tables)
    if (!made.includes(table) && (await postgresCount(sql, table)) > 0)
      throw new ImportRefused(
        `The PostgreSQL schema already has data (table ${table} is not empty); import only into an empty schema.`,
      );
}

/** Row counts, review versions and upload-to-revision links, compared before the commit. */
async function validate(db: DatabaseSync, sql: Sql): Promise<ImportResult> {
  const counted: ImportResult['rows'] = [];
  for (const table of tables) {
    const [source, target] = [sqliteCount(db, table), await postgresCount(sql, table)];
    if (source !== target) throw new Error(`Table ${table} has ${source} rows in SQLite but ${target} were imported.`);
    counted.push({ table, count: target });
  }
  const versions = (list: { project: string; version: number }[]) =>
    list
      .map((r) => `${r.project}:${r.version}`)
      .sort()
      .join('\n');
  const reviews = 'SELECT project_id AS project, version FROM reviews';
  const source = db.prepare(reviews).all() as { project: string; version: number }[];
  if (versions(source) !== versions(await rows(sql, reviews)))
    throw new Error('Review versions differ between SQLite and PostgreSQL after the import.');
  const linked = 'uploads WHERE revision_id IS NOT NULL';
  if (sqliteCount(db, linked) !== (await postgresCount(sql, linked)))
    throw new Error('Uploads linked to their revisions differ between SQLite and PostgreSQL after the import.');
  return { rows: counted, reviews: source.length };
}

/** Copies every table into the migrated, empty schema the pool's search path names. */
export async function importSqlite(db: DatabaseSync, pool: pg.Pool): Promise<ImportResult> {
  return transaction(pool, async (sql) => {
    await refuseNonEmpty(sql);
    for (const table of made) await sql.query(`DELETE FROM ${table}`);
    for (const table of tables) await copyTable(db, sql, table);
    await linkRevisions(db, sql);
    return validate(db, sql);
  });
}
