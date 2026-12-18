/* The sample's one-time move from project `sample` to `_sample` (docs/system/README.md, Sample),
   each row of the move table, against SQLite (sample-move.test.ts) and PostgreSQL
   (postgres-integration.test.ts). Each start runs the same startup step both stores run. */
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fsBlobStore } from '../src/adapters/blobs/fs-blob-store.js';
import { sharpImages } from '../src/adapters/images/sharp-images.js';
import { fsSample } from '../src/adapters/sample/fs-sample.js';
import type { UploadDeps } from '../src/application/deps.js';
import { startBundle } from '../src/application/install-bundle.js';
import { afterMigrate } from '../src/bootstrap/prepare.js';
import type { SourceFile } from '../src/domain/bundle.js';
import { sampleBundle, sha256 } from './fixture.js';
import type { StoreHarness } from './store-atomicity-contract.js';

const shipped = fileURLToPath(new URL('../sample', import.meta.url));
const now = '2026-12-18T09:00:00.000Z';

type Bytes = { path: string; bytes: Uint8Array };
const source = (file: Bytes): SourceFile => ({
  path: file.path,
  size: file.bytes.length,
  sha256: sha256(file.bytes),
  read: async (offset, length) => file.bytes.subarray(offset, offset + length),
});

/** What a failing statement inside the move's transaction looks like in this database. */
export type FailMove = (h: StoreHarness) => Promise<void>;

export function sampleMoveContract(
  open: () => Promise<StoreHarness>,
  close: (h: StoreHarness) => Promise<void>,
  failMove: FailMove,
) {
  let h: StoreHarness;
  let ids = 0;
  beforeEach(async () => {
    h = await open();
    ids = 0;
  });
  afterEach(async () => close(h));

  const deps = (): UploadDeps => ({
    uploads: h.stores.uploads,
    blobs: fsBlobStore(h.dir),
    images: sharpImages(),
    runtime: { now: () => new Date(now), newId: () => `${++ids}`.padStart(32, 'f'), report: () => {} },
    jobs: new Map(),
  });
  /** Pushes a bundle to a project the way a push does, and waits for its checks. */
  const pushTo = async (project: string, files: readonly Bytes[]) => {
    const d = deps();
    const started = await startBundle(d, files.map(source), project);
    if (started.uploadId) await d.jobs.get(started.uploadId)?.done;
    return started;
  };
  /** What releases before the move did: the shipped sample installed as project `sample`. */
  const legacySample = async () => {
    await pushTo('sample', await fsSample(shipped, h.dir).files());
    writeFileSync(marker('sample-installed'), 'installed\n');
  };
  const ownerPush = (shade: number) => pushTo('sample', sampleBundle(`own-${shade}`, shade).files);
  const marker = (name: string) => join(h.dir, 'backend', name);
  const start = async (sample = true) => {
    const lines: string[] = [];
    const log = { info: (l: string) => lines.push(l), warn: (l: string) => lines.push(l) };
    const config = {
      dataDir: h.dir,
      databasePath: join(h.dir, 'backend', 'unused.sqlite'),
      sample,
      sampleDir: shipped,
    };
    await afterMigrate(h.stores.uploads, { stores: h.stores, dataDir: h.dir, sampleDir: shipped }, config, log);
    return lines.join('\n');
  };
  const revisions = async (project: string) => (await h.stores.projects.revisionRefs(project)).map((r) => r.label);
  const projectIds = async () => (await h.stores.projects.list()).map((p) => p.id).sort();

  it('a fresh installation: nothing to move, the example installs at _sample', async () => {
    expect(await start()).toContain('Sample project installed (revision sample-1).');
    expect(await projectIds()).toEqual(['_sample']);
    expect(existsSync(marker('sample-moved'))).toBe(true);
  }, 30_000);

  it('the sample removed before the move: nothing moves and nothing comes back', async () => {
    writeFileSync(marker('sample-installed'), 'installed\n');
    expect(await start()).toContain('was removed here');
    expect(await projectIds()).toEqual([]);
    expect(existsSync(marker('sample-moved'))).toBe(true);
  }, 30_000);

  it('every revision shipped: sample becomes _sample with its review and uploads, and stays current', async () => {
    await legacySample();
    await h.exec("INSERT INTO reviews (project_id, version, body, updated_at) VALUES ('sample', 3, ?, ?)", [
      JSON.stringify({ version: 2, product: 'Sample: Mossy', cases: {} }),
      now,
    ]);
    const log = await start();
    expect(log).toContain('Sample move: project sample (1 revision) is now _sample.');
    expect(log).toContain('Sample project is installed and current.');
    expect(await projectIds()).toEqual(['_sample']);
    expect(await revisions('_sample')).toEqual(['sample-1']);
    expect((await h.stores.reviews.read('_sample'))?.version).toBe(3);
    expect(await h.stores.reviews.read('sample')).toBeUndefined();
    expect(await h.count("SELECT COUNT(*) AS n FROM uploads WHERE project = '_sample'")).toBe(1);
    expect(await h.count("SELECT COUNT(*) AS n FROM uploads WHERE project = 'sample'")).toBe(0);
  }, 30_000);

  it('the owner pushed to sample too: it stays theirs with its whole history, the example installs at _sample', async () => {
    await legacySample();
    expect((await ownerPush(30)).outcome.ok).toBe(true);
    const log = await start();
    expect(log).toContain('Sample move: project sample has 1 revision pushed by the owner, so it stays theirs.');
    expect(log).toContain('Sample project installed (revision sample-1).');
    expect(await projectIds()).toEqual(['_sample', 'sample']);
    expect(await revisions('sample')).toEqual(['sample-1', 'own-30']);
    expect(await revisions('_sample')).toEqual(['sample-1']);
    expect(existsSync(marker('sample-installed'))).toBe(true);
  }, 30_000);

  it('only the owner’s revisions after the sample was removed: sample is left alone, nothing installs', async () => {
    writeFileSync(marker('sample-installed'), 'installed\n');
    await ownerPush(40);
    const log = await start();
    expect(log).toContain('project sample has 1 revision pushed by the owner');
    expect(log).toContain('was removed here');
    expect(await projectIds()).toEqual(['sample']);
    expect(await revisions('sample')).toEqual(['own-40']);
  }, 30_000);

  it('moves once: a later push to sample is the owner’s project, and restarts add nothing to it', async () => {
    await legacySample();
    await start();
    expect((await ownerPush(50)).outcome.ok).toBe(true);
    for (let restart = 0; restart < 2; restart++) {
      const log = await start();
      expect(log).not.toContain('Sample move');
      expect(log).toContain('Sample project is installed and current.');
    }
    expect(await revisions('sample')).toEqual(['own-50']);
    expect(await revisions('_sample')).toEqual(['sample-1']);
  }, 30_000);

  it('moves with the sample off, and installs nothing', async () => {
    await legacySample();
    const log = await start(false);
    expect(log).toContain('is now _sample');
    expect(log).toContain('Sample project is off');
    expect(await projectIds()).toEqual(['_sample']);
  }, 30_000);

  it('a refused move (the new id taken) leaves both ids as they were and is tried again', async () => {
    await legacySample();
    await h.exec("INSERT INTO projects (id, name, created_at) VALUES ('_sample', 'Taken', ?)", [now]);
    const log = await start();
    expect(log).toContain(
      'Warning: the sample could not move from project sample to _sample: the move to _sample answered taken.',
    );
    expect(log).not.toContain('Sample project installed');
    expect(await projectIds()).toEqual(['_sample', 'sample']);
    expect(await revisions('sample')).toEqual(['sample-1']);
    expect(await revisions('_sample')).toEqual([]);
    expect(existsSync(marker('sample-moved'))).toBe(false);
  }, 30_000);

  it('a move that fails inside its transaction rolls back and is tried again at the next start', async () => {
    await legacySample();
    await failMove(h);
    expect(await start()).toContain('Warning: the sample could not move');
    expect(await projectIds()).toEqual(['sample']);
    expect(await revisions('sample')).toEqual(['sample-1']);
    expect(await h.count("SELECT COUNT(*) AS n FROM uploads WHERE project = 'sample'")).toBe(1);
    expect(existsSync(marker('sample-moved'))).toBe(false);
  }, 30_000);
}
