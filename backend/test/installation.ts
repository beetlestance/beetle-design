/* A migrated installation in a temporary folder with one push token, for tests. */
import { join } from 'node:path';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { sqlitePushTokens } from '../src/adapters/sqlite/push-tokens.js';
import { wire } from '../src/bootstrap/wiring.js';

export function testInstallation(dataDir: string, allowedHosts: readonly string[]) {
  const db = openDatabase(join(dataDir, 'design.sqlite'));
  migrate(db);
  const token = sqlitePushTokens(db).replace('2026-12-13T00:00:00.000Z');
  return { db, token, app: wire({ db, dataDir, version: '0.1.0', allowedHosts }) };
}
