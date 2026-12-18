/* What backup.js and restore.js share: the settings they refuse, and their exit codes. Exit 0
   done; 1 failed and nothing kept (run it again, or the archive is damaged); 2 refused before
   anything was written (a setting, the schema, the volume or the terminal). */
import { Refused } from '../adapters/archive/manifest.js';
import type { Config } from './config.js';

/** The tools own only the data volume: a database or bucket elsewhere is the operator's to back up. */
export function externalSetting(config: Pick<Config, 'postgres' | 's3'>): string | undefined {
  if (config.postgres) return 'BEETLE_DESIGN_POSTGRES_URL';
  if (config.s3) return 'BEETLE_DESIGN_S3_BUCKET';
  return undefined;
}

export function refuseExternal(config: Pick<Config, 'postgres' | 's3'>, tool: 'backup' | 'restore'): void {
  const setting = externalSetting(config);
  if (!setting) return;
  console.error(
    `${setting} is set: the ${tool} covers only an installation whose database and blobs are on the data volume. ` +
      'Back up PostgreSQL and the bucket with their own tools (see the backup guide).',
  );
  process.exit(2);
}

/** Ends the process for an error: 2 when refused before writing anything, else 1. */
export function exitFor(error: unknown, failed: string): never {
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof Refused) {
    console.error(message);
    process.exit(2);
  }
  console.error(`${failed}: ${message}`);
  process.exit(1);
}
