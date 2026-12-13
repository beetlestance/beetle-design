/* The `bundle` adapter: a folder that already holds manifest.json and the files it names. */
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { checkBundleManifest } from '@beetle-design/contracts';
import type { LocalBundle } from '../local-bundle.js';

/** Reads and checks the manifest, then lists manifest.json and every file it names. */
export async function readBundle(folder: string): Promise<LocalBundle> {
  const manifestFile = join(folder, 'manifest.json');
  let text: string;
  let parsed: unknown;
  try {
    text = await readFile(manifestFile, 'utf8');
    parsed = JSON.parse(text);
  } catch (cause) {
    throw new Error(`Cannot read ${manifestFile} as JSON: ${(cause as Error).message}`, { cause });
  }
  const checked = checkBundleManifest(parsed);
  if (!checked.ok) throw new Error(`manifest.json breaks the schema:\n  ${checked.errors.slice(0, 10).join('\n  ')}`);
  const manifest = checked.value;
  const paths = [...new Set([...manifest.shots.map((s) => s.file), ...manifest.boards.map((b) => b.file)])];
  const files = await Promise.all(
    paths.map(async (path) => {
      const file = join(folder, path);
      const info = await stat(file).catch(() => undefined);
      if (!info?.isFile()) throw new Error(`The manifest names ${path}, but ${file} is not a file.`);
      return { path, size: info.size, source: { file } };
    }),
  );
  const bytes = Buffer.from(text, 'utf8');
  return { manifest, files: [{ path: 'manifest.json', size: bytes.length, source: { bytes } }, ...files] };
}
