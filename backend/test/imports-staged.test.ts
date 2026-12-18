/* Staged imports: a dry run with keep=true is kept under staging/ and published once with
   POST /api/v1/imports/staged/{id}, without the archive being sent again. Single use, 15
   minutes, owner only, at most three kept; 404 unknown, 410 expired or used, 409 while busy. */
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough, type Readable } from 'node:stream';
import { checkImportResponse } from '@beetle-design/contracts';
import { admitsRole } from '../src/adapters/http/route-access.js';
import { sweepImports } from '../src/adapters/imports/fs-importer.js';
import { png } from './fixture.js';
import { browserHeaders, testInstallation, untilSettled } from './installation.js';
import { zipFiles } from './zip.js';

const host = '127.0.0.1:4570';
let dir: string;
let installation: ReturnType<typeof testInstallation>;
let bearer: Record<string, string>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-staged-'));
  installation = testInstallation(dir, [host]);
  bearer = { host, authorization: `Bearer ${installation.token}` };
});
afterEach(() => {
  vi.useRealTimers();
  rmSync(dir, { recursive: true, force: true });
});

const snaps = 'visual-dist/tests/home.spec.ts-snapshots/';
const archive = (shade = 1) =>
  zipFiles([
    { path: `${snaps}home-chromium-linux.png`, bytes: png(144, 90, shade) },
    { path: `${snaps}menu-chromium-linux.png`, bytes: png(144, 90, shade + 1) },
  ]);

const check = (body: Buffer | Readable, query = '?dryRun=true&keep=true&project=visual-dist&revision=r1') =>
  installation.app.inject({
    method: 'POST',
    url: `/api/v1/imports/playwright${query}`,
    headers: { ...bearer, 'content-type': 'application/zip' },
    payload: body,
  });

const publish = (id: string, headers = bearer) =>
  installation.app.inject({ method: 'POST', url: `/api/v1/imports/staged/${id}`, headers });

const kept = () =>
  existsSync(join(dir, 'staging')) ? readdirSync(join(dir, 'staging')).filter((n) => n.startsWith('import-')) : [];

async function staged(body = archive()) {
  const res = await check(body);
  expect(res.statusCode).toBe(200);
  const parsed = checkImportResponse(res.json());
  if (!parsed.ok) throw new Error(parsed.errors.join('; '));
  if (!parsed.value.staged) throw new Error('no staged id');
  return { body: parsed.value, id: parsed.value.staged.id };
}

describe('staged imports', () => {
  it('keeps a checked dry run and publishes it once, without the archive', async () => {
    const before = Date.now();
    const { body, id } = await staged();
    expect(body).toMatchObject({ dryRun: true, bundle: { cases: 2, shots: 2, product: { revision: 'r1' } } });
    expect(body.upload).toBeUndefined();
    const expires = Date.parse(body.staged?.expiresAt ?? '');
    expect(expires - before).toBeGreaterThanOrEqual(15 * 60 * 1000 - 1000);
    expect(expires - before).toBeLessThanOrEqual(15 * 60 * 1000 + 5000);
    expect(kept()).toHaveLength(1);

    const res = await publish(id, await browserHeaders(installation.app, host));
    expect(res.statusCode).toBe(202);
    const answer = checkImportResponse(res.json());
    expect(answer.ok && answer.value).toMatchObject({ dryRun: false, archive: body.archive, bundle: body.bundle });
    const upload = answer.ok ? (answer.value.upload?.id ?? '') : '';
    const status = await untilSettled(installation.app, upload, bearer);
    expect(status).toMatchObject({ state: 'sealed', project: { id: 'visual-dist' }, revision: { label: 'r1' } });
    expect(kept()).toEqual([]);

    const again = await publish(id);
    expect([again.statusCode, again.json().error]).toEqual([410, 'staged_import_gone']);
  });

  it('answers 404 for an id it never kept and 400 for a malformed one', async () => {
    const unknown = await publish('a'.repeat(32));
    expect([unknown.statusCode, unknown.json().error]).toEqual([404, 'staged_import_not_found']);
    expect((await publish('not-an-id')).statusCode).toBe(400);
  });

  it('refuses keep without dryRun, before reading the archive', async () => {
    const res = await check(archive(), '?keep=true');
    expect([res.statusCode, res.json().message]).toEqual([400, expect.stringContaining('keep=true needs dryRun=true')]);
    expect(kept()).toEqual([]);
  });

  it('expires after 15 minutes: 410, and the folder is removed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T05:30:00Z'));
    const { body, id } = await staged();
    expect(body.staged?.expiresAt).toBe('2026-12-18T05:45:00.000Z');
    vi.setSystemTime(new Date('2026-12-18T05:45:00Z'));
    const res = await publish(id);
    expect([res.statusCode, res.json().error]).toEqual([410, 'staged_import_gone']);
    expect(kept()).toEqual([]);
    expect(installation.db.prepare('SELECT COUNT(*) AS n FROM uploads').get()).toEqual({ n: 0 });
  });

  it('answers 409 while another import unpacks, and the check stays usable', async () => {
    const { id } = await staged();
    const slow = new PassThrough();
    const other = check(slow, '?dryRun=true');
    const bytes = archive(5);
    slow.write(bytes.subarray(0, 100));
    await new Promise((resolve) => setTimeout(resolve, 50));
    const busy = await publish(id);
    expect([busy.statusCode, busy.json().error]).toEqual([409, 'import_busy']);
    slow.end(bytes.subarray(100));
    expect((await other).statusCode).toBe(200);
    expect((await publish(id)).statusCode).toBe(202);
  });

  it('keeps at most three: a fourth removes the oldest, which answers 410', async () => {
    const ids = [];
    for (const shade of [1, 3, 5, 7]) ids.push((await staged(archive(shade))).id);
    expect(kept()).toHaveLength(3);
    expect((await publish(ids[0] as string)).statusCode).toBe(410);
    expect((await publish(ids[3] as string)).statusCode).toBe(202);
  });

  it('is the owner’s: a Viewer session is never admitted, and a restart forgets every id', async () => {
    expect(admitsRole('POST', '/api/v1/imports/staged/:id', 'viewer')).toBe(false);
    expect(admitsRole('POST', '/api/v1/imports/staged/:id', 'owner')).toBe(true);
    expect((await publish('b'.repeat(32), { host })).json()).toMatchObject({ error: 'token_required' });
    const { id } = await staged();
    await sweepImports(dir);
    expect(kept()).toEqual([]);
    const restarted = testInstallation(dir, [host]);
    const headers = { host, authorization: `Bearer ${restarted.token}` };
    const res = await restarted.app.inject({ method: 'POST', url: `/api/v1/imports/staged/${id}`, headers });
    expect(res.statusCode).toBe(404);
  });
});
