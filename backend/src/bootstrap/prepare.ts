/* Startup preparation (decision 020): runs in the backend before it listens. Creates the data
   folders, migrates the database forward, moves the sample to `_sample` once and installs the
   sample project unless BEETLE_DESIGN_SAMPLE=off. Safe on every start; a refused sample is a warning, not a failure. */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { openDatabase, migrate } from '../adapters/sqlite/database.js';
import { sqliteUploadStore } from '../adapters/sqlite/upload-store.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { UploadStore } from '../ports/upload-store.js';
import type { Config } from './config.js';
import {
  describeMove,
  describeSample,
  describeSampleDesign,
  runMove,
  runSample,
  runSampleDesign,
  type SampleSetup,
} from './sample.js';

export interface PrepareLog {
  info(line: string): void;
  warn(line: string): void;
}

export type PrepareConfig = Pick<Config, 'dataDir' | 'databasePath' | 'sample' | 'sampleDir' | 'sampleDesignDir'> & {
  blobs?: BlobStore;
};

/** The data folders; blobs and staging live on the volume whichever database is chosen. */
export async function dataFolders(dataDir: string): Promise<void> {
  for (const folder of ['backend', 'blobs', 'staging'])
    await mkdir(join(dataDir, folder), { recursive: true, mode: 0o700 });
}

/** The startup steps after migrating: no upload is being checked yet, then the sample's one-time
    move, whether or not the sample is on, then the sample unless the move was refused, then the
    sample design. */
export async function afterMigrate(
  uploads: Pick<UploadStore, 'unmarkAll'>,
  setup: SampleSetup,
  config: PrepareConfig,
  log: PrepareLog,
): Promise<void> {
  const cleared = await uploads.unmarkAll();
  if (cleared > 0) log.info(`${cleared} uploads whose checking a restart interrupted are open again.`);
  const move = describeMove(await runMove(setup));
  if (move) (move.warning ? log.warn : log.info)(move.line);
  if (!config.sample) return log.info('Sample project is off (BEETLE_DESIGN_SAMPLE=off).');
  if (!move?.warning) {
    const { line, warning } = describeSample(await runSample(setup));
    (warning ? log.warn : log.info)(line);
  }
  const design = describeSampleDesign(await runSampleDesign(setup));
  (design.warning ? log.warn : log.info)(design.line);
}

/** Opens the migrated database. Throws `schema_newer` when the database is from a newer release. */
export async function prepare(config: PrepareConfig, log: PrepareLog = console): Promise<DatabaseSync> {
  await dataFolders(config.dataDir);
  const db = openDatabase(config.databasePath);
  try {
    const { from, to } = migrate(db);
    log.info(from === to ? `Database is current at schema ${to}.` : `Database migrated from schema ${from} to ${to}.`);
    const setup = {
      db,
      dataDir: config.dataDir,
      sampleDir: config.sampleDir,
      sampleDesignDir: config.sampleDesignDir,
      ...(config.blobs && { blobs: config.blobs }),
    };
    await afterMigrate(sqliteUploadStore(db), setup, config, log);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
