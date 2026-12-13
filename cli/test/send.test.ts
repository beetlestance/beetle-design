/* push's sender (decision 018): small files in batches, large ones in chunks, four requests in
   flight, a failure stops new work, and a lost answer is retried per request. */
import { createHash } from 'node:crypto';
import type { Check } from '@beetle-design/contracts';
import { client, type Client } from '../src/client.js';
import { sendFiles, type Hashed } from '../src/send.js';

const file = (name: string, size: number): Hashed => {
  const bytes = new Uint8Array(size).fill(name.charCodeAt(0));
  return { path: name, size, source: { bytes }, sha256: createHash('sha256').update(bytes).digest('hex') };
};

interface Seen {
  method: string;
  path: string;
  size: number;
}

/** A fake installation that answers after a tick and records how many requests overlap. */
function recording(fail?: (path: string) => boolean) {
  const seen: Seen[] = [];
  let open = 0;
  let most = 0;
  const api: Client = {
    call: async <T>(method: string, path: string, check: Check<T>, body?: unknown) => {
      open++;
      most = Math.max(most, open);
      const bytes = body as Uint8Array;
      seen.push({ method, path, size: bytes.length });
      await new Promise((r) => setTimeout(r, 5));
      open--;
      if (fail?.(path)) throw new Error('refused');
      const answer = path.endsWith('/batch')
        ? { files: new DataView(bytes.buffer).getUint32(0), bytes: bytes.length }
        : { sha256: 'a'.repeat(64), offset: 0, size: 1, complete: true };
      const checked = check(answer);
      if (!checked.ok) throw new Error(checked.errors.join());
      return checked.value;
    },
    exchange: () => Promise.reject(new Error('unused')),
  };
  return { api, seen, most: () => most };
}

const target = { upload: 'u'.repeat(32), chunkSize: 8 * 1024 * 1024, batch: { bytes: 8 * 1024 * 1024, files: 1000 } };

describe('sending the missing files', () => {
  it('packs small files into batches, chunks large ones, with four requests in flight', async () => {
    const small = Array.from({ length: 2500 }, (_, i) => file(`s${i}`, 1000));
    const mid = Array.from({ length: 10 }, (_, i) => file(`m${i}`, 1024 * 1024));
    const large = [file('L1', 2 * 1024 * 1024), file('L2', 3 * 1024 * 1024)];
    const { api, seen, most } = recording();
    const done: number[] = [];
    await sendFiles(api, target, [...small, ...mid, ...large], (files) => done.push(files));
    const batches = seen.filter((s) => s.path.endsWith('/batch'));
    // 1,000 files, 1,000 files, 500 files and seven 1 MiB files, then three 1 MiB files.
    expect(batches).toHaveLength(4);
    expect(batches.every((b) => b.size <= 8 * 1024 * 1024)).toBe(true);
    expect(seen.filter((s) => s.path.includes('/blobs/')).length).toBe(2);
    expect(most()).toBe(4);
    expect(done.reduce((a, b) => a + b, 0)).toBe(2512);
  });

  it('chunks every file when the installation does not offer batches', async () => {
    const { api, seen } = recording();
    await sendFiles(api, { ...target, batch: undefined }, [file('a', 3), file('b', 4)], () => undefined);
    expect(seen.map((s) => s.method)).toEqual(['PUT', 'PUT']);
  });

  it('stops starting new requests after a failure and reports it', async () => {
    const files = Array.from({ length: 20 }, (_, i) => file(`x${i}`, 2 * 1024 * 1024));
    const { api, seen } = recording((path) => path.includes(files[0]?.sha256 as string));
    await expect(sendFiles(api, target, files, () => undefined)).rejects.toThrow('refused');
    expect(seen.length).toBeLessThan(files.length);
  });

  it('retries a batch whose answer was lost, as any request', async () => {
    const real = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      if (calls === 1) throw new Error('socket hang up');
      return new Response(JSON.stringify({ files: 2, bytes: 7 }), { status: 200 });
    }) as typeof fetch;
    try {
      const api = client(new URL('http://127.0.0.1:1'), 'bdp_x', () => Promise.resolve());
      await sendFiles(api, target, [file('a', 3), file('b', 4)], () => undefined);
      expect(calls).toBe(2);
    } finally {
      globalThis.fetch = real;
    }
  });
});
