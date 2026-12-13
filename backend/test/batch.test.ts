/* Batches (decision 018): several whole small files in one request, parsed with strict bounds,
   each stored through the same path as a chunk, with the same credentials as every upload route. */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkActivityResponse, checkBatchResponse, checkUploadResponse } from '@beetle-design/contracts';
import { sampleBundle, sha256, type FixtureFile } from './fixture.js';
import { browserHeaders, testInstallation, untilSettled } from './installation.js';

const host = '127.0.0.1:4570';
let dir: string;
let app: ReturnType<typeof testInstallation>['app'];
let token: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-batch-'));
  ({ app, token } = testInstallation(dir, [host]));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const agent = () => ({ host, authorization: `Bearer ${token}` });

interface Part {
  sha: string;
  bytes: Uint8Array;
  /** Declared length, when a test lies about it. */
  length?: number;
}

/** Encodes a batch body: u32 count, then per file raw SHA-256, u32 length and bytes. */
function encode(parts: Part[], count = parts.length): Buffer {
  const pieces = [Buffer.alloc(4)];
  (pieces[0] as Buffer).writeUInt32BE(count);
  for (const part of parts) {
    const header = Buffer.alloc(36);
    Buffer.from(part.sha, 'hex').copy(header);
    header.writeUInt32BE(part.length ?? part.bytes.length, 32);
    pieces.push(header, Buffer.from(part.bytes));
  }
  return Buffer.concat(pieces);
}

const partOf = (file: FixtureFile): Part => ({ sha: sha256(file.bytes), bytes: file.bytes });

async function started(files: FixtureFile[], headers: Record<string, string> = agent()) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/uploads',
    headers,
    payload: { files: files.map((f) => ({ path: f.path, size: f.bytes.length, sha256: sha256(f.bytes) })) },
  });
  const body = checkUploadResponse(res.json());
  if (!body.ok) throw new Error(body.errors.join());
  return body.value;
}

const batch = (id: string, payload: Buffer, headers: Record<string, string> = agent()) =>
  app.inject({
    method: 'POST',
    url: `/api/v1/uploads/${id}/batch`,
    headers: { ...headers, 'content-type': 'application/octet-stream' },
    payload,
  });

const withoutCsrf = (headers: Record<string, string>) =>
  Object.fromEntries(Object.entries(headers).filter(([key]) => key !== 'x-csrf-token'));

const blobPath = (sha: string) => join(dir, 'blobs', 'sha256', sha.slice(0, 2), sha.slice(2, 4), sha);

describe('upload batches', () => {
  it('advertises batches and publishes a bundle sent in one batch', async () => {
    const { files } = sampleBundle();
    const upload = await started(files);
    expect(upload.batch).toEqual({ bytes: 8 * 1024 * 1024, files: 1000 });
    const res = await batch(upload.id, encode(files.map(partOf)));
    expect(res.statusCode).toBe(200);
    const total = files.reduce((sum, f) => sum + f.bytes.length, 0);
    expect(checkBatchResponse(res.json())).toEqual({ ok: true, value: { files: files.length, bytes: total } });
    for (const file of files) expect(readFileSync(blobPath(sha256(file.bytes)))).toEqual(Buffer.from(file.bytes));
    await app.inject({ method: 'POST', url: `/api/v1/uploads/${upload.id}/seal`, headers: agent() });
    expect(await untilSettled(app, upload.id, agent())).toMatchObject({ state: 'sealed' });
  });

  it('stores files exactly as the chunk route does, counts whole files in activity, and takes a retry', async () => {
    const { files } = sampleBundle();
    const upload = await started(files);
    const [first, second] = files as [FixtureFile, FixtureFile];
    const chunk = await app.inject({
      method: 'PUT',
      url: `/api/v1/uploads/${upload.id}/blobs/${sha256(first.bytes)}?offset=0`,
      headers: { ...agent(), 'content-type': 'application/octet-stream' },
      payload: Buffer.from(first.bytes.subarray(0, 10)),
    });
    expect(chunk.json()).toMatchObject({ offset: 10, complete: false });
    const body = encode([partOf(first), partOf(second)]);
    expect((await batch(upload.id, body)).statusCode).toBe(200);
    expect((await batch(upload.id, body)).json()).toMatchObject({ files: 2 });
    const browser = await browserHeaders(app, host);
    const reading = withoutCsrf(browser);
    const activity = checkActivityResponse((await app.inject({ url: '/api/v1/activity', headers: reading })).json());
    if (!activity.ok) throw new Error(activity.errors.join());
    expect(activity.value.uploads[0]?.files).toEqual({ received: 2, total: files.length });
    expect(readFileSync(blobPath(sha256(first.bytes)))).toEqual(Buffer.from(first.bytes));
  });

  it('refuses a body whose framing is wrong before storing anything', async () => {
    const { files } = sampleBundle();
    const upload = await started(files);
    const parts = files.slice(0, 2).map(partOf);
    const good = encode(parts);
    const cases: [Buffer, string][] = [
      [Buffer.alloc(2), 'shorter than its file count'],
      [encode([], 0), '1 to 1000 files'],
      [encode(parts, 1001), '1 to 1000 files'],
      [good.subarray(0, good.length - 1), 'cut short'],
      [good.subarray(0, 20), 'inside the header'],
      [Buffer.concat([good, Buffer.from([0])]), '1 bytes after its last file'],
      [encode(parts, 3), 'inside the header of file 3'],
      [encode([{ ...(parts[0] as Part), length: 0, bytes: new Uint8Array() }]), 'is empty'],
      [encode([{ ...(parts[0] as Part), bytes: (parts[0] as Part).bytes.subarray(1) }]), 'the upload lists'],
      [encode([parts[0] as Part, parts[0] as Part]), 'in the batch twice'],
    ];
    for (const [body, sentence] of cases) {
      const res = await batch(upload.id, body);
      expect([res.statusCode, res.json().error]).toEqual([400, 'invalid_batch']);
      expect(res.json().message).toContain(sentence);
    }
    expect(existsSync(join(dir, 'staging', upload.id))).toBe(false);
  });

  it('refuses a file not in the upload, a closed upload, and bytes that do not hash to their name', async () => {
    const { files } = sampleBundle();
    const upload = await started(files);
    const stranger = await batch(upload.id, encode([{ sha: 'a'.repeat(64), bytes: new Uint8Array([1]) }]));
    expect([stranger.statusCode, stranger.json().error]).toEqual([404, 'blob_not_in_upload']);
    const missing = await batch('b'.repeat(32), encode(files.slice(0, 1).map(partOf)));
    expect([missing.statusCode, missing.json().error]).toEqual([404, 'upload_not_found']);
    const image = files[1] as FixtureFile;
    const forged = Buffer.from(image.bytes);
    forged.writeUInt8(forged.readUInt8(forged.length - 1) ^ 0xff, forged.length - 1);
    const lie = await batch(upload.id, encode([{ sha: sha256(image.bytes), bytes: forged }]));
    expect([lie.statusCode, lie.json().error]).toEqual([422, 'hash_mismatch']);
    expect(existsSync(blobPath(sha256(image.bytes)))).toBe(false);
  });

  it('holds the body to 8 MiB and octet-stream', async () => {
    const { files } = sampleBundle();
    const upload = await started(files);
    const big = await batch(upload.id, Buffer.alloc(8 * 1024 * 1024 + 1));
    expect([big.statusCode, big.json().error]).toEqual([413, 'body_too_large']);
    const json = await app.inject({
      method: 'POST',
      url: `/api/v1/uploads/${upload.id}/batch`,
      headers: agent(),
      payload: { files: [] },
    });
    expect(json.statusCode).toBe(415);
  });

  it('takes the push token or a session with CSRF, as every upload route does', async () => {
    const { files } = sampleBundle();
    const upload = await started(files);
    const body = encode(files.slice(0, 1).map(partOf));
    const none = await batch(upload.id, body, { host });
    expect([none.statusCode, none.json().error]).toEqual([401, 'token_required']);
    const wrong = await batch(upload.id, body, { host, authorization: 'Bearer bdp_nope' });
    expect([wrong.statusCode, wrong.json().error]).toEqual([401, 'token_invalid']);
    const browser = await browserHeaders(app, host);
    const noCsrf = withoutCsrf(browser);
    const forged = await batch(upload.id, body, noCsrf);
    expect([forged.statusCode, forged.json().error]).toEqual([403, 'csrf_invalid']);
    const cross = await batch(upload.id, body, { ...browser, 'sec-fetch-site': 'cross-site' });
    expect([cross.statusCode, cross.json().error]).toEqual([403, 'cross_site']);
    expect((await batch(upload.id, body, browser)).statusCode).toBe(200);
  });
});
