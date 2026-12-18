/* Upload screenshots: what a .zip holds, from its central directory alone (nothing is unpacked or
   sent), and the import dialog's prefilled fields. A bundle has manifest.json; Playwright output
   has its JSON report (report.json or results.json) or *-snapshots folders. */
import { bundlePaths } from './bundle.js';
import { readEntries, ZipRefusal, type ZipSource } from './zip.js';

export type ArchiveKind = 'bundle' | 'playwright';

/** The refusal for an archive that is neither; nothing of it is sent. */
export const notScreenshots =
  'This archive is not a Beetle Design bundle or Playwright output: it has no manifest.json, no report.json and no *-snapshots folders.';

const reports = new Set(['report.json', 'results.json']);

/** A report at the archive's top or inside one top folder, or a snapshot folder anywhere. */
function isPlaywright(paths: readonly string[]): boolean {
  return paths.some((path) => {
    const parts = path.split('/');
    if (parts.length <= 2 && reports.has(parts[parts.length - 1] as string)) return true;
    return parts.slice(0, -1).some((folder) => folder.endsWith('-snapshots'));
  });
}

/** Which upload the paths are for; a bundle wins when an archive has both. Throws ZipRefusal. */
export function kindOfPaths(paths: readonly string[]): ArchiveKind {
  try {
    bundlePaths(paths.map((path) => ({ path })));
    return 'bundle';
  } catch (error) {
    if (!(error instanceof ZipRefusal)) throw error;
  }
  if (isPlaywright(paths)) return 'playwright';
  throw new ZipRefusal(notScreenshots);
}

/** Reads only the central directory, with every check the reader makes there. Throws ZipRefusal. */
export async function sniffArchive(source: ZipSource): Promise<ArchiveKind> {
  const { entries } = await readEntries(source);
  return kindOfPaths(entries.map((entry) => entry.path));
}

/** A project id as the installation takes it: 1 to 200 letters, digits, dots, colons, dashes or
    underscores, starting with a letter or digit. */
export const projectIdPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;

/** The file's name made a project id: `visual dist (2).zip` → `visual-dist-2`. */
export function projectIdFrom(fileName: string): string {
  const id = fileName
    .replace(/\.zip$/i, '')
    .replace(/[^A-Za-z0-9._:-]+/g, '-')
    .replace(/^[^A-Za-z0-9]+/, '')
    .slice(0, 200)
    .replace(/[-.:_]+$/, '');
  return id || 'playwright';
}

/** `import-20261218T053000Z`: the time in UTC, as the installation labels an import without one. */
export const importLabel = (now: Date) =>
  `import-${now
    .toISOString()
    .replace(/\.\d+Z$/, 'Z')
    .replace(/[-:]/g, '')}`;

// eslint-disable-next-line no-control-regex
const control = /[\u0000-\u001f\u007f]/;

/** The first field that the installation would refuse, as a sentence; undefined when both fit. */
export function fieldProblem(fields: { project: string; revision: string }): string | undefined {
  if (!projectIdPattern.test(fields.project))
    return 'The project must be 1 to 200 letters, digits, dots, colons, dashes or underscores, starting with a letter or digit.';
  if (fields.revision.length < 1 || fields.revision.length > 120 || control.test(fields.revision))
    return 'The revision must be 1 to 120 characters with no control characters.';
  return undefined;
}
