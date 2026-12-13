/* Reads one entry's bytes: checks its local header against the central directory, inflates with
   the browser's own DecompressionStream, never past the size the directory gave, and checks CRC-32. */
import { damaged, quote, ZipRefusal, type ZipEntry, type ZipSource } from './zip.js';

const localSignature = 0x04034b50;
const localLength = 30;
/** Compressed bytes fed to the inflater at a time; deflate expands at most about 1,032 times. */
const feed = 16 * 1024;

/** Where the entry's data starts and ends, after checking its local header. */
export async function locate(
  source: ZipSource,
  entry: ZipEntry,
  limit: number,
): Promise<{ start: number; end: number }> {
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

const table = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (table[(crc ^ byte) & 0xff] as number) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pieces(packed: Uint8Array): ReadableStream<Uint8Array<ArrayBuffer>> {
  let at = 0;
  return new ReadableStream<Uint8Array<ArrayBuffer>>(
    {
      pull(controller) {
        if (at >= packed.length) return controller.close();
        controller.enqueue(packed.slice(at, at + feed));
        at += feed;
      },
    },
    { highWaterMark: 0 },
  );
}

/** Inflates into exactly `size` bytes; more output stops at once, and less is damage. */
async function inflate(packed: Uint8Array, entry: ZipEntry): Promise<Uint8Array> {
  const out = new Uint8Array(entry.size);
  const reader = pieces(packed).pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  let filled = 0;
  try {
    for (let next = await reader.read(); !next.done; next = await reader.read()) {
      if (filled + next.value.length > out.length) {
        void reader.cancel();
        throw new ZipRefusal(`${quote(entry.path)} unpacks to more bytes than the archive says.`);
      }
      out.set(next.value, filled);
      filled += next.value.length;
    }
  } catch (error) {
    throw error instanceof ZipRefusal
      ? error
      : new ZipRefusal(`${quote(entry.path)} is damaged and cannot be unpacked.`);
  }
  if (filled !== out.length)
    throw new ZipRefusal(`${quote(entry.path)} is damaged: it is shorter than the archive says.`);
  return out;
}

/** The entry's bytes, unpacked and checked. */
export async function unpack(source: ZipSource, entry: ZipEntry, range: { start: number; end: number }) {
  const packed = await source.read(range.start, range.end - range.start);
  const bytes = entry.method === 0 ? packed : await inflate(packed, entry);
  if (crc32(bytes) !== entry.crc32)
    throw new ZipRefusal(`${quote(entry.path)} is damaged: its checksum does not match.`);
  return bytes;
}
