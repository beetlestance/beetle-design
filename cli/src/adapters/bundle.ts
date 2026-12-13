/* The `bundle` adapter: a folder that already holds manifest.json and the files it names. */
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { checkBundleManifest, type BundleManifest } from '@beetle-design/contracts';

export interface LocalFile {
  path: string;
  absolute: string;
  size: number;
}

export interface LocalBundle {
  manifest: BundleManifest;
  files: LocalFile[];
}

/** Reads and checks the manifest, then lists manifest.json and every file it names. */
export async function readBundle(folder: string): Promise<LocalBundle> {
  const manifestFile = join(folder, 'manifest.json');
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(manifestFile, 'utf8'));
  } catch (cause) {
    throw new Error(`Cannot read ${manifestFile} as JSON: ${(cause as Error).message}`, { cause });
  }
  const checked = checkBundleManifest(parsed);
  if (!checked.ok) throw new Error(`manifest.json breaks the schema:\n  ${checked.errors.slice(0, 10).join('\n  ')}`);
  const manifest = checked.value;
  const paths = [
    'manifest.json',
    ...new Set([...manifest.shots.map((s) => s.file), ...manifest.boards.map((b) => b.file)]),
  ];
  const files = await Promise.all(
    paths.map(async (path) => {
      const absolute = join(folder, path);
      const info = await stat(absolute).catch(() => undefined);
      if (!info?.isFile()) throw new Error(`The manifest names ${path}, but ${absolute} is not a file.`);
      return { path, absolute, size: info.size };
    }),
  );
  return { manifest, files };
}
