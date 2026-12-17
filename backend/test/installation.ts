/* A migrated installation in a temporary folder with one push token, for tests. */
import { checkUploadStatus, type UploadStatus } from '@beetle-design/contracts';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { sqlitePushTokens } from '../src/adapters/sqlite/push-tokens.js';
import { wire } from '../src/bootstrap/wiring.js';
import type { BlobStore } from '../src/ports/blob-store.js';

export function testInstallation(
  dataDir: string,
  allowedHosts: readonly string[],
  options: { archiveBytes?: number; blobs?: BlobStore } = {},
) {
  const db = openDatabase(join(dataDir, 'design.sqlite'));
  migrate(db);
  const token = sqlitePushTokens(db).replace('2026-12-13T00:00:00.000Z');
  return { db, token, app: wire({ db, dataDir, version: '0.1.0', allowedHosts, ...options }) };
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

/** A shot as a manifest names it, for `seedRevision`. */
export interface SeedShot {
  id: string;
  case: string;
  sha256: string;
  skin?: string;
  viewport?: string;
}

/** Options for `seedRevision`. */
export interface SeedOptions {
  project?: string;
  name?: string;
  at?: string;
  dataDir?: string;
  shots?: SeedShot[];
  cases?: string[];
  /** More manifest fields (skins, viewports, cases with sections). */
  manifest?: Record<string, unknown>;
}

/** The rows `seedRevision` inserts, with `?` parameters, as SQLite and the PostgreSQL test harness
    both run them; with `dataDir`, writes the manifest blob first. */
export function seedStatements(label: string, options: SeedOptions = {}): { id: string; rows: [string, unknown[]][] } {
  const { project = 'sample-app', name = 'Sample app', at = '2026-12-13T00:00:00.000Z' } = options;
  const id = createHash('md5').update(`${project}/${label}`).digest('hex');
  const cases = options.cases ? { cases: options.cases.map((caseId) => ({ id: caseId })) } : {};
  const body = new TextEncoder().encode(
    JSON.stringify({ revision: label, shots: options.shots ?? [], ...cases, ...options.manifest }),
  );
  const manifest = options.dataDir
    ? createHash('sha256').update(body).digest('hex')
    : createHash('sha256').update(id).digest('hex');
  if (options.dataDir) {
    const path = join(options.dataDir, 'blobs', 'sha256', manifest.slice(0, 2), manifest.slice(2, 4), manifest);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, body);
  }
  return {
    id,
    rows: [
      ['INSERT INTO projects (id, name, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', [project, name, at]],
      [
        'INSERT INTO blobs (sha256, size, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
        [manifest, body.length, at],
      ],
      ["INSERT INTO uploads (id, state, project, created_at) VALUES (?, 'sealed', ?, ?)", [id, project, at]],
      [
        'INSERT INTO revisions (id, project_id, upload_id, label, manifest_sha256, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [id, project, id, label, manifest, '{}', at],
      ],
    ],
  };
}

/** Records a published revision directly in the database, for tests that need no images. With
    `dataDir`, its manifest is stored as a blob too, naming `shots`. */
export function seedRevision(db: DatabaseSync, label: string, options: SeedOptions = {}): string {
  const { id, rows } = seedStatements(label, options);
  for (const [sql, values] of rows) db.prepare(sql).run(...(values as (string | number)[]));
  return id;
}
