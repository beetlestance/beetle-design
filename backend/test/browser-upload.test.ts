/* Upload a bundle from the browser (decision 017): the upload routes take a session with CSRF on
   writes, run the same checks as a push, and show the upload in Home's activity. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkActivityResponse, checkUploadResponse } from '@beetle-design/contracts';
import { sampleBundle, sha256, type FixtureFile } from './fixture.js';
import { browserHeaders, testInstallation, untilSettled } from './installation.js';

const host = '127.0.0.1:4570';
let dir: string;
let app: ReturnType<typeof testInstallation>['app'];
let token: string;
let browser: Record<string, string>;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-browser-upload-'));
  ({ app, token } = testInstallation(dir, [host]));
  browser = await browserHeaders(app, host);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const listing = (files: FixtureFile[]) =>
  files.map((f) => ({ path: f.path, size: f.bytes.length, sha256: sha256(f.bytes) }));
const without = (key: string, headers = browser) =>
  Object.fromEntries(Object.entries(headers).filter(([k]) => k !== key));

const start = (files: FixtureFile[], headers: Record<string, string> = browser) =>
  app.inject({ method: 'POST', url: '/api/v1/uploads', headers, payload: { files: listing(files) } });

const put = (id: string, file: FixtureFile, headers: Record<string, string> = browser) =>
  app.inject({
    method: 'PUT',
    url: `/api/v1/uploads/${id}/blobs/${sha256(file.bytes)}?offset=0`,
    headers: { ...headers, 'content-type': 'application/octet-stream' },
    payload: Buffer.from(file.bytes),
  });

async function started(files: FixtureFile[]) {
  const res = await start(files);
  expect(res.statusCode).toBe(201);
  const body = checkUploadResponse(res.json());
  if (!body.ok) throw new Error(body.errors.join());
  return body.value;
}

async function activity() {
  const res = await app.inject({ url: '/api/v1/activity', headers: without('x-csrf-token') });
  const body = checkActivityResponse(res.json());
  if (!body.ok) throw new Error(body.errors.join());
  return body.value;
}

describe('upload from the browser', () => {
  it('publishes a bundle through a session, listed in activity while it arrives', async () => {
    const { files } = sampleBundle();
    const upload = await started(files);
    await put(upload.id, files[0] as FixtureFile);
    expect((await activity()).uploads[0]).toMatchObject({ id: upload.id, state: 'open', files: { received: 1 } });
    for (const file of files.slice(1)) expect((await put(upload.id, file)).json()).toMatchObject({ complete: true });
    const seal = await app.inject({ method: 'POST', url: `/api/v1/uploads/${upload.id}/seal`, headers: browser });
    expect(seal.statusCode).toBe(202);
    const status = await untilSettled(app, upload.id, without('x-csrf-token'));
    expect(status).toMatchObject({ state: 'sealed', project: { id: 'sample-app' } });
    expect((await activity()).uploads).toEqual([]);
  });

  it('meets the same checks as a push: a refusal keeps its reason in activity', async () => {
    const { files } = sampleBundle();
    const forged = files.map((f) => (f.path === 'manifest.json' ? { ...f, bytes: Buffer.from('{"no":1}') } : f));
    const upload = await started(forged);
    for (const file of forged) await put(upload.id, file);
    const seal = await app.inject({ method: 'POST', url: `/api/v1/uploads/${upload.id}/seal`, headers: browser });
    expect([seal.statusCode, seal.json().error]).toEqual([422, 'bundle_refused']);
    expect((await activity()).uploads[0]).toMatchObject({ id: upload.id, state: 'refused' });
  });

  it('refuses writes without the CSRF token, from another origin or from another site', async () => {
    const { files } = sampleBundle();
    const cases: [Record<string, string>, number, string][] = [
      [without('x-csrf-token'), 403, 'csrf_invalid'],
      [{ ...browser, 'x-csrf-token': 'x'.repeat(43) }, 403, 'csrf_invalid'],
      [{ ...browser, origin: 'http://evil.example' }, 403, 'csrf_invalid'],
      [{ ...browser, 'sec-fetch-site': 'cross-site' }, 403, 'cross_site'],
      [{ ...browser, cookie: 'bd_session=nope' }, 401, 'session_required'],
    ];
    for (const [headers, status, code] of cases) {
      const res = await start(files, headers);
      expect([res.statusCode, res.json().error]).toEqual([status, code]);
    }
    expect((await activity()).total).toBe(0);
  });

  it('keeps the push token: no credentials answer token_required, and Authorization never falls back', async () => {
    const { files } = sampleBundle();
    const none = await start(files, { host });
    expect([none.statusCode, none.json().error]).toEqual([401, 'token_required']);
    const wrong = await start(files, { ...browser, authorization: 'Bearer bdp_nope' });
    expect([wrong.statusCode, wrong.json().error]).toEqual([401, 'token_invalid']);
    const agent = await start(files, { host, authorization: `Bearer ${token}` });
    expect(agent.statusCode).toBe(201);
  });

  it('holds a session to the same size limits as a push', async () => {
    const { files } = sampleBundle();
    const upload = await started(files);
    const image = files[1] as FixtureFile;
    const big = await app.inject({
      method: 'PUT',
      url: `/api/v1/uploads/${upload.id}/blobs/${sha256(image.bytes)}?offset=0`,
      headers: { ...browser, 'content-type': 'application/octet-stream' },
      payload: Buffer.alloc(8 * 1024 * 1024 + 1),
    });
    expect([big.statusCode, big.json().error]).toEqual([413, 'body_too_large']);
    const huge = [{ path: 'manifest.json', size: 17 * 1024 * 1024, sha256: 'a'.repeat(64) }];
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/uploads',
      headers: browser,
      payload: { files: huge },
    });
    expect([res.statusCode, res.json().error]).toEqual([422, 'bundle_refused']);
  });
});
