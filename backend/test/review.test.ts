import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { checkReviewFile, type ReviewFile } from '@beetle-design/contracts';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { sqlitePushTokens } from '../src/adapters/sqlite/push-tokens.js';
import { wire } from '../src/bootstrap/wiring.js';
import type { Runtime } from '../src/ports/runtime.js';
import { browserHeaders, seedRevision } from './installation.js';

const host = '127.0.0.1:4570';
const sha = 'a'.repeat(64);
const url = '/api/v1/projects/sample-app/revisions/latest/review.json';
let dir: string;
let db: DatabaseSync;
let token: string;
let app: ReturnType<typeof wire>;
let clock: number;
const runtime: Runtime = {
  now: () => new Date(clock),
  newId: () => 'id',
  report: () => undefined,
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-review-'));
  db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  token = sqlitePushTokens(db).replace('2026-12-13T00:00:00.000Z');
  clock = Date.parse('2026-12-13T10:20:00Z');
  app = wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host], runtime });
  seedRevision(db, '25a32ec5');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const agent = () => ({ host, authorization: `Bearer ${token}` });
const get = (headers: Record<string, string>, path = url) => app.inject({ method: 'GET', url: path, headers });
const put = (headers: Record<string, string>, payload: object, ifMatch?: string) =>
  app.inject({ method: 'PUT', url, headers: { ...headers, ...(ifMatch ? { 'if-match': ifMatch } : {}) }, payload });

const comment = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  revision: '25a32ec5',
  shot: 'scarab:home-desktop',
  sha256: sha,
  pin: { x: 412, y: 384 },
  text: 'Unavailable should read as a warning, not success.',
  status: 'open',
  ...extra,
});
const file = (cases: Record<string, unknown>, product = 'Sample app') => ({ version: 1, product, cases });
const read = async (headers: Record<string, string>) => {
  const res = await get(headers);
  const body = checkReviewFile(res.json());
  if (!body.ok) throw new Error(body.errors.join('; '));
  return { etag: String(res.headers.etag), file: body.value };
};

/** The reviewer adds one comment and requests changes; answers the agent's view. */
async function reviewed() {
  const reviewer = await browserHeaders(app, host);
  const res = await put(reviewer, file({ home: { decision: 'changes', comments: [comment('c-1')] } }), '"v0"');
  expect(res.statusCode).toBe(200);
  return { reviewer, ...(await read(agent())) };
}

const fixed = (body: ReviewFile, note = 'Status uses the warning tone in both skins.') => {
  const next = structuredClone(body);
  const target = next.cases.home?.comments[0];
  if (!target) throw new Error('no comment');
  target.status = 'fixed';
  target.resolution = { revision: '9b1c0d2e', note };
  return next;
};

describe('review.json', () => {
  it('starts empty at version 0 for any revision of a project, with either credential', async () => {
    const res = await get(agent());
    expect(res.statusCode).toBe(200);
    expect(res.headers.etag).toBe('"v0"');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toEqual({ version: 1, product: 'Sample app', cases: {} });
    const id = seedRevision(db, '9b1c0d2e');
    const browser = await get(
      await browserHeaders(app, host),
      `/api/v1/projects/sample-app/revisions/${id}/review.json`,
    );
    expect(browser.statusCode).toBe(200);
  });

  it('refuses unknown revisions, bad ids and missing or wrong credentials', async () => {
    const other = `/api/v1/projects/sample-app/revisions/${'0'.repeat(32)}/review.json`;
    expect((await get(agent(), other)).json()).toMatchObject({ error: 'revision_not_found' });
    expect((await get(agent(), '/api/v1/projects/sample-app/revisions/r1/review.json')).statusCode).toBe(400);
    expect((await get({ host })).json()).toMatchObject({ error: 'session_required' });
    const browser = await browserHeaders(app, host);
    const wrong = await get({ ...browser, authorization: `Bearer bdp_${'x'.repeat(43)}` });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json()).toMatchObject({ error: 'token_invalid' });
  });

  it('lets the reviewer comment and decide, stamping who and when', async () => {
    const { etag, file: body } = await reviewed();
    expect(etag).toBe('"v1"');
    expect(body.cases.home).toEqual({
      decision: 'changes',
      decidedAt: '2026-12-13T10:20:00.000Z',
      decidedBy: 'admin',
      comments: [{ ...comment('c-1'), at: '2026-12-13T10:20:00.000Z', by: 'admin' }],
    });
  });

  it('needs CSRF for browser writes and If-Match for every write', async () => {
    const noCsrf = await browserHeaders(app, host);
    delete noCsrf['x-csrf-token'];
    expect((await put(noCsrf, file({}), '"v0"')).json()).toMatchObject({ error: 'csrf_invalid' });
    const missing = await put(agent(), file({}));
    expect(missing.statusCode).toBe(428);
    expect(missing.json()).toMatchObject({ error: 'precondition_required' });
    expect((await put(agent(), file({}), 'v0')).statusCode).toBe(400);
  });

  it('refuses a write whose If-Match is stale with 409 and a fixed body', async () => {
    const { reviewer } = await reviewed();
    const stale = await put(reviewer, file({ home: { comments: [comment('c-1')] } }), '"v0"');
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toEqual({
      error: 'review_changed',
      message: 'The review changed since it was read; pull it again and redo your changes.',
    });
  });

  it('lets the agent mark a comment fixed, then the reviewer resolve it', async () => {
    const { reviewer, etag, file: body } = await reviewed();
    clock += 60_000;
    const res = await put(agent(), fixed(body), etag);
    expect(res.statusCode).toBe(200);
    expect(res.headers.etag).toBe('"v2"');
    const after = checkReviewFile(res.json());
    if (!after.ok) throw new Error(after.errors.join());
    expect(after.value.cases.home?.comments[0]).toMatchObject({
      status: 'fixed',
      by: 'admin',
      resolution: { revision: '9b1c0d2e', at: '2026-12-13T10:21:00.000Z', by: 'token:push' },
    });
    const resolved = structuredClone(after.value);
    (resolved.cases.home?.comments[0] as { status: string }).status = 'resolved';
    expect((await put(reviewer, resolved, '"v2"')).statusCode).toBe(200);
    expect((await read(agent())).file.cases.home?.comments[0]?.status).toBe('resolved');
  });

  it('keeps the version when nothing changed', async () => {
    const { etag, file: body } = await reviewed();
    const res = await put(agent(), body, etag);
    expect(res.statusCode).toBe(200);
    expect(res.headers.etag).toBe(etag);
  });

  it.each([
    [
      'resolve',
      (b: ReviewFile) => ({
        ...b,
        cases: {
          home: {
            ...b.cases.home,
            comments: [comment('c-1', { status: 'resolved', resolution: { revision: 'x', note: 'y' } })],
          },
        },
      }),
      /cannot go from open to resolved: an agent only/,
    ],
    [
      'add a comment',
      (b: ReviewFile) => ({ ...b, cases: { ...b.cases, other: { comments: [comment('c-2')] } } }),
      /c-2 is new; only a reviewer adds comments/,
    ],
    [
      'change a decision',
      (b: ReviewFile) => ({ ...b, cases: { home: { ...b.cases.home, decision: 'approved' } } }),
      /only a reviewer decides/,
    ],
    [
      'edit the text',
      (b: ReviewFile) => ({
        ...b,
        cases: { home: { comments: [{ ...b.cases.home?.comments[0], text: 'Different' }], decision: 'changes' } },
      }),
      /changes text; only status and resolution/,
    ],
    ['delete a comment', (b: ReviewFile) => ({ ...b, cases: {} }), /c-1 in case home is missing/],
  ])('refuses an agent that tries to %s', async (_name, change, reason) => {
    const { etag, file: body } = await reviewed();
    const res = await put(agent(), change(body), etag);
    expect(res.statusCode).toBe(422);
    expect(res.json()).toMatchObject({ error: 'review_refused', message: expect.stringMatching(reason) });
    expect((await read(agent())).etag).toBe(etag);
  });

  it('refuses a reviewer who marks fixed, or requests changes without a comment', async () => {
    const { reviewer, etag, file: body } = await reviewed();
    expect((await put(reviewer, fixed(body), etag)).json()).toMatchObject({
      message: expect.stringMatching(/a reviewer only resolves or reopens a fixed comment/),
    });
    const bare = await put(reviewer, file({ ...body.cases, empty: { decision: 'changes', comments: [] } }), etag);
    expect(bare.json()).toMatchObject({ message: expect.stringMatching(/empty requests changes without a comment/) });
  });

  it('refuses a review for another product', async () => {
    const res = await put(agent(), file({}, 'Other app'), '"v0"');
    expect(res.statusCode).toBe(422);
    expect(res.json()).toMatchObject({ message: 'This review is for "Other app", not "Sample app".' });
  });

  it.each([
    ['a comment over 4,000 characters', comment('c-9', { text: 'x'.repeat(4001) })],
    ['fixed without a resolution', comment('c-9', { status: 'fixed' })],
    ['open with a resolution', comment('c-9', { resolution: { revision: 'r', note: 'n' } })],
    ['a note over one line', comment('c-9', { status: 'fixed', resolution: { revision: 'r', note: 'a\nb' } })],
    ['an unknown field', comment('c-9', { extra: true })],
  ])('refuses %s against the schema', async (_name, bad) => {
    const res = await put(agent(), file({ home: { comments: [bad] } }), '"v0"');
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: 'invalid_request' });
  });

  it('refuses a body over 8 MiB and a body that is not JSON', async () => {
    const huge = file({ home: { comments: [comment('c-1', { text: 'x'.repeat(9 * 1024 * 1024) })] } });
    expect((await put(agent(), huge, '"v0"')).json()).toMatchObject({ error: 'body_too_large' });
    const text = await app.inject({
      method: 'PUT',
      url,
      headers: { ...agent(), 'if-match': '"v0"', 'content-type': 'text/plain' },
      payload: 'hello',
    });
    expect(text.json()).toMatchObject({ error: 'invalid_request' });
  });

  it('survives a restart', async () => {
    await reviewed();
    const again = wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host], runtime });
    const res = await again.inject({ method: 'GET', url, headers: agent() });
    expect(res.headers.etag).toBe('"v1"');
  });
});
