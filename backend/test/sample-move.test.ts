/* The sample move contract (sample-move-contract.ts) against SQLite in a temporary folder. */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { migrate, openDatabase } from '../src/adapters/sqlite/database.js';
import { sqliteStores } from '../src/bootstrap/stores.js';
import { sampleMoveContract } from './sample-move-contract.js';
import type { StoreHarness } from './store-atomicity-contract.js';

const databases = new Map<StoreHarness, DatabaseSync>();

async function open(): Promise<StoreHarness> {
  const dir = mkdtempSync(join(tmpdir(), 'beetle-design-move-'));
  for (const folder of ['backend', 'blobs', 'staging']) mkdirSync(join(dir, folder));
  const db = openDatabase(join(dir, 'backend', 'design.sqlite'));
  migrate(db);
  const harness: StoreHarness = {
    dir,
    stores: sqliteStores(db),
    exec: async (sql, values = []) => void db.prepare(sql).run(...(values as SQLInputValue[])),
    count: async (sql) => Number((db.prepare(sql).get() as { n: number }).n),
  };
  databases.set(harness, db);
  return harness;
}

async function close(harness: StoreHarness): Promise<void> {
  databases.get(harness)?.close();
  databases.delete(harness);
  rmSync(harness.dir, { recursive: true, force: true });
}

// Deleting the old project row is the move's last statement: failing it undoes every one before.
const failMove = (h: StoreHarness) =>
  h.exec(
    "CREATE TRIGGER fail_move BEFORE DELETE ON projects WHEN old.id = 'sample' BEGIN SELECT RAISE(ABORT, 'synthetic failure'); END",
  );

sampleMoveContract(open, close, failMove);
