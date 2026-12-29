/* Restore tool entry (`node /app/restore.js` in the backend image): reads an archive that
   backup.js wrote from standard input and restores it onto an empty data volume, after checking
   the manifest and every hash. Run it with the backend stopped. Exit codes: archive-tool.ts. */
import { restoreBackup } from '../adapters/archive/restore.js';
import { baseVersion, olderSchema, schemaVersion } from '../adapters/sqlite/migrations.js';
import { exitFor, refuseExternal } from './archive-tool.js';
import { loadConfig } from './config.js';

const config = loadConfig(process.env);
refuseExternal(config, 'restore');
if (process.stdin.isTTY) {
  console.error('Send an archive to the restore: node /app/restore.js < design.tar');
  process.exit(2);
}
try {
  const options = { dataDir: config.dataDir, schemaVersion, baseVersion, olderSchema };
  const manifest = await restoreBackup(options, process.stdin);
  const { counts } = manifest;
  console.log(
    `Restored release ${manifest.release}'s backup from ${manifest.createdAt}, schema ${manifest.schema}: ` +
      `${counts.projects} projects, ${counts.revisions} revisions, ${counts.reviews} reviews, ${counts.blobs} blobs, every hash checked.`,
  );
  if (manifest.schema < schemaVersion)
    console.log(`The next start migrates it from schema ${manifest.schema} to ${schemaVersion}.`);
} catch (error) {
  exitFor(error, 'The restore failed and wrote nothing');
}
