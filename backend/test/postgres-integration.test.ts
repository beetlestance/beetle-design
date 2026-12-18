/* The PostgreSQL stores against a real server (a disposable one in CI's ci/postgres job). Runs
   only when BEETLE_DESIGN_TEST_POSTGRES_URL is set; every test uses its own schema and drops it. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { connectPostgres } from '../src/adapters/postgres/connection.js';
import { migrate } from '../src/adapters/postgres/database.js';
import { importSqlite, ImportRefused } from '../src/adapters/postgres/import-sqlite.js';
import { openStores } from '../src/bootstrap/database.js';
import { postgresStores, type DataStores } from '../src/bootstrap/stores.js';
import { wire } from '../src/bootstrap/wiring.js';
import { sampleBundle } from './fixture.js';
import { browserHeaders, testInstallation } from './installation.js';
import {
  closeHarness,
  dropSchema,
  newSchema,
  openHarness,
  push,
  settingsFor,
  tempDir,
  testUrl,
} from './postgres-harness.js';
import { sampleMoveContract } from './sample-move-contract.js';
import { storeAtomicityContract, type StoreHarness } from './store-atomicity-contract.js';
import { parityScript } from './store-parity.js';
import { migrate as migrateSqlite, openDatabase } from '../src/adapters/sqlite/database.js';
import { sqliteStores } from '../src/bootstrap/stores.js';

const skipped =
  'PostgreSQL integration skipped: set BEETLE_DESIGN_TEST_POSTGRES_URL to a disposable PostgreSQL (postgres://...)';
if (!testUrl) process.stderr.write(`${skipped}\n`);

const host = '127.0.0.1:4570';
const now = '2026-12-17T09:00:00.000Z';
const reviewUrl = '/api/v1/projects/sample-app/revisions/latest/review.json';
const reviewBody = { version: 2, product: 'Sample App', cases: { home: { decision: 'approved', comments: [] } } };

describe.skipIf(!testUrl)(testUrl ? 'PostgreSQL stores against a real server' : skipped, () => {
  const schemas: string[] = [];
  const dirs: string[] = [];
  const fresh = () => {
    const schema = newSchema();
    const dir = tempDir('pg-it');
    schemas.push(schema);
    dirs.push(dir);
    return { schema, dir };
  };
  afterAll(async () => {
    for (const schema of schemas) await dropSchema(schema);
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });

  describe('store atomicity contract', () => {
    storeAtomicityContract(openHarness, closeHarness);
  });

  describe('sample move contract', () => {
    // Deleting the old project row is the move's last statement: failing it undoes every one before.
    const failMove = async (h: StoreHarness) => {
      await h.exec(
        "CREATE FUNCTION fail_move() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN RAISE EXCEPTION 'synthetic failure'; END $f$",
      );
      await h.exec(
        "CREATE TRIGGER fail_move BEFORE DELETE ON projects FOR EACH ROW WHEN (old.id = 'sample') EXECUTE FUNCTION fail_move()",
      );
    };
    sampleMoveContract(openHarness, closeHarness, failMove);
  });

  it('answers every store call exactly as SQLite does', async () => {
    const { dir } = fresh();
    const db = openDatabase(join(dir, 'backend', 'design.sqlite'));
    migrateSqlite(db);
    const expected = await parityScript(sqliteStores(db));
    db.close();
    const harness = await openHarness();
    try {
      expect(await parityScript(harness.stores)).toEqual(expected);
    } finally {
      await closeHarness(harness);
    }
  });

  const configFor = (schema: string, dir: string) => ({
    dataDir: dir,
    databasePath: join(dir, 'backend', 'design.sqlite'),
    sample: true,
    sampleDir: join(import.meta.dirname, '..', 'sample'),
    postgres: settingsFor(schema),
  });

  async function start(schema: string, dir: string) {
    const lines: string[] = [];
    const log = { info: (l: string) => lines.push(l), warn: (l: string) => lines.push(l) };
    const stores = await openStores(configFor(schema, dir), log);
    const app = wire({ stores, dataDir: dir, version: '0.1.0', allowedHosts: [host] });
    return { stores, app, lines };
  }

  it('runs an installation: sample, push, review, restart, removal; no SQLite file', async () => {
    const { schema, dir } = fresh();
    const first = await start(schema, dir);
    expect(first.lines.join('\n')).toContain('PostgreSQL schema migrated from 0 to 1 (a new installation).');
    expect(first.lines.join('\n')).toContain('Sample project installed');
    const token = (await first.stores.tokens.rotate('none', now))?.token ?? '';
    expect(await push(first.app, host, token, sampleBundle('r1').files)).toMatchObject({ state: 'sealed' });
    expect(await push(first.app, host, token, sampleBundle('r2', 40).files)).toMatchObject({ state: 'sealed' });
    const browser = await browserHeaders(first.app, host);
    const put = (ifMatch: string) =>
      first.app.inject({
        method: 'PUT',
        url: reviewUrl,
        headers: { ...browser, 'if-match': ifMatch },
        payload: reviewBody,
      });
    expect((await put('"v0"')).statusCode).toBe(200);
    expect((await put('"v0"')).statusCode).toBe(409);
    await first.app.close();
    await first.stores.close();

    const second = await start(schema, dir);
    expect(second.lines.join('\n')).toContain('PostgreSQL schema is current at 1.');
    expect(second.lines.join('\n')).toContain('Sample project is installed and current.');
    expect((await second.stores.projects.list()).map((p) => p.id).sort()).toEqual(['_sample', 'sample-app']);
    expect((await second.stores.projects.revisionPage('sample-app', undefined, 10))?.total).toBe(2);
    expect((await second.stores.reviews.read('sample-app'))?.version).toBe(1);
    expect(await second.stores.tokens.valid(token)).toBe(true);
    const owner = await browserHeaders(second.app, host);
    const removed = await second.app.inject({ method: 'DELETE', url: '/api/v1/projects/sample-app', headers: owner });
    expect(removed.statusCode).toBeLessThan(300);
    expect(await second.stores.projects.project('sample-app')).toBeUndefined();
    expect(await second.stores.reviews.read('sample-app')).toBeUndefined();
    expect(existsSync(join(dir, 'backend', 'design.sqlite'))).toBe(false);
    await second.app.close();
    await second.stores.close();
  }, 60_000);

  it('refuses a schema from a newer release', async () => {
    const { schema, dir } = fresh();
    const quiet = { info: () => undefined, warn: () => undefined };
    const stores = await openStores({ ...configFor(schema, dir), sample: false }, quiet);
    await stores.close();
    const pool = await connectPostgres(settingsFor(schema), { attempts: 1 });
    await pool.query("INSERT INTO beetle_design_migrations (version, applied_at) VALUES (99, 'x')");
    await pool.end();
    await expect(openStores({ ...configFor(schema, dir), sample: false }, quiet)).rejects.toThrow(/schema_newer/);
  });

  it('imports a SQLite installation in one checked transaction and refuses a second import', async () => {
    const { schema, dir } = fresh();
    const before = testInstallation(join(dir, 'backend'), [host]);
    expect(await push(before.app, host, before.token, sampleBundle('r1').files)).toMatchObject({ state: 'sealed' });
    const browser = await browserHeaders(before.app, host);
    const put = { method: 'PUT' as const, url: reviewUrl, payload: reviewBody };
    expect((await before.app.inject({ ...put, headers: { ...browser, 'if-match': '"v0"' } })).statusCode).toBe(200);
    const settings = {
      ...reviewBody,
      cases: { ...reviewBody.cases, settings: { decision: 'approved', comments: [] } },
    };
    const second = { ...put, payload: settings, headers: { ...browser, 'if-match': '"v1"' } };
    expect((await before.app.inject(second)).statusCode).toBe(200);
    before.db.close();
    const path = join(dir, 'backend', 'design.sqlite');
    const digest = () => createHash('sha256').update(readFileSync(path)).digest('hex');
    const unchanged = digest();

    const source = new DatabaseSync(path, { readOnly: true });
    const pool = await connectPostgres(settingsFor(schema), { attempts: 1 });
    await migrate(pool, schema);
    const result = await importSqlite(source, pool);
    const counted = Object.fromEntries(result.rows.map((r) => [r.table, r.count]));
    expect(counted).toMatchObject({ projects: 1, revisions: 1, reviews: 1, push_tokens: 1, sessions: 1 });
    expect(counted.blobs).toBeGreaterThan(3);
    await expect(importSqlite(source, pool)).rejects.toBeInstanceOf(ImportRefused);
    source.close();
    expect(digest()).toBe(unchanged);

    const stores: DataStores = postgresStores(pool);
    expect(await stores.tokens.valid(before.token)).toBe(true);
    expect((await stores.reviews.read('sample-app'))?.version).toBe(2);
    expect((await stores.uploads.activity(10)).total).toBe(0);
    const after = wire({ stores, dataDir: join(dir, 'backend'), version: '0.1.0', allowedHosts: [host] });
    const read = await after.inject({ url: reviewUrl, headers: { host, authorization: `Bearer ${before.token}` } });
    expect(read.headers.etag).toBe('"v2"');
    expect(await push(after, host, before.token, sampleBundle('r2', 40).files)).toMatchObject({ state: 'sealed' });
    await after.close();
    await pool.end();
  }, 60_000);

  describe('startup diagnostics never print the password', () => {
    const variant = (change: (url: URL) => void) => {
      const url = new URL(testUrl ?? '');
      change(url);
      return settingsFor('public', url.href);
    };
    const refusal = async (settings: ReturnType<typeof settingsFor>) => {
      const error = await connectPostgres(settings, { attempts: 1 }).then(
        () => new Error('connected'),
        (e: unknown) => e as Error,
      );
      expect(error.message).toMatch(/^PostgreSQL \(BEETLE_DESIGN_POSTGRES_URL\): postgres /);
      if (settings.password) expect(error.message).not.toContain(settings.password);
      return error.message;
    };

    it('a wrong password', async () => {
      const message = await refusal(variant((url) => (url.password = 'not-the-password-7f3a')));
      expect(message).toMatch(/SQLSTATE 28P01 \(invalid password\) after 1 attempt/);
    });

    it('a database that does not exist', async () => {
      expect(await refusal(variant((url) => (url.pathname = '/bd_missing_database')))).toMatch(/SQLSTATE 3D000/);
    });

    it('a server that is not listening', async () => {
      expect(await refusal(variant((url) => (url.port = '1')))).toMatch(/ECONNREFUSED after 1 attempt/);
    });

    it('TLS asked of a server without it', async () => {
      const message = await refusal(variant((url) => url.searchParams.set('sslmode', 'require')));
      expect(message).toMatch(/TLS_NOT_SUPPORTED|ECONNRESET/);
    });
  });
});
