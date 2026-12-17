/* Converts an unpacked archive with the adapter for its format. The archive's files sit in a
   task-owned folder; a refusal is a sentence that names paths inside the archive, never the
   folder on the data volume. */
import { createHash } from 'node:crypto';
import { open, realpath } from 'node:fs/promises';
import { join, sep } from 'node:path';
import type { SourceFile } from '../../domain/bundle.js';
import type { ConvertedBundle, ConvertOptions } from '../../ports/importer.js';
import { readBundle } from './bundle.js';
import { sha256File } from './hash.js';
import type { LocalBundle, LocalFile } from './local-bundle.js';
import { readPlaywright } from './playwright/index.js';

/** What marks each format's input folder: a bundle's manifest. */
const markers: Record<ConvertOptions['format'], string | undefined> = {
  bundle: 'manifest.json',
  playwright: undefined,
};

const hasMarker = (paths: readonly string[], marker: string, folder: string) => paths.includes(folder + marker);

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

async function read(folder: string, root: string, options: ConvertOptions, generator: string): Promise<LocalBundle> {
  const input = join(folder, root);
  if (options.format === 'bundle') return readBundle(input);
  return readPlaywright(input, {
    generator,
    revision: options.revision,
    name: options.project ?? (root || 'Playwright'),
  });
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
