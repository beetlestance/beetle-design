/* A minimal ustar writer and reader for the installation archive (`backup.js`, `restore.js`), so
   no dependency is added. Regular files only, each path in the 100-byte name field; no links,
   folders, prefixes or extensions. The reader treats its input as untrusted: it checks every
   header's checksum and magic, refuses anything but a regular file with a safe relative path,
   and stops at the entry and byte limits it is given. */
import { once } from 'node:events';
import type { Writable } from 'node:stream';

const block = 512;
/** The largest size an 11-digit octal field holds: 8 GiB less one byte. */
export const maxEntryBytes = 8 * 1024 ** 3 - 1;
const safePath = /^[A-Za-z0-9_-][A-Za-z0-9._-]*(\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$/;

/** The archive cannot be read as one this tool wrote: damaged, truncated or not ours. */
export class TarDamaged extends Error {}

/** A relative path of plain segments, under 100 characters: no `/` at the start, no `.` or `..`. */
export function checkedPath(path: string): string {
  if (path.length > 99 || !safePath.test(path) || path.split('/').some((s) => s === '..'))
    throw new TarDamaged(`unsafe path in the archive: ${JSON.stringify(path.slice(0, 120))}`);
  return path;
}

const octal = (value: number, width: number) => `${value.toString(8).padStart(width - 1, '0')}\0`;

function checksum(header: Buffer): number {
  let sum = 0;
  for (let i = 0; i < block; i++) sum += i >= 148 && i < 156 ? 32 : (header[i] as number);
  return sum;
}

/** One header for a regular file, owner read and write only. */
export function tarHeader(path: string, size: number, mtime: Date): Buffer {
  checkedPath(path);
  if (!Number.isSafeInteger(size) || size < 0 || size > maxEntryBytes) throw new Error(`entry too large: ${path}`);
  const header = Buffer.alloc(block);
  header.write(path, 0, 100, 'ascii');
  header.write(octal(0o600, 8), 100, 'ascii');
  header.write(octal(0, 8), 108, 'ascii');
  header.write(octal(0, 8), 116, 'ascii');
  header.write(octal(size, 12), 124, 'ascii');
  header.write(octal(Math.floor(mtime.getTime() / 1000), 12), 136, 'ascii');
  header.write('0', 156, 'ascii');
  header.write('ustar\u000000', 257, 'ascii');
  header.write(`${checksum(header).toString(8).padStart(6, '0')}\0 `, 148, 'ascii');
  return header;
}

const padding = (size: number) => (block - (size % block)) % block;

/** Writes entries to a stream, waiting whenever it asks to (standard output to a pipe). */
export class TarWriter {
  constructor(private readonly out: Writable) {}

  private async put(bytes: Buffer): Promise<void> {
    if (!this.out.write(bytes)) await once(this.out, 'drain');
  }

  /** One file of exactly `size` bytes from `chunks`; throws when they hold a different length. */
  async file(path: string, size: number, chunks: AsyncIterable<Buffer> | Iterable<Buffer>, mtime: Date) {
    await this.put(tarHeader(path, size, mtime));
    let written = 0;
    for await (const chunk of chunks) {
      written += chunk.length;
      if (written > size) throw new Error(`${path} grew while it was archived`);
      await this.put(chunk);
    }
    if (written !== size) throw new Error(`${path} shrank while it was archived`);
    if (padding(size)) await this.put(Buffer.alloc(padding(size)));
  }

  /** The end-of-archive marker: two zero blocks. */
  async end(): Promise<void> {
    await this.put(Buffer.alloc(block * 2));
  }
}

/** Reads an input exactly, a piece at a time, without holding more than one input chunk. */
class Pieces {
  private chunks: Buffer[] = [];
  private readonly source: AsyncIterator<Buffer | string>;

  constructor(input: AsyncIterable<Buffer | string>) {
    this.source = input[Symbol.asyncIterator]();
  }

  async piece(max: number): Promise<Buffer> {
    while (this.chunks.length === 0) {
      const next = await this.source.next();
      if (next.done) throw new TarDamaged('the archive ends early (truncated)');
      const chunk = Buffer.from(next.value);
      if (chunk.length > 0) this.chunks.push(chunk);
    }
    const first = this.chunks[0] as Buffer;
    const out = first.subarray(0, Math.min(max, first.length));
    if (out.length === first.length) this.chunks.shift();
    else this.chunks[0] = first.subarray(out.length);
    return out;
  }

  async exact(size: number): Promise<Buffer> {
    const parts: Buffer[] = [];
    for (let left = size; left > 0;) {
      const part = await this.piece(left);
      parts.push(part);
      left -= part.length;
    }
    return Buffer.concat(parts);
  }
}

export interface TarLimits {
  entries: number;
  entryBytes: number;
  totalBytes: number;
}

export interface TarEntry {
  path: string;
  size: number;
  /** The entry's bytes; whatever the caller leaves unread is skipped. */
  body: AsyncIterable<Buffer>;
}

const field = (header: Buffer, start: number, length: number) =>
  header
    .subarray(start, start + length)
    .toString('latin1')
    .replace(/\0.*$/s, '');

function parseSize(header: Buffer, limits: TarLimits): number {
  const text = field(header, 124, 12).trim();
  if (!/^[0-7]{1,11}$/.test(text)) throw new TarDamaged('a header has no valid size');
  const size = parseInt(text, 8);
  if (size > limits.entryBytes) throw new TarDamaged(`an entry is larger than ${limits.entryBytes} bytes`);
  return size;
}

function parseHeader(header: Buffer, limits: TarLimits): { path: string; size: number } {
  const stored = field(header, 148, 8).trim();
  if (!/^[0-7]{1,7}$/.test(stored) || parseInt(stored, 8) !== checksum(header))
    throw new TarDamaged('a header checksum does not match');
  if (header.subarray(257, 263).toString('latin1') !== 'ustar\0') throw new TarDamaged('not a ustar archive');
  const type = header[156];
  if (type !== 0x30 && type !== 0) throw new TarDamaged('the archive holds something other than a regular file');
  if (header.subarray(345, 500).some((b) => b !== 0)) throw new TarDamaged('a header uses a path prefix');
  return { path: checkedPath(field(header, 0, 100)), size: parseSize(header, limits) };
}

async function* body(pieces: Pieces, state: { left: number }): AsyncIterable<Buffer> {
  while (state.left > 0) {
    const part = await pieces.piece(Math.min(state.left, 1024 * 1024));
    state.left -= part.length;
    yield part;
  }
}

/** The entries of an archive, in order, until the end marker; throws `TarDamaged` on anything else. */
export async function* readTar(input: AsyncIterable<Buffer | string>, limits: TarLimits): AsyncGenerator<TarEntry> {
  const pieces = new Pieces(input);
  let total = 0;
  for (let count = 0; ; count++) {
    const header = await pieces.exact(block);
    if (header.every((b) => b === 0)) {
      if (!(await pieces.exact(block)).every((b) => b === 0)) throw new TarDamaged('a zero block inside the archive');
      return;
    }
    if (count >= limits.entries) throw new TarDamaged(`the archive holds more than ${limits.entries} entries`);
    const { path, size } = parseHeader(header, limits);
    total += size;
    if (total > limits.totalBytes) throw new TarDamaged(`the archive holds more than ${limits.totalBytes} bytes`);
    const state = { left: size };
    yield { path, size, body: body(pieces, state) };
    for await (const skipped of body(pieces, state)) void skipped;
    await pieces.exact(padding(size));
  }
}
