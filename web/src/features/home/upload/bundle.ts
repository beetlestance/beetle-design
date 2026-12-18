/* A .zip as a bundle: its files under bundle paths, each unpacked once to be hashed. Bytes are not
   kept; sending unpacks a file again, so memory holds one file at a time (decision 017). */
import { locate, unpack } from './unpack.js';
import { readEntries, ZipRefusal, quote, type ZipEntry, type ZipSource } from './zip.js';

export interface BundleFile {
  /** The path in the bundle: the archive's, less one top folder when the bundle is inside one. */
  path: string;
  size: number;
  sha256: string;
  entry: ZipEntry;
  range: { start: number; end: number };
}

const manifest = 'manifest.json';

/** Bundle paths: as stored when manifest.json is at the top, else inside one top folder. */
export function bundlePaths(entries: readonly { path: string }[]): string[] {
  const paths = entries.map((e) => e.path);
  if (paths.includes(manifest)) return paths;
  const top = paths[0]?.split('/')[0] ?? '';
  const prefix = `${top}/`;
  if (paths.every((p) => p.startsWith(prefix)) && paths.includes(prefix + manifest))
    return paths.map((p) => p.slice(prefix.length));
  throw new ZipRefusal('The archive has no manifest.json at its top level or inside one top folder.');
}

const hex = (digest: ArrayBuffer) =>
  Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256(bytes: Uint8Array): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
}

type Located = { entry: ZipEntry; range: { start: number; end: number } };

/** Entries share no byte: overlapping entries are a known way to build a .zip bomb. */
function checkOverlaps(located: readonly Located[]) {
  const sorted = [...located].sort((a, b) => a.entry.headerOffset - b.entry.headerOffset);
  for (let n = 1; n < sorted.length; n++) {
    const [before, after] = [sorted[n - 1] as Located, sorted[n] as Located];
    if (before.range.end > after.entry.headerOffset)
      throw new ZipRefusal(`${quote(after.entry.path)} overlaps another entry; the archive is not a plain .zip.`);
  }
}

/** Reads and checks the whole archive, every header before any byte is unpacked; reports each
    file as it is hashed. Throws ZipRefusal. */
export async function readBundle(
  source: ZipSource,
  progress: (done: number, total: number) => void,
): Promise<BundleFile[]> {
  const { entries, directoryOffset } = await readEntries(source);
  const paths = bundlePaths(entries);
  const located: Located[] = [];
  for (const entry of entries) located.push({ entry, range: await locate(source, entry, directoryOffset) });
  checkOverlaps(located);
  const files: BundleFile[] = [];
  for (const [n, { entry, range }] of located.entries()) {
    const bytes = await unpack(source, entry, range);
    files.push({ path: paths[n] as string, size: entry.size, sha256: await sha256(bytes), entry, range });
    progress(n + 1, located.length);
  }
  return files;
}

/** A File as byte ranges; a short read means the file changed or could not be read. */
export function fileSource(file: Blob): ZipSource {
  return {
    size: file.size,
    async read(offset, length) {
      const bytes = new Uint8Array(await file.slice(offset, offset + length).arrayBuffer());
      if (bytes.length !== length) throw new ZipRefusal('The file could not be read; choose it again.');
      return bytes;
    },
  };
}
