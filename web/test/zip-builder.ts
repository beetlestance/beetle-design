/* Builds .zip archives byte by byte for tests, including hostile ones the browser must refuse. */
import { crc32, deflateRawSync } from 'node:zlib';

export interface Item {
  name: string;
  data?: Uint8Array;
  method?: 0 | 8;
  /** Unix mode in the external attributes (host 3); default a regular file, 0o100644. */
  mode?: number;
  flags?: number;
  /** Overrides for the central directory's sizes and checksum. */
  size?: number;
  compressedSize?: number;
  crc?: number;
  /** The local header's name, when it should differ from the central one. */
  localName?: string;
  headerOffset?: number;
}

export interface Built {
  item: Item;
  local: Uint8Array;
  packed: Uint8Array;
}

const text = new TextEncoder();
export const bytes = (s: string) => text.encode(s);

export function pack(item: Item): Built {
  const data = item.data ?? new Uint8Array();
  const packed = item.method === 0 ? data : new Uint8Array(deflateRawSync(data));
  const name = bytes(item.localName ?? item.name);
  const local = new Uint8Array(30 + name.length);
  const v = new DataView(local.buffer);
  v.setUint32(0, 0x04034b50, true);
  v.setUint16(4, 20, true);
  v.setUint16(6, item.flags ?? 0x800, true);
  v.setUint16(8, item.method ?? 8, true);
  v.setUint32(14, crc32(data), true);
  v.setUint32(18, packed.length, true);
  v.setUint32(22, data.length, true);
  v.setUint16(26, name.length, true);
  local.set(name, 30);
  return { item, local, packed };
}

export function central(built: Built, offset: number): Uint8Array {
  const { item, packed } = built;
  const data = item.data ?? new Uint8Array();
  const name = bytes(item.name);
  const record = new Uint8Array(46 + name.length);
  const v = new DataView(record.buffer);
  v.setUint32(0, 0x02014b50, true);
  v.setUint16(4, (3 << 8) | 20, true);
  v.setUint16(6, 20, true);
  v.setUint16(8, item.flags ?? 0x800, true);
  v.setUint16(10, item.method ?? 8, true);
  v.setUint32(16, item.crc ?? crc32(data), true);
  v.setUint32(20, item.compressedSize ?? packed.length, true);
  v.setUint32(24, item.size ?? data.length, true);
  v.setUint16(28, name.length, true);
  const mode = item.mode ?? (item.name.endsWith('/') ? 0o040755 : 0o100644);
  v.setUint32(38, (mode << 16) >>> 0, true);
  v.setUint32(42, item.headerOffset ?? offset, true);
  record.set(name, 46);
  return record;
}

export function end(records: number, size: number, offset: number, comment = ''): Uint8Array {
  const note = bytes(comment);
  const out = new Uint8Array(22 + note.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, 0x06054b50, true);
  v.setUint16(8, records, true);
  v.setUint16(10, records, true);
  v.setUint32(12, size, true);
  v.setUint32(16, offset, true);
  v.setUint16(20, note.length, true);
  out.set(note, 22);
  return out;
}

export const join = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

/** A well-formed archive of these items, in order. */
export function zip(items: Item[], comment = ''): Uint8Array {
  const locals: Uint8Array[] = [];
  const records: Uint8Array[] = [];
  let offset = 0;
  for (const item of items) {
    const built = pack(item);
    records.push(central(built, offset));
    locals.push(built.local, built.packed);
    offset += built.local.length + built.packed.length;
  }
  const directory = join(records);
  return join([...locals, directory, end(items.length, directory.length, offset, comment)]);
}
