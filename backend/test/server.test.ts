import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkErrorResponse, checkHealthResponse, checkProjectsResponse } from '@beetle-design/contracts';
import { openDatabase, migrate, schemaState } from '../src/adapters/sqlite/database.js';
import { schemaVersion } from '../src/adapters/sqlite/migrations.js';
import { sqliteProjectStore } from '../src/adapters/sqlite/project-store.js';
import { buildServer } from '../src/adapters/http/server.js';

const health = checkHealthResponse;
const projects = checkProjectsResponse;
const failure = checkErrorResponse;
const host = '127.0.0.1:4570';
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-backend-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function server() {
  const db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  return {
    db,
    app: buildServer({ store: sqliteProjectStore(db), version: '0.1.0', schema: schemaVersion, allowedHosts: [host] }),
  };
}

describe('database', () => {
  it('migrates a new database to the current schema, and again is a no-op', () => {
    const db = openDatabase(join(dir, 'design.sqlite'));
    expect(migrate(db)).toEqual({ from: 0, to: schemaVersion });
    expect(migrate(db)).toEqual({ from: schemaVersion, to: schemaVersion });
    expect(schemaState(db)).toEqual({ kind: 'current' });
  });

  it('refuses a database from a newer release', () => {
    const db = openDatabase(join(dir, 'design.sqlite'));
    db.exec(`PRAGMA user_version = ${schemaVersion + 1}`);
    expect(schemaState(db)).toEqual({ kind: 'newer', found: schemaVersion + 1 });
    expect(() => migrate(db)).toThrow(/schema_newer/);
  });
});

describe('http', () => {
  it('reports health in the contract shape, without caching', async () => {
    const { app } = server();
    const res = await app.inject({ url: '/api/v1/health', headers: { host } });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(health(res.json())).toEqual({ ok: true, value: { status: 'ok', version: '0.1.0', schema: schemaVersion } });
  });

  it('lists projects newest first, and an empty installation as an empty list', async () => {
    const { app, db } = server();
    const empty = await app.inject({ url: '/api/v1/projects', headers: { host } });
    expect(projects(empty.json())).toEqual({ ok: true, value: { projects: [] } });
    db.prepare('INSERT INTO projects (id, name, created_at) VALUES (?, ?, ?)').run(
      'old',
      'Old',
      '2026-12-01T00:00:00.000Z',
    );
    db.prepare('INSERT INTO projects (id, name, created_at) VALUES (?, ?, ?)').run(
      'new',
      'New',
      '2026-12-13T00:00:00.000Z',
    );
    const listed = (await app.inject({ url: '/api/v1/projects', headers: { host } })).json() as {
      projects: { id: string }[];
    };
    expect(projects(listed).ok).toBe(true);
    expect(listed.projects.map((p) => p.id)).toEqual(['new', 'old']);
  });

  it('refuses any other Host, so another site cannot read the API through DNS rebinding', async () => {
    const { app } = server();
    const res = await app.inject({ url: '/api/v1/projects', headers: { host: 'evil.example:4570' } });
    expect(res.statusCode).toBe(403);
    expect(failure(res.json())).toMatchObject({ ok: true, value: { error: 'host_not_allowed' } });
  });

  it('answers an unknown operation with a contract error', async () => {
    const { app } = server();
    const res = await app.inject({ url: '/api/v1/nope', headers: { host } });
    expect(res.statusCode).toBe(404);
    expect(failure(res.json())).toMatchObject({ ok: true, value: { error: 'not_found' } });
  });
});
