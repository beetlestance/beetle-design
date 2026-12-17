/* Queries and transactions on the pool. Every transaction that checks stored state before it
   writes first takes this installation's write lock, so write transactions run one at a time, as
   SQLite's BEGIN IMMEDIATE does: a check inside one cannot be invalidated by another before it
   commits. Single statements need no lock. */
import type pg from 'pg';

/** The pool or one of its connections inside a transaction. */
export interface Sql {
  query(text: string, values?: unknown[]): Promise<{ rows: unknown[]; rowCount: number | null }>;
}

export async function rows<R>(sql: Sql, text: string, values: unknown[] = []): Promise<R[]> {
  return (await sql.query(text, values)).rows as R[];
}

export async function one<R>(sql: Sql, text: string, values: unknown[] = []): Promise<R | undefined> {
  return (await rows<R>(sql, text, values))[0];
}

/** How many rows the statement changed. */
export async function changed(sql: Sql, text: string, values: unknown[] = []): Promise<number> {
  return (await sql.query(text, values)).rowCount ?? 0;
}

/** A transaction-scoped advisory lock per schema: two installations in one database never wait on
    each other. The first key is fixed for Beetle Design's write lock. */
const writeLock = 'SELECT pg_advisory_xact_lock(1111770439, hashtext(current_schema()))';

/** Runs `work` in one transaction holding the write lock; any throw rolls everything back. */
export async function transaction<T>(pool: pg.Pool, work: (sql: Sql) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(writeLock);
    const result = await work(client);
    await client.query('COMMIT');
    client.release();
    return result;
  } catch (error) {
    // A connection that cannot even roll back is closed, not returned to the pool.
    await client.query('ROLLBACK').then(
      () => client.release(),
      (broken: unknown) => client.release(broken instanceof Error ? broken : true),
    );
    throw error;
  }
}

/** True for a unique constraint violation (SQLSTATE 23505). */
export const isUnique = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === '23505';
