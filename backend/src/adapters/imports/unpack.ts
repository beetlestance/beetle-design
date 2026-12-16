/* Unpacks a checked archive into a folder: every local header is checked against the central
   directory before any byte is inflated, entries may not overlap, inflating (node:zlib) stops as
   soon as output passes the size the directory gave, and each file's CRC-32 must match. A port of
   the page's unpack.ts and bundle.ts (decision 017); the sentences are the same. */
import { createReadStream } from 'node:fs';
import { mkdir, open, type FileHandle } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Transform, type TransformCallback } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createInflateRaw, crc32 } from 'node:zlib';
import { damaged, quote, readEntries, ZipRefusal, type ZipEntry, type ZipSource } from './zip.js';

const localSignature = 0x04034b50;
const localLength = 30;

interface Range {
  start: number;
  end: number;
}
type Located = { entry: ZipEntry; range: Range };

/** The staged archive as byte ranges; a short read means the file is not what was received. */
export function fileSource(handle: FileHandle, size: number): ZipSource {
  return {
    size,
    async read(offset, length) {
      const bytes = Buffer.alloc(length);
      const { bytesRead } = await handle.read(bytes, 0, length, offset);
      if (bytesRead !== length) throw new ZipRefusal(damaged);
      return bytes;
    },
  };
}

/** Where the entry's data starts and ends, after checking its local header. */
async function locate(source: ZipSource, entry: ZipEntry, limit: number): Promise<Range> {
  const length = localLength + entry.rawName.length;
  if (entry.headerOffset + length > limit) throw new ZipRefusal(damaged);
  const head = await source.read(entry.headerOffset, length);
  const data = new DataView(head.buffer, head.byteOffset, head.byteLength);
  if (data.getUint32(0, true) !== localSignature) throw new ZipRefusal(damaged);
  if ((data.getUint16(6, true) & 0x41) !== 0)
    throw new ZipRefusal(`${quote(entry.path)} is encrypted; send a plain .zip.`);
  const name = head.subarray(localLength);
  if (data.getUint16(26, true) !== entry.rawName.length || name.some((byte, i) => byte !== entry.rawName[i]))
    throw new ZipRefusal(`${quote(entry.path)} has two different names in the archive.`);
  const start = entry.headerOffset + length + data.getUint16(28, true);
  const end = start + entry.compressedSize;
  if (end > limit) throw new ZipRefusal(damaged);
  return { start, end };
}

/** Entries share no byte: overlapping entries are a known way to build a .zip bomb. */
function checkOverlaps(located: readonly Located[]) {
  const sorted = [...located].sort((a, b) => a.entry.headerOffset - b.entry.headerOffset);
  for (let n = 1; n < sorted.length; n++) {
    const [before, after] = [sorted[n - 1] as Located, sorted[n] as Located];
    if (before.range.end > after.entry.headerOffset)
      throw new ZipRefusal(`${quote(after.entry.path)} overlaps another entry; the archive is not a plain .zip.`);
  }
}

/** Passes bytes through, refusing the first byte past the declared size, and keeps the CRC-32. */
class Bounded extends Transform {
  filled = 0;
  crc = 0;
  constructor(private readonly entry: ZipEntry) {
    super();
  }
  override _transform(chunk: Buffer, _encoding: BufferEncoding, done: TransformCallback) {
    if (this.filled + chunk.length > this.entry.size)
      return done(new ZipRefusal(`${quote(this.entry.path)} unpacks to more bytes than the archive says.`));
    this.filled += chunk.length;
    this.crc = crc32(chunk, this.crc);
    return done(null, chunk);
  }
}

/** Writes one entry's bytes to `target`, a new file; checks length and CRC-32. */
async function unpackOne(archive: string, located: Located, target: string): Promise<void> {
  const { entry, range } = located;
  await mkdir(dirname(target), { recursive: true, mode: 0o700 });
  const out = await open(target, 'wx', 0o600);
  const bounded = new Bounded(entry);
  const packed = createReadStream(archive, { start: range.start, end: range.end - 1, highWaterMark: 64 * 1024 });
  const steps = entry.method === 0 ? [packed, bounded] : [packed, createInflateRaw(), bounded];
  try {
    if (range.end > range.start) await pipeline([...steps, out.createWriteStream()]);
  } catch (error) {
    if (error instanceof ZipRefusal) throw error;
    throw new ZipRefusal(`${quote(entry.path)} is damaged and cannot be unpacked.`);
  } finally {
    await out.close().catch(() => undefined);
  }
  if (bounded.filled !== entry.size)
    throw new ZipRefusal(`${quote(entry.path)} is damaged: it is shorter than the archive says.`);
  if (bounded.crc >>> 0 !== entry.crc32)
    throw new ZipRefusal(`${quote(entry.path)} is damaged: its checksum does not match.`);
}

/** Checks the whole archive, every header before any byte is unpacked, then writes each regular
    file under `folder` at its archive path. Answers the paths written. Throws ZipRefusal. */
export async function unpackArchive(archive: string, size: number, folder: string): Promise<string[]> {
  const handle = await open(archive, 'r');
  const located: Located[] = [];
  try {
    const source = fileSource(handle, size);
    const { entries, directoryOffset } = await readEntries(source);
    for (const entry of entries) located.push({ entry, range: await locate(source, entry, directoryOffset) });
  } finally {
    await handle.close();
  }
  checkOverlaps(located);
  for (const item of located) await unpackOne(archive, item, join(folder, item.entry.path));
  return located.map((item) => item.entry.path);
}
