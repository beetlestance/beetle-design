/* The store atomicity contract (store-atomicity-contract.ts) against SQLite in a temporary folder. */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { migrate, openDatabase } from '../src/adapters/sqlite/database.js';
import { sqliteStores } from '../src/bootstrap/stores.js';
import { storeAtomicityContract, type StoreHarness } from './store-atomicity-contract.js';

const databases = new Map<StoreHarness, DatabaseSync>();

async function open(): Promise<StoreHarness> {
  const dir = mkdtempSync(join(tmpdir(), 'beetle-design-atomic-'));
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

storeAtomicityContract(open, close);
