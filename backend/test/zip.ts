/* Builds .zip archives for import tests, including the hostile shapes the reader must refuse. */
import { crc32, deflateRawSync } from 'node:zlib';

export interface ZipItem {
  name: string;
  data?: Buffer;
  /** 0 stored, 8 deflate (default). */
  method?: number;
  flags?: number;
  /** A Unix mode such as 0o120777 for a symbolic link; the entry is then made on Unix. */
  mode?: number;
  /** Overrides the uncompressed size both headers declare. */
  size?: number;
}

function headers(item: ZipItem, packed: Buffer, offset: number) {
  const name = Buffer.from(item.name, 'utf8');
  const data = item.data ?? Buffer.alloc(0);
  const method = item.method ?? 8;
  const size = item.size ?? data.length;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(item.flags ?? 0, 6);
  local.writeUInt16LE(method, 8);
  local.writeUInt32LE(crc32(data), 14);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt32LE(size, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(item.mode === undefined ? 20 : 0x0314, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(item.flags ?? 0, 8);
  central.writeUInt16LE(method, 10);
  central.writeUInt32LE(crc32(data), 16);
  central.writeUInt32LE(packed.length, 20);
  central.writeUInt32LE(size, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(item.mode === undefined ? 0 : (item.mode << 16) >>> 0, 38);
  central.writeUInt32LE(offset, 42);
  return { local: Buffer.concat([local, name, packed]), central: Buffer.concat([central, name]) };
}

export function zip(items: readonly ZipItem[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const item of items) {
    const data = item.data ?? Buffer.alloc(0);
    const packed = (item.method ?? 8) === 8 ? deflateRawSync(data) : data;
    const { local, central } = headers(item, packed, offset);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(items.length, 8);
  end.writeUInt16LE(items.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/** Every file of a folder-like list, under an optional top folder. */
export const zipFiles = (files: readonly { path: string; bytes: Buffer | string }[], top = '') =>
  zip(files.map((f) => ({ name: `${top}${f.path}`, data: Buffer.from(f.bytes) })));
