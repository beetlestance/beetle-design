import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import {
  checkCommentExportReport,
  checkCommentExportResponse,
  type CommentExportReport,
  type CommentExportResponse,
} from '@beetle-design/contracts';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { sqlitePushTokens } from '../src/adapters/sqlite/push-tokens.js';
import { sqliteReviewStore } from '../src/adapters/sqlite/review-store.js';
import { linkOf, type ExportItem } from '../src/domain/comment-export.js';
import { wire } from '../src/bootstrap/wiring.js';
import { browserHeaders, seedRevision, type SeedShot } from './installation.js';

const host = '127.0.0.1:4570';
const origin = `http://${host}`;
const sha = 'a'.repeat(64);
const gone = 'f'.repeat(32);
const path = '/api/v1/projects/sample-app/comment-export';
let dir: string;
let db: DatabaseSync;
let app: ReturnType<typeof wire>;
let token: string;
let r1: string;
let r2: string;

const shot = (caseId: string): SeedShot => ({
  id: `light:${caseId}-desktop`,
  case: caseId,
  sha256: sha,
  skin: 'light',
  viewport: 'desktop',
});
const manifest = (cases: [string, string][]) => ({
  skins: [{ id: 'light', label: 'Light' }],
  viewports: [{ id: 'desktop', label: 'Desktop', width: 1280 }],
  cases: cases.map(([id, section]) => ({ id, section, title: id, status: 'captured', expectedViewports: ['desktop'] })),
});

type Extra = Record<string, unknown>;
const comment = (id: string, revision: string, caseId: string, status: string, extra: Extra = {}) => ({
  id,
  revision,
  shot: `light:${caseId}-desktop`,
  sha256: sha,
  pin: { x: 10, y: 20 },
  text: `Comment ${id}.`,
  status,
  at: '2026-12-14T00:00:00.000Z',
  by: 'admin',
  ...(status === 'fixed' || status === 'resolved' || status === 'reopened'
    ? { resolution: { revision: r2, note: 'Done.' } }
    : {}),
  ...extra,
});

/** Mixed states over two revisions, a removed revision, a missing capture and a case the newer
    revision no longer has. */
async function seedReview(texts: Record<string, string> = {}) {
  const c = (id: string, revision: string, caseId: string, status: string, extra: Extra = {}) =>
    comment(id, revision, caseId, status, { ...extra, ...(texts[id] ? { text: texts[id] } : {}) });
  const file = {
    version: 2,
    product: 'Sample app',
    cases: {
      inbox: {
        comments: [
          c('c-reopened', r2, 'inbox', 'reopened'),
          c('c-earlier', r1, 'inbox', 'open', { by: 'user:00000000deadbeef' }),
          c('c-resolved', r1, 'inbox', 'resolved'),
        ],
      },
      'old-case': { comments: [c('c-old', r1, 'old-case', 'open')] },
      settings: {
        comments: [c('c-open', r2, 'settings', 'open', { by: 'local' }), c('c-fixed', r2, 'settings', 'fixed')],
      },
      'sign-in': {
        comments: [
          c('c-removed', gone, 'sign-in', 'open'),
          c('c-missing', r1, 'sign-in', 'open', { shot: 'light:gone-desktop' }),
        ],
      },
    },
  };
  expect(await sqliteReviewStore(db).write('sample-app', 0, file as never, '2026-12-14T00:00:00.000Z')).toBe(true);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-export-'));
  db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  token = sqlitePushTokens(db).replace('2026-12-13T00:00:00.000Z');
  app = wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host] });
  r1 = seedRevision(db, '1.0.0', {
    dataDir: dir,
    at: '2026-12-13T00:00:00.000Z',
    shots: ['inbox', 'sign-in', 'settings', 'old-case'].map(shot),
    manifest: manifest([
      ['inbox', 'Main'],
      ['settings', 'Account'],
      ['sign-in', 'Main'],
      ['old-case', 'Main'],
    ]),
  });
  r2 = seedRevision(db, '1.1.0', {
    dataDir: dir,
    at: '2026-12-14T00:00:00.000Z',
    shots: ['inbox', 'sign-in', 'settings'].map(shot),
    manifest: manifest([
      ['inbox', 'Main'],
      ['settings', 'Account'],
      ['sign-in', 'Main'],
    ]),
  });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const ref = (id: string) => `BD-${createHash('sha256').update(id).digest('hex').slice(0, 10)}`;

async function list(revision = 'latest'): Promise<CommentExportResponse> {
  const res = await app.inject({ url: `${path}?revision=${revision}`, headers: await browserHeaders(app, host) });
  expect(res.statusCode).toBe(200);
  const body = checkCommentExportResponse(res.json());
  if (!body.ok) throw new Error(body.errors.join('; '));
  return body.value;
}

async function post(payload: unknown, headers?: Record<string, string>) {
  return app.inject({
    method: 'POST',
    url: path,
    headers: headers ?? (await browserHeaders(app, host)),
    payload: payload as object,
  });
}

async function report(comments: string[], revision = 'latest'): Promise<CommentExportReport> {
  const res = await post({ revision, comments });
  expect(res.statusCode).toBe(200);
  const body = checkCommentExportReport(res.json());
  if (!body.ok) throw new Error(body.errors.join('; '));
  return body.value;
}

describe('comment export list', () => {
  it('lists open and reopened comments, current then earlier, in case order, and counts the rest', async () => {
    await seedReview();
    const body = await list();
    expect(body.project).toEqual({ id: 'sample-app', name: 'Sample app' });
    expect(body.revision).toEqual({ id: r2, label: '1.1.0' });
    expect(body.current.map((i) => i.id)).toEqual(['c-reopened', 'c-open']);
    expect(body.earlier.map((i) => i.id)).toEqual(['c-earlier', 'c-removed', 'c-missing', 'c-old']);
    expect(body.excluded).toBe(2);
    expect(body.current[0]).toEqual({
      id: 'c-reopened',
      ref: ref('c-reopened'),
      case: 'inbox',
      shot: 'light:inbox-desktop',
      revision: { id: r2, label: '1.1.0' },
      skin: 'Light',
      viewport: 'Desktop',
      pin: { x: 10, y: 20 },
      status: 'reopened',
      by: 'admin',
      text: 'Comment c-reopened.',
      removedRevision: false,
      missingCapture: false,
      plainText: false,
    });
    const removed = body.earlier.find((i) => i.id === 'c-removed');
    expect(removed).toMatchObject({ revision: { id: gone, label: 'ffffffff' }, removedRevision: true, skin: 'Light' });
    expect(body.earlier.find((i) => i.id === 'c-missing')).toMatchObject({ missingCapture: true, skin: null });
    // Each author once, by display name only: never an email or anything else of an account.
    expect(body.people).toEqual({
      admin: { name: 'Owner', kind: 'owner' },
      local: { name: 'Owner', kind: 'local' },
      'user:00000000deadbeef': { name: 'Former account', kind: 'former' },
    });
  });

  it('groups by the revision asked for', async () => {
    await seedReview();
    const body = await list(r1);
    expect(body.revision.label).toBe('1.0.0');
    expect(body.current.map((i) => i.id)).toEqual(['c-earlier', 'c-missing', 'c-old']);
    expect(body.earlier.map((i) => i.id)).toEqual(['c-reopened', 'c-removed', 'c-open']);
  });

  it('answers an empty list without a review, and 404 for an unknown revision', async () => {
    expect(await list()).toMatchObject({ current: [], earlier: [], excluded: 0 });
    const res = await app.inject({
      url: `${path}?revision=${'0'.repeat(32)}`,
      headers: await browserHeaders(app, host),
    });
    expect(res.statusCode).toBe(404);
    const bad = await app.inject({ url: `${path}?revision=1.0.0`, headers: await browserHeaders(app, host) });
    expect(bad.statusCode).toBe(400);
  });
});

describe('comment export report', () => {
  it('writes one deterministic Markdown report with links pinned to the original revision', async () => {
    await seedReview();
    const first = await report(['c-open', 'c-reopened', 'c-earlier']);
    const again = await report(['c-earlier', 'c-reopened', 'c-open']);
    expect(again.markdown).toBe(first.markdown);
    expect(first).toMatchObject({ comments: 3, cases: 2, warnings: [] });
    const link = (rev: string, c: string, id: string) =>
      `${origin}/projects/sample-app/review?revision=${rev}&case=${c}&shot=light%3A${c}-desktop&comment=${id}`;
    expect(first.markdown).toBe(
      [
        '## Design review: Sample app, revision 1.1.0',
        '',
        '3 comments, open and reopened, from revisions 1.1.0, 1.0.0.',
        'The links open Beetle Design and need access to it.',
        '',
        '### `inbox`',
        '',
        `- **${ref('c-reopened')}** · Reopened · Light · Desktop · pin 10, 20 · by Owner · [Open in Beetle Design](${link(r2, 'inbox', 'c-reopened')})`,
        '',
        '  > Comment c-reopened.',
        '',
        `- **${ref('c-earlier')}** · Open · Light · Desktop · pin 10, 20 · by Former account · revision 1.0.0 · [Open in Beetle Design](${link(r1, 'inbox', 'c-earlier')})`,
        '',
        '  > Comment c-earlier.',
        '',
        '### `settings`',
        '',
        `- **${ref('c-open')}** · Open · Light · Desktop · pin 10, 20 · by Owner · [Open in Beetle Design](${link(r2, 'settings', 'c-open')})`,
        '',
        '  > Comment c-open.',
        '',
      ].join('\n'),
    );
    expect((await report(['c-open'])).markdown).toContain('1 comment, open and reopened.\n');
  });

  it('exports a comment on a removed revision without a link, and a missing capture without its shot', async () => {
    await seedReview();
    const body = await report(['c-removed', 'c-missing']);
    expect(body.markdown).toContain(
      `- **${ref('c-removed')}** · Open · Light · Desktop · pin 10, 20 · by Owner · revision ffffffff (removed)\n  No link: the revision this comment was made on was removed.\n`,
    );
    expect(body.markdown).toContain(
      `shot \`light:gone-desktop\` · pin 10, 20 · by Owner · revision 1.0.0 · [Open in Beetle Design](${origin}/projects/sample-app/review?revision=${r1}&case=sign-in&comment=c-missing)\n  The capture is missing from revision 1.0.0: the link opens the case without it.\n`,
    );
    expect(body.warnings).toEqual([
      {
        tone: 'warn',
        text: `${ref('c-removed')}: the revision it was made on (ffffffff) was removed. It is exported without a link.`,
      },
      {
        tone: 'warn',
        text: `${ref('c-missing')}: capture light:gone-desktop is missing from revision 1.0.0. Its link opens the case without the capture.`,
      },
    ]);
  });

  it('ends a URL before the closing punctuation of its sentence', async () => {
    await seedReview({ 'c-open': 'See https://example.com/help, then (www.example.com/x). Done.' });
    const body = await report(['c-open']);
    expect(body.markdown).toContain('  > See `https://example.com/help`, then \\(`www.example.com/x`\\). Done.');
  });

  it('keeps comment text plain: Markdown escaped, mentions, links and issues in code spans, every line quoted', async () => {
    await seedReview({
      'c-open':
        'Ask @maria-k about https://example.com/a`b` and #12\r\n# Heading\n\n- item\n1. first\n![img](x) `code` <b>',
    });
    const body = await report(['c-open']);
    expect(body.markdown).toContain(
      [
        '  > Ask `@maria-k` about `https://example.com/a`\\`b\\` and `#12`',
        '  > \\# Heading',
        '  >',
        '  > \\- item',
        '  > 1\\. first',
        '  > \\!\\[img\\]\\(x\\) \\`code\\` \\<b\\>',
        '',
      ].join('\n'),
    );
    expect(body.warnings).toEqual([
      { tone: 'info', text: `${ref('c-open')}: a mention, link or image in the comment is exported as plain text.` },
    ]);
    expect((await list()).current.find((i) => i.id === 'c-open')?.plainText).toBe(true);
  });

  it('refuses fixed, resolved and unknown comments, and empty or oversized selections', async () => {
    await seedReview();
    for (const id of ['c-fixed', 'c-resolved', 'c-nobody']) {
      const res = await post({ revision: 'latest', comments: ['c-open', id] });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({
        error: 'comments_not_exportable',
        message: `Only open and reopened comments of this project can be exported; this one is not: ${id}.`,
      });
    }
    expect((await post({ revision: 'latest', comments: [] })).statusCode).toBe(400);
    const many = Array.from({ length: 1001 }, (_, i) => `c-${i}`);
    expect((await post({ revision: 'latest', comments: many })).json()).toMatchObject({ error: 'invalid_request' });
    expect((await post({ revision: 'latest', comments: ['c-open', 'c-open'] })).statusCode).toBe(400);
  });

  it('needs a session, and CSRF and the exact Origin for the report', async () => {
    await seedReview();
    expect((await app.inject({ url: `${path}?revision=latest`, headers: { host } })).statusCode).toBe(401);
    const agent = { host, authorization: `Bearer ${token}` };
    expect((await app.inject({ url: `${path}?revision=latest`, headers: agent })).statusCode).toBe(401);
    const noCsrf = await browserHeaders(app, host);
    delete noCsrf['x-csrf-token'];
    expect((await post({ revision: 'latest', comments: ['c-open'] }, noCsrf)).json()).toMatchObject({
      error: 'csrf_invalid',
    });
    const otherOrigin = { ...(await browserHeaders(app, host)), origin: 'http://example.com' };
    expect((await post({ revision: 'latest', comments: ['c-open'] }, otherOrigin)).statusCode).toBe(403);
  });

  it('leaves the review and its version as they were', async () => {
    await seedReview();
    const headers = await browserHeaders(app, host);
    const review = () => app.inject({ url: '/api/v1/projects/sample-app/revisions/latest/review.json', headers });
    const before = await review();
    await list();
    await report(['c-open', 'c-earlier']);
    const after = await review();
    expect(after.headers.etag).toBe(before.headers.etag);
    expect(after.body).toBe(before.body);
  });
});

describe('comment export links', () => {
  const item = (id: string, extra: Partial<ExportItem> = {}): ExportItem => ({
    id,
    ref: 'BD-0123456789',
    case: 'inbox',
    shot: 'light:inbox-desktop',
    revision: { id: 'a'.repeat(32), label: '1.0.0' },
    skin: 'Light',
    viewport: 'Desktop',
    status: 'open',
    by: 'admin',
    text: 'Synthetic comment.',
    removedRevision: false,
    missingCapture: false,
    plainText: false,
    ...extra,
  });
  const links = { origin: 'https://design.example.com', project: 'app one' };

  it('opens the comment, its id URL-encoded, after the revision, case and shot', () => {
    expect(linkOf(item('agent:fix.1'), links)).toBe(
      `https://design.example.com/projects/app%20one/review?revision=${'a'.repeat(32)}&case=inbox&shot=light%3Ainbox-desktop&comment=agent%3Afix.1`,
    );
    expect(linkOf(item('c-1', { missingCapture: true }), links)).toBe(
      `https://design.example.com/projects/app%20one/review?revision=${'a'.repeat(32)}&case=inbox&comment=c-1`,
    );
    expect(linkOf(item('c-1', { removedRevision: true }), links)).toBeUndefined();
  });
});
