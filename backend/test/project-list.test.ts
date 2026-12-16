import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { checkProjectsResponse } from '@beetle-design/contracts';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { wire } from '../src/bootstrap/wiring.js';
import { reviewProgress } from '../src/domain/review-progress.js';
import type { Runtime } from '../src/ports/runtime.js';
import { browserHeaders, seedRevision } from './installation.js';

const host = '127.0.0.1:4570';
const sha = (c: string) => c.repeat(64);
const runtime: Runtime = { now: () => new Date('2026-12-13T10:20:00Z'), newId: () => 'id', report: () => undefined };
const summary = {
  cases: 3,
  shots: 2,
  skins: 1,
  viewports: 1,
  boards: 0,
  scannedShots: 0,
  findings: 0,
  missingShots: 0,
};
const shots = [
  { id: 'home-desktop', case: 'home', sha256: sha('1') },
  { id: 'settings-desktop', case: 'settings', sha256: sha('2') },
];
let dir: string;
let db: DatabaseSync;
let app: ReturnType<typeof wire>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-list-'));
  db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  app = wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host], runtime });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function seed(label: string, at: string, cases: string[], project = 'sample-app') {
  const id = seedRevision(db, label, { project, at, dataDir: dir, shots, cases });
  db.prepare('UPDATE revisions SET summary = ? WHERE id = ?').run(JSON.stringify(summary), id);
  return id;
}

async function list(headers: Record<string, string>) {
  const res = await app.inject({ url: '/api/v1/projects', headers });
  const body = checkProjectsResponse(res.json());
  if (!body.ok) throw new Error(body.errors.join('; '));
  return new Map(body.value.projects.map((p) => [p.id, p.latest?.review]));
}

const comment = (id: string, revision: string, status = 'open') => ({
  id,
  revision,
  shot: 'home-desktop',
  sha256: sha('1'),
  text: 'Warning tone.',
  status,
});

describe('project list', () => {
  it("counts each project's decisions and open comments on its latest revision's cases", async () => {
    const first = seed('r1', '2026-12-13T00:00:00.000Z', ['home', 'settings', 'about']);
    seed('o1', '2026-12-12T00:00:00.000Z', ['home'], 'other');
    const headers = await browserHeaders(app, host);
    const review = {
      version: 2,
      product: 'Sample app',
      cases: {
        home: { decision: 'changes', comments: [comment('c-1', first), comment('c-2', first)] },
        settings: { decision: 'approved', comments: [] },
      },
    };
    const url = '/api/v1/projects/sample-app/revisions/latest/review.json';
    const put = await app.inject({ method: 'PUT', url, headers: { ...headers, 'if-match': '"v0"' }, payload: review });
    expect(put.statusCode).toBe(200);

    const listed = await list(headers);
    expect(listed.get('sample-app')).toEqual({ approved: 1, changes: 1, openComments: 2 });
    expect(listed.get('other')).toEqual({ approved: 0, changes: 0, openComments: 0 });

    // A newer revision without the home case: its decision and comments are not this revision's.
    seed('r2', '2026-12-14T00:00:00.000Z', ['settings', 'about']);
    expect((await list(headers)).get('sample-app')).toEqual({ approved: 1, changes: 0, openComments: 0 });
  });

  it('counts reopened comments as open, and fixed or resolved ones as not', () => {
    const resolution = { revision: 'r1', note: 'Done.' };
    const cases = {
      home: {
        comments: [
          comment('a', 'r1', 'reopened'),
          { ...comment('b', 'r1', 'fixed'), resolution },
          { ...comment('c', 'r1', 'resolved'), resolution },
        ],
      },
    } as Parameters<typeof reviewProgress>[0];
    expect(reviewProgress(cases, new Set(['home']))).toEqual({ approved: 0, changes: 0, openComments: 1 });
  });
});
