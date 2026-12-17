/* Startup preparation (decision 020): runs in the backend before it listens. Creates the data
   folders, migrates the database forward and installs the sample project unless
   BEETLE_DESIGN_SAMPLE=off. Safe on every start; a refused sample is a warning, not a failure. */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { openDatabase, migrate } from '../adapters/sqlite/database.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { Config } from './config.js';
import { describeSample, runSample } from './sample.js';

export interface PrepareLog {
  info(line: string): void;
  warn(line: string): void;
}

type PrepareConfig = Pick<Config, 'dataDir' | 'databasePath' | 'sample' | 'sampleDir'> & { blobs?: BlobStore };

/** Opens the migrated database. Throws `schema_newer` when the database is from a newer release. */
export async function prepare(config: PrepareConfig, log: PrepareLog = console): Promise<DatabaseSync> {
  for (const folder of ['backend', 'blobs', 'staging'])
    await mkdir(join(config.dataDir, folder), { recursive: true, mode: 0o700 });
  const db = openDatabase(config.databasePath);
  try {
    const { from, to } = migrate(db);
    log.info(from === to ? `Database is current at schema ${to}.` : `Database migrated from schema ${from} to ${to}.`);
    if (!config.sample) log.info('Sample project is off (BEETLE_DESIGN_SAMPLE=off).');
    else {
      const { line, warning } = describeSample(
        await runSample({
          db,
          dataDir: config.dataDir,
          sampleDir: config.sampleDir,
          ...(config.blobs && { blobs: config.blobs }),
        }),
      );
      (warning ? log.warn : log.info)(line);
    }
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
