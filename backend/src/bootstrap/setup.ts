/* Setup entry (the compose `setup` service): prepares the data folders and migrates the
   database forward. Safe to run again: it applies only missing steps. */
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { readConfig } from './config.js';
import { openDatabase, migrate } from '../adapters/sqlite/database.js';

const config = readConfig(process.env);
await mkdir(dirname(config.databasePath), { recursive: true, mode: 0o700 });
const db = openDatabase(config.databasePath);
try {
  const { from, to } = migrate(db);
  console.log(from === to ? `Database is current at schema ${to}.` : `Database migrated from schema ${from} to ${to}.`);
} finally {
  db.close();
}
