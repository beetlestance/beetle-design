/* PostgreSQL test helpers: each harness gets its own schema in the disposable database that
   BEETLE_DESIGN_TEST_POSTGRES_URL names, dropped when the test ends; and a push over the API. */
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type pg from 'pg';
import { checkUploadResponse } from '@beetle-design/contracts';
import { connectPostgres, type PostgresSettings } from '../src/adapters/postgres/connection.js';
import { migrate } from '../src/adapters/postgres/database.js';
import { readPostgres } from '../src/bootstrap/postgres-config.js';
import { postgresStores } from '../src/bootstrap/stores.js';
import type { wire } from '../src/bootstrap/wiring.js';
import { sha256, type FixtureFile } from './fixture.js';
import { untilSettled } from './installation.js';
import type { StoreHarness } from './store-atomicity-contract.js';

export const testUrl = process.env.BEETLE_DESIGN_TEST_POSTGRES_URL;

/** A new schema name for one test. */
export const newSchema = () => `bd_test_${randomBytes(5).toString('hex')}`;

export function settingsFor(schema: string, url = testUrl ?? ''): PostgresSettings {
  const settings = readPostgres({ BEETLE_DESIGN_POSTGRES_URL: url, BEETLE_DESIGN_POSTGRES_SCHEMA: schema });
  if (!settings) throw new Error('BEETLE_DESIGN_TEST_POSTGRES_URL is not set');
  return settings;
}

/** `?` parameters become `$1`, `$2`, … ; the statements have no `?` inside strings. */
export const numbered = (sql: string) => {
  let n = 0;
  return sql.replace(/\?/g, () => `$${++n}`);
};

export async function dropSchema(schema: string): Promise<void> {
  const pool = await connectPostgres(settingsFor('public'), { attempts: 1 });
  await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await pool.end();
}

export const tempDir = (name: string) => {
  const dir = mkdtempSync(join(tmpdir(), `beetle-design-${name}-`));
  for (const folder of ['backend', 'blobs', 'staging']) mkdirSync(join(dir, folder));
  return dir;
};

const harnessParts = new Map<StoreHarness, { pool: pg.Pool; schema: string }>();

/** A migrated, empty schema of its own, for the store contracts. */
export async function openHarness(): Promise<StoreHarness> {
  const schema = newSchema();
  const pool = await connectPostgres(settingsFor(schema), { attempts: 1 });
  await migrate(pool, schema);
  const harness: StoreHarness = {
    dir: tempDir('pg'),
    stores: postgresStores(pool),
    exec: async (sql, values = []) => void (await pool.query(numbered(sql), values)),
    count: async (sql) => Number(((await pool.query(sql)).rows[0] as { n: number }).n),
  };
  harnessParts.set(harness, { pool, schema });
  return harness;
}

export async function closeHarness(harness: StoreHarness): Promise<void> {
  const parts = harnessParts.get(harness);
  harnessParts.delete(harness);
  rmSync(harness.dir, { recursive: true, force: true });
  if (!parts) return;
  await parts.pool.end();
  await dropSchema(parts.schema);
}

type App = ReturnType<typeof wire>;

/** Pushes a bundle over the API and waits for its checks. */
export async function push(app: App, host: string, token: string, files: FixtureFile[]) {
  const headers = { host, authorization: `Bearer ${token}` };
  const listing = files.map((f) => ({ path: f.path, size: f.bytes.length, sha256: sha256(f.bytes) }));
  const res = await app.inject({ method: 'POST', url: '/api/v1/uploads', headers, payload: { files: listing } });
  const started = checkUploadResponse(res.json());
  if (!started.ok) throw new Error(started.errors.join());
  for (const sha of started.value.missing)
    await app.inject({
      method: 'PUT',
      url: `/api/v1/uploads/${started.value.id}/blobs/${sha}?offset=0`,
      headers: { ...headers, 'content-type': 'application/octet-stream' },
      payload: (files.find((f) => sha256(f.bytes) === sha) as FixtureFile).bytes,
    });
  await app.inject({ method: 'POST', url: `/api/v1/uploads/${started.value.id}/seal`, headers });
  return untilSettled(app, started.value.id, headers);
}
