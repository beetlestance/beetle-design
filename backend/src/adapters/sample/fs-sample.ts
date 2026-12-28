/* The sample bundle as a folder in the image (/app/sample) and two marker files on the data volume
   (the sample design, below, has its own):
   one records it was installed, so a removed sample is never put back; the other that the one-time
   move from project `sample` to `_sample` has run. */
import { createHash } from 'node:crypto';
import { readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { isBase64 } from '@beetle-design/contracts/folders';
import type { BundleFile } from '../../domain/bundle.js';
import { limits } from '../../domain/limits.js';
import type { SampleBundle, SampleDesign } from '../../ports/sample.js';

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

/** True when the marker file exists. */
const present = (marker: string) =>
  stat(marker).then(
    () => true,
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return false;
      throw error;
    },
  );

export function fsSample(folder: string, dataDir: string): SampleBundle {
  const installed = join(dataDir, 'backend', 'sample-installed');
  const moved = join(dataDir, 'backend', 'sample-moved');
  return {
    files: () => readFolder(folder),
    installed: () => present(installed),
    recordInstalled: () => writeFile(installed, 'The sample project was installed here once.\n', { mode: 0o600 }),
    forgetInstalled: () => rm(installed, { force: true }),
    moved: () => present(moved),
    recordMoved: () => writeFile(moved, 'The sample project moved from sample to _sample here.\n', { mode: 0o600 }),
  };
}

/** The sample design as a folder in the image (/app/sample-design), and its own marker: a removed
    sample design is never put back. */
export function fsSampleDesign(folder: string, dataDir: string): SampleDesign {
  const installed = join(dataDir, 'backend', 'sample-design-installed');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  return {
    files: async () =>
      (await readFolder(folder)).map(({ path, bytes }) => ({
        path,
        text: isBase64(path) ? Buffer.from(bytes).toString('base64') : decoder.decode(bytes),
      })),
    installed: () => present(installed),
    recordInstalled: () => writeFile(installed, 'The sample design was installed here once.\n', { mode: 0o600 }),
  };
}
