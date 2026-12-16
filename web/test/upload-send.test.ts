// @vitest-environment jsdom
/* Sending a read .zip (decision 018): small files several to a batch, a large one in chunks, a
   lost answer retried, and progress counted in whole files. */
import { createHash } from 'node:crypto';
import { fileSource, readBundle } from '../src/features/home/upload/bundle.js';
import { sendBundle } from '../src/features/home/upload/send.js';
import { json, mockApi } from './helpers.js';
import { bytes, zip } from './zip-builder.js';

const id = 'e'.repeat(32);
const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
const shots = [1, 2, 3].map((n) => new Uint8Array(2000).fill(n));
const large = new Uint8Array(1024 * 1024 + 5).map((_, i) => i % 251);
const manifest = bytes('{"product":{"name":"Scarab"}}');
const archive = zip([
  { name: 'manifest.json', data: manifest },
  ...shots.map((data, n) => ({ name: `shots/${n}.png`, data, method: 0 as const })),
  { name: 'boards/big.png', data: large, method: 0 },
]);

/** The files a batch body carries, by hash. */
function decode(body: Uint8Array): Map<string, number> {
  const view = new DataView(body.buffer, body.byteOffset, body.byteLength);
  const files = new Map<string, number>();
  let at = 4;
  for (let n = 0; n < view.getUint32(0); n++) {
    const sha = Buffer.from(body.subarray(at, at + 32)).toString('hex');
    const length = view.getUint32(at + 32);
    expect(hash(body.subarray(at + 36, at + 36 + length))).toBe(sha);
    files.set(sha, length);
    at += 36 + length;
  }
  expect(at).toBe(body.length);
  return files;
}

describe('sending a bundle', () => {
  it('batches small files, chunks a large one, retries a lost answer and counts whole files', async () => {
    const small = [manifest, ...shots];
    const missing = [...small, large].map(hash);
    const batches: Map<string, number>[] = [];
    const chunks: string[] = [];
    const batchAnswer = (init: RequestInit) => {
      batches.push(decode(init.body as Uint8Array));
      return json({ files: 4, bytes: 1 });
    };
    mockApi({
      'GET /api/v1/session': () =>
        json({
          csrf: 'k'.repeat(43),
          expiresAt: '2026-12-13T13:00:00Z',
          access: 'local',
          role: 'owner',
          account: { kind: 'local', name: 'Owner', email: null, provider: null },
        }),
      'POST /api/v1/uploads': () =>
        json({ id, missing, chunkSize: 8 * 1024 * 1024, batch: { bytes: 8 * 1024 * 1024, files: 1000 } }, 201),
      [`POST /api/v1/uploads/${id}/batch`]: [() => json({ error: 'internal_error', message: 'x' }, 503), batchAnswer],
      [`PUT /api/v1/uploads/${id}/blobs/${hash(large)}?offset=0`]: () => {
        chunks.push(hash(large));
        return json({ sha256: hash(large), offset: large.length, size: large.length, complete: true });
      },
      [`POST /api/v1/uploads/${id}/seal`]: () => json({ id, state: 'refused', reason: 'test stops here' }, 202),
    });
    const source = fileSource(new File([archive as Uint8Array<ArrayBuffer>], 'scarab.zip'));
    const files = await readBundle(source, () => undefined);
    const progress: number[] = [];
    const status = await sendBundle(source, files, {
      started: () => undefined,
      sent: (sent) => progress.push(sent),
      retryAfter: 1,
    });
    expect(status.state).toBe('refused');
    expect(batches).toHaveLength(1);
    expect([...(batches[0] as Map<string, number>).keys()].sort()).toEqual(small.map(hash).sort());
    expect(chunks).toEqual([hash(large)]);
    const smallBytes = small.reduce((sum, f) => sum + f.length, 0);
    const whole = [0, smallBytes, large.length, smallBytes + large.length];
    expect(progress.every((p) => whole.includes(p))).toBe(true);
    expect(progress.at(-1)).toBe(smallBytes + large.length);
  });
});
