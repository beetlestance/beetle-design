/* Upload screenshots reads only a .zip's central directory to choose its path, and prefills the
   import dialog's fields as the installation's import rules take them. */
import { fileSource } from '../src/features/home/upload/bundle.js';
import {
  fieldProblem,
  importLabel,
  kindOfPaths,
  notScreenshots,
  projectIdFrom,
  sniffArchive,
} from '../src/features/home/upload/sniff.js';
import { ZipRefusal } from '../src/features/home/upload/zip.js';
import { bytes, zip } from './zip-builder.js';

const blob = (data: Uint8Array) => new Blob([data as Uint8Array<ArrayBuffer>]);

describe('what an archive is', () => {
  it('is a bundle with manifest.json at the top or inside one top folder', () => {
    expect(kindOfPaths(['manifest.json', 'shots/a.png'])).toBe('bundle');
    expect(kindOfPaths(['out/manifest.json', 'out/shots/a.png'])).toBe('bundle');
    // A bundle wins even when Playwright files sit beside it.
    expect(kindOfPaths(['manifest.json', 'report.json'])).toBe('bundle');
  });

  it('is Playwright output with report.json, results.json or a *-snapshots folder', () => {
    expect(kindOfPaths(['report.json', 'results/a/home.png'])).toBe('playwright');
    expect(kindOfPaths(['dist/results.json', 'dist/results/a.png'])).toBe('playwright');
    expect(kindOfPaths(['visual/tests/home.spec.ts-snapshots/home-chromium-linux.png'])).toBe('playwright');
  });

  it('refuses anything else with one sentence', () => {
    for (const paths of [['notes/readme.txt'], ['a/b/report.json'], ['home.spec.ts-snapshots']]) {
      expect(() => kindOfPaths(paths)).toThrow(new ZipRefusal(notScreenshots));
    }
    expect(notScreenshots).toBe(
      'This archive is not a Beetle Design bundle or Playwright output: it has no manifest.json, no report.json and no *-snapshots folders.',
    );
  });

  it('reads only the central directory: an entry whose data is damaged still sniffs', async () => {
    const archive = zip([{ name: 'report.json', data: bytes('{}'), crc: 1 }]);
    await expect(sniffArchive(fileSource(blob(archive)))).resolves.toBe('playwright');
  });

  it('keeps the reader’s refusals for a hostile archive', async () => {
    const archive = zip([{ name: '../report.json', data: bytes('{}') }]);
    await expect(sniffArchive(fileSource(blob(archive)))).rejects.toThrow('“../report.json” is refused');
    await expect(sniffArchive(fileSource(blob(bytes('not a zip'))))).rejects.toThrow('This file is not a .zip');
  });
});

describe('prefilled fields', () => {
  it('makes the file name a project id', () => {
    expect(projectIdFrom('visual-dist.zip')).toBe('visual-dist');
    expect(projectIdFrom('Visual Dist (2).ZIP')).toBe('Visual-Dist-2');
    expect(projectIdFrom('__out.zip')).toBe('out');
    expect(projectIdFrom('…….zip')).toBe('playwright');
    expect(projectIdFrom(`${'a'.repeat(250)}.zip`)).toHaveLength(200);
    expect(fieldProblem({ project: projectIdFrom('...weird name!!.zip'), revision: 'r' })).toBeUndefined();
  });

  it('labels the revision with the UTC time, as the installation does', () => {
    expect(importLabel(new Date('2026-12-18T05:30:07.123Z'))).toBe('import-20261218T053007Z');
  });

  it('says which field the installation would refuse', () => {
    expect(fieldProblem({ project: 'visual-dist', revision: 'r1' })).toBeUndefined();
    expect(fieldProblem({ project: '-x', revision: 'r1' })).toMatch(/^The project must be/);
    expect(fieldProblem({ project: 'x', revision: '' })).toMatch(/^The revision must be/);
    expect(fieldProblem({ project: 'x', revision: 'a\nb' })).toMatch(/^The revision must be/);
  });
});
