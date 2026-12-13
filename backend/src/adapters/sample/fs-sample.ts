/* The sample bundle as a folder in the image (/app/sample) and a marker file on the data volume
   that records it was installed, so a removed sample is never put back. */
import { createHash } from 'node:crypto';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import type { BundleFile } from '../../domain/bundle.js';
import { limits } from '../../domain/limits.js';
import type { SampleBundle } from '../../ports/sample.js';

/** The shipped sample has 19 files; anything far larger means the folder is not the sample. */
const maxFiles = 256;

async function readFolder(folder: string): Promise<BundleFile[]> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => !e.isDirectory());
  if (files.length > maxFiles) throw new Error(`the sample folder has ${files.length} files; at most ${maxFiles}`);
  const out: BundleFile[] = [];
  for (const entry of files) {
    const full = join(entry.parentPath, entry.name);
    const path = relative(folder, full).split(sep).join('/');
    if (!entry.isFile()) throw new Error(`the sample's ${path} is not a regular file`);
    if ((await stat(full)).size > limits.imageBytes) throw new Error(`the sample's ${path} is too large`);
    const bytes = new Uint8Array(await readFile(full));
    out.push({ path, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), bytes });
  }
  return out.sort((a, b) => (a.path < b.path ? -1 : 1));
}

export function fsSample(folder: string, dataDir: string): SampleBundle {
  const marker = join(dataDir, 'backend', 'sample-installed');
  return {
    files: () => readFolder(folder),
    installed: () =>
      stat(marker).then(
        () => true,
        (error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return false;
          throw error;
        },
      ),
    recordInstalled: () => writeFile(marker, 'The sample project was installed here once.\n', { mode: 0o600 }),
  };
}
