/* Backup tool entry (`node /app/backup.js` in the backend image): writes the default
   installation (SQLite and blobs on the data volume) as an uncompressed tar to standard output.
   Safe while the backend runs; stopping it first is recommended. Exit codes: archive-tool.ts. */
import { writeBackup } from '../adapters/archive/backup.js';
import { schemaVersion } from '../adapters/sqlite/migrations.js';
import { exitFor, refuseExternal } from './archive-tool.js';
import { loadConfig } from './config.js';
import pkg from '../../package.json' with { type: 'json' };

const config = loadConfig(process.env);
refuseExternal(config, 'backup');
if (process.stdout.isTTY) {
  console.error('Send the backup to a file: node /app/backup.js > design.tar');
  process.exit(2);
}
try {
  const manifest = await writeBackup({ dataDir: config.dataDir, release: pkg.version, schemaVersion }, process.stdout);
  const { counts, bytes } = manifest;
  console.error(
    `Backed up release ${manifest.release}, schema ${manifest.schema}: ${counts.projects} projects, ` +
      `${counts.revisions} revisions, ${counts.reviews} reviews, ${counts.blobs} blobs ` +
      `(${bytes.database + bytes.blobs} bytes); database SHA-256 ${manifest.database.sha256}.`,
  );
} catch (error) {
  exitFor(error, 'The backup failed; do not keep its output');
}
