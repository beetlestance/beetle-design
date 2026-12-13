import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { sampleBundle } from '@beetle-design/backend/fixture';
import { testInstallation } from '@beetle-design/backend/installation';
import { readBundle } from '../src/adapters/bundle.js';
import { client, InstallationError } from '../src/client.js';
import type { Client } from '../src/client.js';
import { describe as summary, push, type Waiting } from '../src/push.js';

const quick: Waiting = { sleep: () => new Promise((r) => setTimeout(r, 5)), every: 5 };

let dir: string;
let base: URL;
let token: string;
let close: () => Promise<void>;

const freePort = () =>
  new Promise<number>((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });

function writeBundle(folder: string, revision: string) {
  for (const file of sampleBundle(revision).files) {
    mkdirSync(dirname(join(folder, file.path)), { recursive: true });
    writeFileSync(join(folder, file.path), file.bytes);
  }
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-cli-'));
  const port = await freePort();
  const installation = testInstallation(dir, [`127.0.0.1:${port}`]);
  const app = installation.app;
  token = installation.token;
  await app.listen({ host: '127.0.0.1', port });
  base = new URL(`http://127.0.0.1:${port}`);
  close = () => app.close();
});
afterEach(async () => {
  await close();
  rmSync(dir, { recursive: true, force: true });
});

describe('beetle-design push', () => {
  it('pushes a bundle folder, then sends only what changed', async () => {
    const folder = join(dir, 'bundle');
    writeBundle(folder, 'r1');
    const lines: string[] = [];
    const first = await push(client(base, token), await readBundle(folder), (l) => lines.push(l), undefined, quick);
    expect(lines).toContain('The installation needs 5 of 5 files (0.0 MB).');
    expect(summary(first)).toContain('3 shots (1 expected shot missing)');
    writeBundle(folder, 'r2');
    lines.length = 0;
    const second = await push(client(base, token), await readBundle(folder), (l) => lines.push(l), undefined, quick);
    expect(lines).toContain('The installation needs 1 of 5 files (0.0 MB).');
    expect(second.revision.label).toBe('r2');
  });

  it('stops before sending when the manifest breaks the schema or names a missing file', async () => {
    const folder = join(dir, 'bad');
    mkdirSync(folder);
    writeFileSync(join(folder, 'manifest.json'), JSON.stringify({ version: 2 }));
    await expect(readBundle(folder)).rejects.toThrow(/manifest\.json breaks the schema/);
    writeBundle(folder, 'r1');
    rmSync(join(folder, 'shots/home-phone.png'));
    await expect(readBundle(folder)).rejects.toThrow(/names shots\/home-phone\.png/);
  });

  it('reports a refused token with its code', async () => {
    const folder = join(dir, 'bundle');
    writeBundle(folder, 'r1');
    const attempt = push(client(base, `bdp_${'x'.repeat(43)}`), await readBundle(folder), () => undefined);
    await expect(attempt).rejects.toMatchObject({ code: 'token_invalid' });
    await expect(attempt).rejects.toBeInstanceOf(InstallationError);
  });

  it('reports decoding progress, then the refusal the installation found while checking', async () => {
    const folder = join(dir, 'bundle');
    writeBundle(folder, 'r1');
    const id = 'a'.repeat(32);
    const answers: unknown[] = [
      { id, missing: [], chunkSize: 8 },
      { id, state: 'checking', images: { checked: 0, total: 20 } },
      { id, state: 'checking', images: { checked: 1, total: 20 } },
      { id, state: 'checking', images: { checked: 2, total: 20 } },
      { id, state: 'checking', images: { checked: 9, total: 20 } },
      { id, state: 'refused', reason: 'shots/a.png could not be decoded: vipspng: libpng read error.' },
    ];
    const fake: Client = {
      call: async (_method, _path, check) => {
        const checked = check(answers.shift());
        if (!checked.ok) throw new Error(checked.errors.join());
        return checked.value;
      },
      exchange: () => Promise.reject(new Error('push does not exchange headers')),
    };
    const lines: string[] = [];
    const attempt = push(fake, await readBundle(folder), (l) => lines.push(l), undefined, quick);
    await expect(attempt).rejects.toMatchObject({
      code: 'bundle_refused',
      message: expect.stringMatching(/could not be decoded/),
    });
    expect(lines.filter((l) => l.startsWith('Decoded'))).toEqual([
      'Decoded 0 of 20 images and made thumbnails.',
      'Decoded 2 of 20 images and made thumbnails.',
      'Decoded 9 of 20 images and made thumbnails.',
    ]);
  });
});
