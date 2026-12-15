/* Setup entry (the compose `setup` service). Default: prepares the data folders and migrates
   the database forward; safe to run again. `setup token`: replaces the push token and prints
   it once (docker compose run --rm setup token). The default run
   also installs the sample project unless BEETLE_DESIGN_SAMPLE=off (./sample.ts); a refused sample
   is a warning, not a failure. */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { loadConfig } from './config.js';
import { openDatabase, migrate, schemaState } from '../adapters/sqlite/database.js';
import { sqlitePushTokens } from '../adapters/sqlite/push-tokens.js';
import { describeSample, runSample } from './sample.js';

const config = loadConfig(process.env);
const command = process.argv[2] ?? 'migrate';
if (command !== 'migrate' && command !== 'token') {
  console.error(`Unknown setup command "${command}". Use: setup [migrate | token]`);
  process.exit(2);
}
for (const folder of ['backend', 'blobs', 'staging'])
  await mkdir(join(config.dataDir, folder), { recursive: true, mode: 0o700 });
const db = openDatabase(config.databasePath);
try {
  if (command === 'migrate') {
    const { from, to } = migrate(db);
    console.log(
      from === to ? `Database is current at schema ${to}.` : `Database migrated from schema ${from} to ${to}.`,
    );
    if (!config.sample) console.log('Sample project is off (BEETLE_DESIGN_SAMPLE=off).');
    else {
      // A refused sample is logged as a warning; setup still succeeds (exit 0).
      const { line, warning } = describeSample(
        await runSample({ db, dataDir: config.dataDir, sampleDir: config.sampleDir }),
      );
      (warning ? console.warn : console.log)(line);
    }
  } else if (schemaState(db).kind !== 'current') {
    console.error('The database is not at this release; run setup first.');
    process.exitCode = 1;
  } else {
    const token = sqlitePushTokens(db).replace(new Date().toISOString());
    console.log('New push token (any earlier token stops working). It is shown once:\n');
    console.log(token);
  }
} finally {
  db.close();
}
