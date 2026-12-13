/* A migrated installation in a temporary folder with one push token, for tests. */
import { checkUploadStatus, type UploadStatus } from '@beetle-design/contracts';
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

interface Injector {
  inject(options: { url: string; headers: Record<string, string> }): Promise<{ json(): unknown }>;
}

/** Polls an upload until its background checks have finished; fails after five seconds. */
export async function untilSettled(app: Injector, id: string, headers: Record<string, string>): Promise<UploadStatus> {
  for (const deadline = Date.now() + 5000; Date.now() < deadline;) {
    const checked = checkUploadStatus((await app.inject({ url: `/api/v1/uploads/${id}`, headers })).json());
    if (!checked.ok) throw new Error(checked.errors.join('; '));
    if (checked.value.state !== 'checking') return checked.value;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`upload ${id} was still checking after five seconds`);
}
