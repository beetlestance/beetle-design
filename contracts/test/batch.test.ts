import { encodeBatch, inFlight, planSends, smallFileBytes } from '../src/index.js';

describe('batch wire format and planning', () => {
  it('encodes a count, then per file its raw hash, length and bytes', () => {
    const sha = 'ab'.repeat(32);
    const body = encodeBatch([{ sha256: sha, bytes: new Uint8Array([7, 8, 9]) }]);
    expect(Array.from(body.subarray(0, 4))).toEqual([0, 0, 0, 1]);
    expect(Array.from(body.subarray(4, 36))).toEqual(Array(32).fill(0xab));
    expect(Array.from(body.subarray(36))).toEqual([0, 0, 0, 3, 7, 8, 9]);
    expect(() => encodeBatch([{ sha256: 'nope', bytes: new Uint8Array(1) }])).toThrow('Not a SHA-256');
  });

  it('packs small files within the body and file limits and chunks the rest', () => {
    const files = [{ size: 10 }, { size: 10 }, { size: smallFileBytes + 1 }, { size: 10 }, { size: 60 }];
    const tasks = planSends(files, { bytes: 4 + 2 * 46, files: 2 });
    expect(tasks.map((t) => (t.kind === 'batch' ? t.files.length : 'chunks'))).toEqual(['chunks', 2, 'chunks', 1]);
    expect(planSends(files).every((t) => t.kind === 'chunks')).toBe(true);
  });

  it('keeps at most the given number in flight and throws the first failure', async () => {
    let open = 0;
    let most = 0;
    const started: number[] = [];
    const run = inFlight([1, 2, 3, 4, 5, 6, 7, 8], 3, async (n) => {
      started.push(n);
      most = Math.max(most, ++open);
      await new Promise((r) => setTimeout(r, 2));
      open--;
      if (n === 2) throw new Error('two');
    });
    await expect(run).rejects.toThrow('two');
    expect(most).toBe(3);
    expect(started.length).toBeLessThan(8);
  });
});
