/* POST /api/v1/imports/{format} (decision 020): credentials, the three formats, dry run, hostile
   archives, size limits, one import at a time, and a staging folder that never stays behind. */
import { mkdtempSync, readdirSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { PassThrough, Readable } from 'node:stream';
import { checkImportResponse } from '@beetle-design/contracts';
import { sweepImports } from '../src/adapters/imports/fs-importer.js';
import { png, sampleBundle } from './fixture.js';
import { browserHeaders, testInstallation, untilSettled } from './installation.js';
import { zip, zipFiles } from './zip.js';

const host = '127.0.0.1:4570';
let dir: string;
let installation: ReturnType<typeof testInstallation>;
let bearer: Record<string, string>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-imports-'));
  installation = testInstallation(dir, [host]);
  bearer = { host, authorization: `Bearer ${installation.token}` };
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const post = (format: string, body: Buffer | Readable, query = '', headers = bearer, app = installation.app) =>
  app.inject({
    method: 'POST',
    url: `/api/v1/imports/${format}${query}`,
    headers: { ...headers, 'content-type': 'application/zip' },
    payload: body,
  });

const leftovers = () => readdirSync(join(dir, 'staging')).filter((name) => name.startsWith('import-'));
const count = (table: string) =>
  (installation.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

async function imported(res: Awaited<ReturnType<typeof post>>) {
  expect(res.statusCode).toBe(202);
  const body = checkImportResponse(res.json());
  if (!body.ok) throw new Error(body.errors.join('; '));
  const id = body.value.upload?.id as string;
  return { body: body.value, status: await untilSettled(installation.app, id, bearer) };
}

function folderFiles(root: string, prefix: string) {
  const entries = readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
  return entries.map((e) => {
    const full = join(e.parentPath, e.name);
    return { path: `${prefix}${relative(root, full)}`, bytes: readFileSync(full) };
  });
}

function beetleLabSuite() {
  const fixture = join(import.meta.dirname, 'fixtures', 'beetle-lab');
  const shots = [
    'scarab/overview/overview.visual.ts/overview-desktop.png',
    'scarab/overview/overview.visual.ts/overview-phone.png',
    'darkroom/runs/list.visual.ts/runs-empty-desktop.png',
  ].map((path, i) => ({ path: `visual/baselines/${path}`, bytes: png(path.includes('phone') ? 39 : 144, 90, i) }));
  const boards = [{ path: 'exports/overview.png', bytes: png(144, 90, 200) }];
  return [...folderFiles(fixture, 'visual/'), ...shots, ...boards];
}

describe('import credentials', () => {
  it('takes the push token, or a session with CSRF; nothing else', async () => {
    const archive = zipFiles(sampleBundle().files);
    expect((await post('bundle', archive, '', { host })).json()).toMatchObject({ error: 'token_required' });
    const browser = await browserHeaders(installation.app, host);
    const noCsrf = Object.fromEntries(Object.entries(browser).filter(([key]) => key !== 'x-csrf-token'));
    expect((await post('bundle', archive, '', noCsrf)).statusCode).toBe(403);
    const { status } = await imported(await post('bundle', archive, '', browser));
    expect(status).toMatchObject({ state: 'sealed', project: { id: 'sample-app' } });
  });
});

describe('import formats', () => {
  it('publishes a bundle, inside a top folder, under the project asked for', async () => {
    const { body, status } = await imported(
      await post('bundle', zipFiles(sampleBundle('r7').files, 'out/'), '?project=mine'),
    );
    expect(body.bundle).toMatchObject({ product: { name: 'Sample App', revision: 'r7' }, cases: 2, shots: 3 });
    expect(status).toMatchObject({ state: 'sealed', project: { id: 'mine' }, revision: { label: 'r7' } });
    expect(leftovers()).toEqual([]);
  });

  it('converts a Beetle Lab suite with boards from a folder inside the archive', async () => {
    const query = '?revision=abc123&boards=exports';
    const { body, status } = await imported(await post('beetle-lab', zipFiles(beetleLabSuite()), query));
    expect(body.bundle).toMatchObject({ product: { name: 'Beetle Lab', revision: 'abc123' }, shots: 3, boards: 2 });
    expect(body.notes).toContain('Boards matched for 1 case (1 board file).');
    expect(status).toMatchObject({ state: 'sealed', project: { id: 'beetle-lab' }, revision: { label: 'abc123' } });
  });

  it('converts Playwright snapshot folders, labelled with the UTC time when no revision is given', async () => {
    const snaps = 'shop/tests/home.spec.ts-snapshots/';
    const files = [
      { path: `${snaps}home-chromium-linux.png`, bytes: png(144, 90, 1) },
      { path: `${snaps}menu-chromium-linux.png`, bytes: png(144, 90, 2) },
    ];
    const { body, status } = await imported(await post('playwright', zipFiles(files)));
    expect(body.bundle.product.name).toBe('shop');
    expect(body.bundle.product.revision).toMatch(/^import-\d{8}T\d{6}Z$/);
    expect(status).toMatchObject({ state: 'sealed', revision: { summary: { cases: 2, shots: 2 } } });
  });

  it('answers a dry run with the counts and publishes nothing', async () => {
    const res = await post('bundle', zipFiles(sampleBundle().files), '?dryRun=true');
    expect(res.statusCode).toBe(200);
    const body = checkImportResponse(res.json());
    expect(body.ok && body.value).toMatchObject({
      dryRun: true,
      bundle: { product: { name: 'Sample App', revision: 'r1' }, cases: 2, shots: 3, boards: 1, files: 5 },
    });
    expect(body.ok && body.value.upload).toBeUndefined();
    expect([count('uploads'), count('blobs'), count('projects')]).toEqual([0, 0, 0]);
    expect(leftovers()).toEqual([]);
  });

  it('refuses options that do not fit the format, and a bundle the seal refuses', async () => {
    const archive = zipFiles(sampleBundle().files);
    const refusals: [string, string, string][] = [
      ['bundle', '?revision=x', 'leave out revision'],
      ['playwright', '?boards=x', 'Only a beetle-lab import takes boards'],
      ['tarball', '', 'The format must be one of'],
      ['bundle', '?dryRun=maybe', 'dryRun must be true or false'],
      ['bundle', '?project=../x', 'project must be'],
    ];
    for (const [format, query, sentence] of refusals) {
      const res = await post(format, archive, query);
      expect([res.statusCode, res.json().error, res.json().message]).toEqual([
        400,
        'invalid_request',
        expect.stringContaining(sentence),
      ]);
    }
    const lab = await post('beetle-lab', zipFiles(sampleBundle().files), '?boards=nowhere');
    expect([lab.statusCode, lab.json().error]).toEqual([422, 'archive_refused']);
    const missing = await post('bundle', zip([{ name: 'readme.txt', data: Buffer.from('hi') }]));
    expect([missing.statusCode, missing.json().error]).toEqual([422, 'bundle_refused']);
    expect(missing.json().message).not.toContain(dir);
    const { files } = sampleBundle();
    const forged = files.map((f) => (f.path === 'shots/home-phone.png' ? { ...f, bytes: png(8, 12, 99) } : f));
    const sealed = await post('bundle', zipFiles(forged));
    expect([sealed.statusCode, sealed.json().error]).toEqual([422, 'bundle_refused']);
    expect(installation.db.prepare('SELECT state FROM uploads').all()).toEqual([{ state: 'refused' }]);
    expect(leftovers()).toEqual([]);
  });
});

const data = Buffer.from('x'.repeat(64));
const hostile: [string, Buffer, RegExp][] = [
  [
    'zip slip',
    zip([{ name: '../evil.png', data }]),
    /“\.\.\/evil\.png” is refused: its path has an empty, “\.” or “\.\.” part\./,
  ],
  ['absolute path', zip([{ name: '/etc/evil', data }]), /“\/etc\/evil” is refused: its path is absolute\./],
  [
    'symbolic link',
    zip([{ name: 'link', data: Buffer.from('/etc/passwd'), mode: 0o120777 }]),
    /“link” is a symbolic link; links are refused\./,
  ],
  [
    'names differing in case',
    zip([
      { name: 'shots/a.png', data },
      { name: 'shots/A.png', data },
    ]),
    /“shots\/A\.png” is in the archive twice\./,
  ],
  ['encryption', zip([{ name: 'a.png', data, flags: 1 }]), /“a\.png” is encrypted; send a plain \.zip\./],
  ['ZIP64 marker', zip([{ name: 'a.png', data, size: 0xffffffff }]), /ZIP64 archives are not supported/],
  [
    'a declared size that lies',
    zip([{ name: 'a.png', data, size: 10 }]),
    /“a\.png” unpacks to more bytes than the archive says\./,
  ],
  [
    'a ratio bomb',
    zip([{ name: 'a.png', data: Buffer.alloc(2 * 1024 * 1024) }]),
    /“a\.png” unpacks to over 200 times its packed size/,
  ],
  ['an unknown method', zip([{ name: 'a.png', data, method: 12 }]), /packed with a method other than deflate/],
  ['not a zip', Buffer.from('plain text, not an archive'), /This file is not a \.zip archive\./],
];

describe('hostile archives', () => {
  it.each(hostile)('refuses %s with a sentence and leaves nothing behind', async (_name, archive, sentence) => {
    const res = await post('bundle', archive);
    expect([res.statusCode, res.json().error]).toEqual([422, 'archive_refused']);
    expect(res.json().message).toMatch(sentence);
    expect(leftovers()).toEqual([]);
    expect(count('uploads')).toBe(0);
  });

  it('refuses an archive of more than 40,001 files', async () => {
    const many = zip(Array.from({ length: 40_002 }, (_, n) => ({ name: `f${n}`, data: Buffer.from('a'), method: 0 })));
    const res = await post('bundle', many);
    expect(res.json()).toMatchObject({ error: 'archive_refused', message: expect.stringMatching(/40,002 files/) });
  });
});

describe('import limits', () => {
  it('refuses a body larger than the limit as it streams', async () => {
    mkdirSync(join(dir, 'small'));
    const small = testInstallation(join(dir, 'small'), [host], { archiveBytes: 1024 });
    const headers = { host, authorization: `Bearer ${small.token}` };
    const res = await post('bundle', Readable.from([Buffer.alloc(800), Buffer.alloc(800)]), '', headers, small.app);
    expect([res.statusCode, res.json().error]).toEqual([413, 'body_too_large']);
    expect(readdirSync(join(dir, 'small', 'staging'))).toEqual([]);
  });

  it('refuses a declared Content-Length over 4 GiB before reading any of it', async () => {
    await installation.app.listen({ host: '127.0.0.1', port: 0 });
    const { port } = installation.app.server.address() as { port: number };
    const answer = await new Promise<string>((resolve, reject) => {
      const socket = connect(port, '127.0.0.1', () =>
        socket.write(
          `POST /api/v1/imports/bundle HTTP/1.1\r\nHost: ${host}\r\nAuthorization: Bearer ${installation.token}\r\n` +
            `Content-Type: application/zip\r\nContent-Length: ${5 * 1024 ** 3}\r\n\r\n`,
        ),
      );
      let text = '';
      socket.on('data', (d) => (text += d)).on('error', reject);
      socket.on('close', () => resolve(text));
      setTimeout(() => socket.destroy(), 2000);
    });
    await installation.app.close();
    expect(answer).toMatch(/^HTTP\/1\.1 413/);
    expect(answer).toContain('"error":"body_too_large"');
  });

  it('refuses a second import while one is unpacking', async () => {
    const archive = zipFiles(sampleBundle().files);
    const slow = new PassThrough();
    const first = post('bundle', slow);
    slow.write(archive.subarray(0, 100));
    await new Promise((resolve) => setTimeout(resolve, 50));
    const second = await post('bundle', archive);
    expect([second.statusCode, second.json().error]).toEqual([409, 'import_busy']);
    slow.end(archive.subarray(100));
    await imported(await first);
    expect(leftovers()).toEqual([]);
  });

  it('removes import folders a crash left behind', async () => {
    mkdirSync(join(dir, 'staging', 'import-0123456789abcdef', 'files'), { recursive: true });
    mkdirSync(join(dir, 'staging', '0123456789abcdef0123456789abcdef'), { recursive: true });
    await sweepImports(dir);
    expect(readdirSync(join(dir, 'staging'))).toEqual(['0123456789abcdef0123456789abcdef']);
  });
});
