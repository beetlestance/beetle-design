/* A migrated installation in a temporary folder with one push token, for tests. */
import { checkUploadStatus, type UploadStatus } from '@beetle-design/contracts';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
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

interface Exchanger {
  inject(options: {
    method: 'POST';
    url: string;
    headers: Record<string, string>;
    payload: unknown;
  }): Promise<{ statusCode: number; headers: Record<string, unknown>; json(): unknown }>;
}

/** Starts a browser session the way the viewer does; returns headers that carry it. */
export async function browserHeaders(app: Exchanger, host: string): Promise<Record<string, string>> {
  const origin = `http://${host}`;
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/session',
    headers: { host, origin, 'sec-fetch-site': 'same-origin', 'x-beetle-design': 'session' },
    payload: {},
  });
  if (res.statusCode !== 201) throw new Error(`session exchange answered ${res.statusCode}`);
  const cookie = String(res.headers['set-cookie']).split(';')[0] as string;
  const { csrf } = res.json() as { csrf: string };
  return { host, origin, cookie, 'sec-fetch-site': 'same-origin', 'x-csrf-token': csrf };
}

/** Records a published revision directly in the database, for tests that need no images. */
export function seedRevision(db: DatabaseSync, label: string, project = 'sample-app', name = 'Sample app'): string {
  const at = '2026-12-13T00:00:00.000Z';
  const id = createHash('md5').update(`${project}/${label}`).digest('hex');
  const manifest = createHash('sha256').update(id).digest('hex');
  db.prepare('INSERT OR IGNORE INTO projects (id, name, created_at) VALUES (?, ?, ?)').run(project, name, at);
  db.prepare('INSERT INTO blobs (sha256, size, created_at) VALUES (?, 1, ?)').run(manifest, at);
  db.prepare("INSERT INTO uploads (id, state, project, created_at) VALUES (?, 'sealed', ?, ?)").run(id, project, at);
  db.prepare(
    'INSERT INTO revisions (id, project_id, upload_id, label, manifest_sha256, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(id, project, id, label, manifest, '{}', at);
  return id;
}
