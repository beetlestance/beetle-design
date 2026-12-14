import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ReviewFile } from '@beetle-design/contracts';
import { browserHeaders, seedRevision, testInstallation } from '@beetle-design/backend/installation';
import { client, InstallationError } from '../src/client.js';
import { pullReview, pushReview, type ReviewTarget } from '../src/review.js';

let dir: string;
let base: URL;
let token: string;
let close: () => Promise<void>;
let reviewerWrite: (body: object, ifMatch: string) => Promise<number>;
let target: ReviewTarget;
let revision: string;

const freePort = () =>
  new Promise<number>((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });

const comment = (id: string, shot = 'home-desktop') => ({
  id,
  revision,
  shot,
  sha256: 'b'.repeat(64),
  text: 'The heading wraps on phones.',
  status: 'open',
});

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-review-cli-'));
  const port = await freePort();
  const host = `127.0.0.1:${port}`;
  const installation = testInstallation(dir, [host]);
  const shots = ['home', 'about'].map((c) => ({ id: `${c}-desktop`, case: c, sha256: 'b'.repeat(64) }));
  revision = seedRevision(installation.db, 'r1', { dataDir: dir, shots });
  const { app } = installation;
  token = installation.token;
  const browser = await browserHeaders(app, host);
  reviewerWrite = async (body, ifMatch) =>
    (
      await app.inject({
        method: 'PUT',
        url: '/api/v1/projects/sample-app/revisions/latest/review.json',
        headers: { ...browser, 'if-match': ifMatch },
        payload: body,
      })
    ).statusCode;
  expect(
    await reviewerWrite({ version: 2, product: 'Sample app', cases: { home: { comments: [comment('c-1')] } } }, '"v0"'),
  ).toBe(200);
  await app.listen({ host: '127.0.0.1', port });
  base = new URL(`http://${host}`);
  close = () => app.close();
  target = { project: 'sample-app', revision: 'latest', file: join(dir, 'review.json') };
});
afterEach(async () => {
  await close();
  rmSync(dir, { recursive: true, force: true });
});

const local = () => JSON.parse(readFileSync(target.file, 'utf8')) as ReviewFile;
const edit = (change: (review: ReviewFile) => void) => {
  const review = local();
  change(review);
  writeFileSync(target.file, JSON.stringify(review));
};
const fixIn = (label: string) => (review: ReviewFile) => {
  const first = review.cases.home?.comments[0];
  if (!first) throw new Error('no comment');
  first.status = 'fixed';
  first.resolution = { revision: label, note: 'The heading fits on one line at 360 px.' };
};
const fix = fixIn('r1');

describe('beetle-design review', () => {
  it('pulls review.json with its ETag, and pushes an agent fix back', async () => {
    const lines: string[] = [];
    await pullReview(client(base, token), target, (l) => lines.push(l));
    expect(readFileSync(`${target.file}.etag`, 'utf8')).toBe('"v1"\n');
    expect(lines[0]).toContain(
      'Sample app: 1 case, 1 comment (1 open, 0 reopened, 0 fixed, 0 resolved); 1 comment to fix.',
    );
    edit(fix);
    lines.length = 0;
    await pushReview(client(base, token), target, (l) => lines.push(l));
    expect(lines[0]).toMatch(/^Saved .*review\.json on the installation\. .*0 comments to fix\.$/);
    expect(local().cases.home?.comments[0]?.resolution).toMatchObject({ revision, by: 'token:push' });
    expect(readFileSync(`${target.file}.etag`, 'utf8')).toBe('"v2"\n');
    lines.length = 0;
    await pushReview(client(base, token), target, (l) => lines.push(l));
    expect(lines[0]).toMatch(/^Nothing changed/);
  });

  it('reports a review that changed since the pull, and saves nothing', async () => {
    await pullReview(client(base, token), target, () => undefined);
    const both = { home: { comments: [comment('c-1')] }, about: { comments: [comment('c-2', 'about-desktop')] } };
    expect(await reviewerWrite({ version: 2, product: 'Sample app', cases: both }, '"v1"')).toBe(200);
    edit(fix);
    const attempt = pushReview(client(base, token), target, () => undefined);
    await expect(attempt).rejects.toBeInstanceOf(InstallationError);
    await expect(attempt).rejects.toMatchObject({
      code: 'review_changed',
      message: expect.stringMatching(
        /changed on the installation after .* was pulled, so nothing was saved\. Run review pull/,
      ),
    });
    expect(local().cases.home?.comments[0]?.status).toBe('fixed');
  });

  it('reports a change an agent may not make in plain sentences', async () => {
    await pullReview(client(base, token), target, () => undefined);
    edit((review) => {
      review.cases.home?.comments.push(comment('c-3') as ReviewFile['cases'][string]['comments'][number]);
    });
    await expect(pushReview(client(base, token), target, () => undefined)).rejects.toMatchObject({
      code: 'review_refused',
      message: 'Nothing was saved. Comment c-3 is new; only a reviewer adds comments.',
    });
  });

  it('pushes a fix named by a label, and explains a label no revision has', async () => {
    await pullReview(client(base, token), target, () => undefined);
    edit(fixIn('r2'));
    await expect(pushReview(client(base, token), target, () => undefined)).rejects.toMatchObject({
      code: 'review_refused',
      message:
        'Nothing was saved. Comment c-1 is fixed in revision "r2", which this project does not have; push that revision first, then the review.',
    });
    expect(local().cases.home?.comments[0]?.resolution?.revision).toBe('r2');
  });

  it('checks the file before sending anything', async () => {
    writeFileSync(target.file, '{');
    await expect(pushReview(client(base, token), target, () => undefined)).rejects.toThrow(/is not valid JSON/);
    writeFileSync(target.file, JSON.stringify({ version: 1 }));
    await expect(pushReview(client(base, token), target, () => undefined)).rejects.toThrow(/breaks the schema/);
    writeFileSync(target.file, JSON.stringify({ version: 2, product: 'Sample app', cases: {} }));
    await expect(pushReview(client(base, token), target, () => undefined)).rejects.toThrow(
      /\.etag is missing; run review pull first/,
    );
  });
});
