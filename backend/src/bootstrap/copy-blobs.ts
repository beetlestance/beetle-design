/* Copy tool entry (`node /app/copy-blobs.js` in the backend image): copies every blob the database
   records from the data volume to the bucket the BEETLE_DESIGN_S3_* settings name, and verifies
   each. Run it with the backend stopped. Exits 0 when every blob is in the bucket and verified,
   1 when any is missing or failed (run it again to retry), 2 for a configuration problem. */
import { existsSync } from 'node:fs';
import { copyBlobs, describeCopy } from '../adapters/blobs/copy-blobs.js';
import { fsBlobStore } from '../adapters/blobs/fs-blob-store.js';
import { openDatabase, schemaState } from '../adapters/sqlite/database.js';
import { openBlobStore } from './blob-store.js';
import { loadConfig } from './config.js';
import { openPostgresAsIs } from './database.js';
import { sqliteStores, type DataStores } from './stores.js';

const fail = (line: string, code: number): never => {
  console.error(line);
  process.exit(code);
};

const config = loadConfig(process.env);
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The database the backend uses: the PostgreSQL one when configured, else the volume's SQLite. */
async function source(): Promise<DataStores> {
  if (config.postgres) return openPostgresAsIs(config).catch((error: unknown) => fail(message(error), 1));
  if (!existsSync(config.databasePath)) fail(`No database at ${config.databasePath}; nothing to copy.`, 2);
  const db = openDatabase(config.databasePath);
  const state = schemaState(db);
  if (state.kind !== 'current')
    fail(`The database is at schema ${state.found}, not this release's; start this release's backend once first.`, 2);
  return sqliteStores(db);
}

if (!config.s3) fail('Set BEETLE_DESIGN_S3_BUCKET and BEETLE_DESIGN_S3_REGION to the bucket to copy to.', 2);
const stores = await source();
const target = await openBlobStore(config).catch((error: unknown) => fail(message(error), 1));
const list = stores.blobList;
const total = await list.count();
console.log(`Copying ${total} blobs from ${config.dataDir} to the bucket.`);
const counts = await copyBlobs({
  records: list.from(),
  total,
  source: fsBlobStore(config.dataDir),
  target,
  log: (line) => console.log(line),
});
await stores.close();
const { line, complete } = describeCopy(counts);
console.log(line);
process.exit(complete ? 0 : 1);
