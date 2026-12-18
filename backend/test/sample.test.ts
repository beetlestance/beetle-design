import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { sqliteProjectStore } from '../src/adapters/sqlite/project-store.js';
import { readConfig } from '../src/bootstrap/config.js';
import { describeSample, runSample } from '../src/bootstrap/sample.js';
import { prepare } from '../src/bootstrap/prepare.js';

const shipped = fileURLToPath(new URL('../sample', import.meta.url));
let dir: string;
let db: DatabaseSync;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-sample-'));
  for (const folder of ['backend', 'blobs', 'staging']) mkdirSync(join(dir, folder));
  db = openDatabase(join(dir, 'backend', 'design.sqlite'));
  migrate(db);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const install = (sampleDir = shipped) => runSample({ db, dataDir: dir, sampleDir });
const count = (table: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
const projects = () => sqliteProjectStore(db).list();

/** A copy of the shipped sample that a test may change. */
function copyOfSample(): string {
  const copy = join(dir, 'sample-copy');
  cpSync(shipped, copy, { recursive: true });
  return copy;
}

describe('the sample project', () => {
  it('installs through the push checks with every viewer state present', async () => {
    expect(await install()).toEqual({ kind: 'installed', label: 'sample-1' });
    const [sample] = await projects();
    expect(sample).toMatchObject({ id: '_sample', name: 'Sample: Mossy' });
    expect(sample?.latest?.summary).toEqual({
      cases: 6,
      shots: 16,
      skins: 2,
      viewports: 2,
      boards: 2,
      scannedShots: 11,
      findings: 2,
      missingShots: 5,
    });
    // Every image was decoded and has a thumbnail, as for a pushed bundle.
    expect(count('images')).toBe(18);
  }, 30_000);

  it('is idempotent: running setup again adds no revision and no upload', async () => {
    await install();
    const uploads = count('uploads');
    expect(await install()).toEqual({ kind: 'current' });
    expect(await install()).toEqual({ kind: 'current' });
    expect(count('revisions')).toBe(1);
    expect(count('uploads')).toBe(uploads);
  }, 30_000);

  it('is not installed again once its project is gone', async () => {
    writeFileSync(join(dir, 'backend', 'sample-installed'), 'installed\n');
    expect(await install()).toEqual({ kind: 'removed' });
    expect(await projects()).toEqual([]);
  });

  it('adds a revision when a later release ships a changed sample', async () => {
    await install();
    const copy = copyOfSample();
    const manifest = JSON.parse(readFileSync(join(copy, 'manifest.json'), 'utf8')) as { product: { revision: string } };
    manifest.product.revision = 'sample-2';
    writeFileSync(join(copy, 'manifest.json'), JSON.stringify(manifest));
    expect(await install(copy)).toEqual({ kind: 'installed', label: 'sample-2' });
    expect(count('revisions')).toBe(2);
  }, 30_000);

  it('meets the same checks as a push: a changed shot is refused and nothing is published', async () => {
    const copy = copyOfSample();
    const shot = join(copy, 'shots', 'light', 'inbox-desktop.png');
    const bytes = readFileSync(shot);
    bytes[bytes.length - 20] = (bytes[bytes.length - 20] as number) ^ 0xff;
    writeFileSync(shot, bytes);
    const result = await install(copy);
    expect(result).toEqual({
      kind: 'refused',
      reason:
        'shots/light/inbox-desktop.png does not match the SHA-256 the manifest gives for shot inbox-light-desktop.',
    });
    // Setup warns with the reason and goes on; the CI smoke test still fails on this line.
    const { line, warning } = describeSample(result);
    expect(warning).toBe(true);
    expect(line).toContain('shots/light/inbox-desktop.png does not match');
    expect(line).not.toContain('Sample project installed');
    expect(await projects()).toEqual([]);
    expect(await install(copy)).toMatchObject({ kind: 'refused' });
    expect([count('uploads'), count('blobs'), count('images')]).toEqual([0, 0, 0]);
  });

  it('startup warns about a refused sample, carries on, and leaves no refused upload after two starts', async () => {
    const copy = copyOfSample();
    writeFileSync(join(copy, 'notes.txt'), 'stray');
    db.close();
    const config = { ...readConfig({ BEETLE_DESIGN_DATA: dir }), sample: true, sampleDir: copy };
    for (let start = 0; start < 2; start++) {
      const info: string[] = [];
      const warn: string[] = [];
      const opened = await prepare(config, { info: (l) => info.push(l), warn: (l) => warn.push(l) });
      opened.close();
      expect(info.join('\n')).toMatch(/Database (is current|migrated)/);
      expect(warn.join('\n')).toContain('Warning: the sample project was refused');
      expect(warn.join('\n')).toContain('notes.txt was sent but the manifest does not name it.');
      expect([...info, ...warn].join('\n')).not.toContain('Sample project installed');
    }
    db = openDatabase(join(dir, 'backend', 'design.sqlite'));
    expect(await projects()).toEqual([]);
    expect(count('uploads')).toBe(0);
    expect(count('blobs')).toBe(0);
    expect(readdirSync(join(dir, 'staging'))).toEqual([]);
  }, 30_000);

  it('startup creates the data folders on an empty volume and refuses a newer database', async () => {
    const fresh = join(dir, 'fresh');
    const config = { ...readConfig({ BEETLE_DESIGN_DATA: fresh }), sample: false };
    const quiet = { info: () => undefined, warn: () => undefined };
    const opened = await prepare(config, quiet);
    expect(readdirSync(fresh).sort()).toEqual(['backend', 'blobs', 'staging']);
    opened.exec('PRAGMA user_version = 999');
    opened.close();
    await expect(prepare(config, quiet)).rejects.toThrow(/schema_newer/);
  });

  it('refuses a file the manifest does not name', async () => {
    const copy = copyOfSample();
    writeFileSync(join(copy, 'notes.txt'), 'stray');
    expect(await install(copy)).toEqual({
      kind: 'refused',
      reason: 'notes.txt was sent but the manifest does not name it.',
    });
  });

  it('is on unless BEETLE_DESIGN_SAMPLE is off', () => {
    expect(readConfig({}).sample).toBe(true);
    expect(readConfig({ BEETLE_DESIGN_SAMPLE: 'on' }).sample).toBe(true);
    expect(readConfig({ BEETLE_DESIGN_SAMPLE: 'off' }).sample).toBe(false);
    expect(() => readConfig({ BEETLE_DESIGN_SAMPLE: 'no' })).toThrow(/BEETLE_DESIGN_SAMPLE must be on or off/);
    expect(readConfig({}).sampleDir).toBe('/app/sample');
  });
});
