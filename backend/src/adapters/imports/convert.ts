/* Converts an unpacked archive with the adapter for its format. The archive's files sit in a
   task-owned folder; a refusal is a sentence that names paths inside the archive, never the
   folder on the data volume. */
import { createHash } from 'node:crypto';
import { open, realpath, stat } from 'node:fs/promises';
import { join, sep } from 'node:path';
import type { SourceFile } from '../../domain/bundle.js';
import type { ConvertedBundle, ConvertOptions } from '../../ports/importer.js';
import { readBeetleLab } from './beetle-lab/index.js';
import { readBundle } from './bundle.js';
import { sha256File } from './hash.js';
import type { LocalBundle, LocalFile } from './local-bundle.js';
import { readPlaywright } from './playwright/index.js';
import { pathProblem, quote, ZipRefusal } from './zip.js';

/** What marks each format's input folder: a bundle's manifest, a Beetle Lab suite's baselines. */
const markers: Record<ConvertOptions['format'], string | undefined> = {
  bundle: 'manifest.json',
  'beetle-lab': 'baselines/',
  playwright: undefined,
};

const hasMarker = (paths: readonly string[], marker: string, folder: string) =>
  paths.some((p) => (marker.endsWith('/') ? p.startsWith(folder + marker) : p === folder + marker));

/** Where the input starts: the archive's top when the format's marker is there, else the one top
    folder holding the marker, else the one folder everything sits in (a zipped folder). */
export function inputRoot(paths: readonly string[], format: ConvertOptions['format']): string {
  const marker = markers[format];
  if (marker && hasMarker(paths, marker, '')) return '';
  const tops = [...new Set(paths.filter((p) => p.includes('/')).map((p) => p.split('/')[0] as string))];
  const marked = marker ? tops.filter((top) => hasMarker(paths, marker, `${top}/`)) : [];
  if (marked.length === 1) return marked[0] as string;
  const top = paths[0]?.split('/')[0] ?? '';
  return paths.every((p) => p.startsWith(`${top}/`)) ? top : '';
}

async function boardsFolder(folder: string, boards: string): Promise<string> {
  const problem = pathProblem(boards);
  if (problem) throw new ZipRefusal(`The boards folder ${quote(boards)} is refused: ${problem}.`);
  const path = join(folder, boards.replace(/\/$/, ''));
  const info = await stat(path).catch(() => undefined);
  if (!info?.isDirectory()) throw new ZipRefusal(`The archive has no folder ${quote(boards)} for boards.`);
  return path;
}

async function read(folder: string, root: string, options: ConvertOptions, generator: string): Promise<LocalBundle> {
  const input = join(folder, root);
  if (options.format === 'bundle') return readBundle(input);
  if (options.format === 'playwright')
    return readPlaywright(input, { generator, revision: options.revision, name: root || 'Playwright' });
  const boards = options.boards === undefined ? undefined : await boardsFolder(folder, options.boards);
  return readBeetleLab(input, { generator, revision: options.revision, ...(boards ? { boards } : {}) });
}

async function readRange(file: string, offset: number, length: number): Promise<Uint8Array> {
  const handle = await open(file, 'r');
  try {
    const bytes = Buffer.alloc(length);
    const { bytesRead } = await handle.read(bytes, 0, length, offset);
    if (bytesRead !== length) throw new Error(`${file} is shorter than when it was unpacked`);
    return bytes;
  } finally {
    await handle.close();
  }
}

async function sourceOf(file: LocalFile): Promise<SourceFile> {
  const { path, size, source } = file;
  if ('bytes' in source) {
    const bytes = source.bytes;
    const sha256 = file.sha256 ?? createHash('sha256').update(bytes).digest('hex');
    return { path, size, sha256, read: async (offset, length) => bytes.subarray(offset, offset + length) };
  }
  const sha256 = file.sha256 ?? (await sha256File(source.file));
  return { path, size, sha256, read: (offset, length) => readRange(source.file, offset, length) };
}

/** Replaces the task folder's path in an adapter's sentence with the archive's own words. */
export async function inArchiveWords(message: string, folder: string): Promise<string> {
  const real = await realpath(folder).catch(() => folder);
  let text = message;
  for (const prefix of new Set([real, folder]))
    text = text.split(`${prefix}${sep}`).join('').split(prefix).join('the archive');
  return text;
}

/** The bundle an unpacked archive makes, with every file readable piece by piece. */
export async function convertFolder(
  folder: string,
  paths: readonly string[],
  options: ConvertOptions,
  generator: string,
): Promise<ConvertedBundle> {
  const bundle = await read(folder, inputRoot(paths, options.format), options, generator);
  const files: SourceFile[] = [];
  for (const file of bundle.files) files.push(await sourceOf(file));
  const { manifest } = bundle;
  return {
    product: { name: manifest.product.name, revision: manifest.product.revision },
    counts: { cases: manifest.cases.length, shots: manifest.shots.length, boards: manifest.boards.length },
    files,
    notes: bundle.notes ?? [],
  };
}
