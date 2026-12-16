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
let rev: string;
const shot = 'scarab:home-desktop';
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
  rev = seedRevision(db, '25a32ec5', { dataDir: dir, shots: [{ id: shot, case: 'home', sha256: sha }] });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const agent = () => ({ host, authorization: `Bearer ${token}` });
const get = (headers: Record<string, string>, path = url) => app.inject({ method: 'GET', url: path, headers });
const put = (headers: Record<string, string>, payload: object, ifMatch?: string) =>
  app.inject({ method: 'PUT', url, headers: { ...headers, ...(ifMatch ? { 'if-match': ifMatch } : {}) }, payload });

const comment = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  revision: rev,
  shot,
  sha256: sha,
  pin: { x: 412, y: 384 },
  text: 'Unavailable should read as a warning, not success.',
  status: 'open',
  ...extra,
});
const file = (cases: Record<string, unknown>, product = 'Sample app') => ({ version: 2, product, cases });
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

const fixed = (body: ReviewFile, note = 'Status uses the warning tone in both skins.', revision = '25a32ec5') => {
  const next = structuredClone(body);
  const target = next.cases.home?.comments[0];
  if (!target) throw new Error('no comment');
  target.status = 'fixed';
  target.resolution = { revision, note };
  return next;
};

describe('review.json', () => {
  it('starts empty at version 0 for any revision of a project, with either credential', async () => {
    const res = await get(agent());
    expect(res.statusCode).toBe(200);
    expect(res.headers.etag).toBe('"v0"');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toEqual({ version: 2, product: 'Sample app', cases: {}, people: {} });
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
      decidedBy: 'local',
      decidedOn: { revision: rev, shots: { [shot]: sha } },
      comments: [{ ...comment('c-1'), at: '2026-12-13T10:20:00.000Z', by: 'local' }],
    });
    expect(body.people).toEqual({ local: { name: 'Owner', kind: 'local' } });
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
      message: 'The review changed since it was read; read it again and redo your changes.',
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
      by: 'local',
      resolution: { revision: rev, at: '2026-12-13T10:21:00.000Z', by: 'token:push' },
    });
    expect(after.value.people).toEqual({
      local: { name: 'Owner', kind: 'local' },
      'token:push': { name: 'Agent (push token)', kind: 'agent' },
    });
    // The file as read, people and all, goes back unchanged but for the status.
    const resolved = structuredClone(after.value);
    (resolved.cases.home?.comments[0] as { status: string }).status = 'resolved';
    clock += 60_000;
    expect((await put(reviewer, resolved, '"v2"')).statusCode).toBe(200);
    const final = (await read(agent())).file.cases.home?.comments[0];
    expect(final).toMatchObject({ status: 'resolved', resolvedAt: '2026-12-13T10:22:00.000Z', resolvedBy: 'local' });
    expect(db.prepare('SELECT body FROM reviews').get()).not.toMatchObject({ body: expect.stringMatching(/people/) });
  });

  it('stores the revision a fix names by label or id as its id, and refuses a label no revision has', async () => {
    const { etag, file: body } = await reviewed();
    const unknown = await put(agent(), fixed(body, 'Darker.', 'next-push'), etag);
    expect(unknown.statusCode).toBe(422);
    expect(unknown.json()).toEqual({
      error: 'review_refused',
      message:
        'Comment c-1 is fixed in revision "next-push", which this project does not have; push that revision first, then the review.',
    });
    const id = seedRevision(db, 'next-push', { at: '2026-12-13T09:00:00.000Z' });
    const byLabel = await put(agent(), fixed(body, 'Darker.', 'next-push'), etag);
    expect(byLabel.json()).toMatchObject({ cases: { home: { comments: [{ resolution: { revision: id } }] } } });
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

describe('review.json revisions and shots', () => {
  const sha2 = 'b'.repeat(64);
  const next = () =>
    seedRevision(db, '9b1c0d2e', {
      dataDir: dir,
      at: '2026-12-13T09:00:00.000Z',
      shots: [{ id: shot, case: 'home', sha256: sha2 }],
    });
  let session: Record<string, string> | undefined;
  /** One browser session per test: the test runtime gives every session the same id. */
  const browser = async () => (session ??= await browserHeaders(app, host));
  beforeEach(() => {
    session = undefined;
  });
  const message = async (body: object, ifMatch = '"v0"') => {
    const res = await put(await browser(), body, ifMatch);
    expect(res.statusCode).toBe(422);
    return String((res.json() as { message: string }).message);
  };

  it('refuses a new comment on a revision the project does not have, or on a shot it does not show', async () => {
    const unknown = '0'.repeat(32);
    expect(await message(file({ home: { comments: [comment('c-1', { revision: unknown })] } }))).toBe(
      `Comment c-1 names revision ${unknown}, which is not a revision of this project.`,
    );
    expect(await message(file({ home: { comments: [comment('c-1', { sha256: sha2 })] } }))).toMatch(
      /names a SHA-256 that shot scarab:home-desktop does not have/,
    );
    expect(await message(file({ about: { comments: [comment('c-1')] } }))).toMatch(
      /case about does not have in that revision/,
    );
    const other = seedRevision(db, 'other', { project: 'other-app', name: 'Other', dataDir: dir });
    expect(await message(file({ home: { comments: [comment('c-1', { revision: other })] } }))).toMatch(
      /not a revision of this project/,
    );
  });

  it('records the decision on the revision named, with its shots, and refuses forged shots', async () => {
    const id = next();
    const forged = { decision: 'approved', decidedOn: { revision: id, shots: { [shot]: sha } }, comments: [] };
    expect(await message(file({ home: forged }))).toMatch(/sends shots that revision .* does not have/);
    const res = await put(
      await browser(),
      file({ home: { decision: 'approved', decidedOn: { revision: id }, comments: [] } }),
      '"v0"',
    );
    expect(res.json()).toMatchObject({ cases: { home: { decidedOn: { revision: id, shots: { [shot]: sha2 } } } } });
  });

  it('records the same decision again when the reviewer names another revision, and keeps it otherwise', async () => {
    const { reviewer, etag, file: body } = await reviewed();
    const id = next();
    clock += 60_000;
    const same = await put(reviewer, body, etag);
    expect(same.headers.etag).toBe(etag);
    const home = { ...body.cases.home, decidedOn: { revision: id } };
    const again = await put(reviewer, file({ home }), etag);
    expect(again.json()).toMatchObject({
      cases: { home: { decidedAt: '2026-12-13T10:21:00.000Z', decidedOn: { revision: id, shots: { [shot]: sha2 } } } },
    });
    const agent2 = await put(agent(), file({ home: { ...home, decidedOn: { revision: rev } } }), '"v2"');
    expect(agent2.json()).toMatchObject({ message: expect.stringMatching(/only a reviewer decides/) });
  });

  it('reads a review stored before version 2 as version 2', async () => {
    const id = next();
    const legacy = {
      version: 1,
      product: 'Sample app',
      cases: {
        home: {
          decision: 'approved',
          decidedAt: '2026-12-13T08:00:00.000Z',
          decidedBy: 'admin',
          comments: [{ ...comment('c-1'), revision: '9b1c0d2e', at: '2026-12-13T09:30:00.000Z', by: 'admin' }],
        },
      },
    };
    db.prepare('INSERT INTO reviews (project_id, version, body, updated_at) VALUES (?, 3, ?, ?)').run(
      'sample-app',
      JSON.stringify(legacy),
      '2026-12-13T09:30:00.000Z',
    );
    const { etag, file: body } = await read(agent());
    expect(etag).toBe('"v3"');
    expect(body).toMatchObject({
      version: 2,
      cases: { home: { decidedOn: { revision: rev, shots: { [shot]: sha } }, comments: [{ revision: id }] } },
    });
  });

  it('reads a resolution stored with a label as the id of that revision, and keeps a label none has', async () => {
    const id = next();
    const resolved = (cid: string, revision: string) => ({
      ...comment(cid),
      at: '2026-12-13T08:00:00.000Z',
      by: 'admin',
      status: 'fixed',
      resolution: { revision, note: 'Darker.', at: '2026-12-13T08:30:00.000Z', by: 'token:push' },
    });
    const stored = file({ home: { comments: [resolved('c-1', '9b1c0d2e'), resolved('c-2', 'never-pushed')] } });
    db.prepare('INSERT INTO reviews (project_id, version, body, updated_at) VALUES (?, 4, ?, ?)').run(
      'sample-app',
      JSON.stringify(stored),
      '2026-12-13T09:30:00.000Z',
    );
    const { file: body } = await read(agent());
    expect(body.cases.home?.comments.map((c) => c.resolution?.revision)).toEqual([id, 'never-pushed']);
  });
});
