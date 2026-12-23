/* A .zip of one small text file, stored uncompressed: the agent skill's download. */
import { crc32 } from 'node:zlib';

/** 1 January 1980, the format's first date: the same content always makes the same bytes. */
const date = 0x21;

/** Version needed 2.0, the UTF-8 name flag, no compression, the date, checksum and sizes. */
function common(data: Buffer, name: Buffer): Buffer {
  const header = Buffer.alloc(26);
  header.writeUInt16LE(20, 0);
  header.writeUInt16LE(0x0800, 2);
  header.writeUInt16LE(date, 8);
  header.writeUInt32LE(crc32(data), 10);
  header.writeUInt32LE(data.length, 14);
  header.writeUInt32LE(data.length, 18);
  header.writeUInt16LE(name.length, 22);
  return header;
}

const signature = (value: number) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
};

export function zipOf(path: string, text: string): Buffer {
  const name = Buffer.from(path, 'utf8');
  const data = Buffer.from(text, 'utf8');
  const fields = common(data, name);
  const local = Buffer.concat([signature(0x04034b50), fields, name, data]);
  // Version made by, the local fields, then comment length, disk, attributes and offset, all zero.
  const central = Buffer.concat([signature(0x02014b50), Buffer.from([20, 0]), fields, Buffer.alloc(14), name]);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(1, 4);
  end.writeUInt16LE(1, 6);
  end.writeUInt32LE(central.length, 8);
  end.writeUInt32LE(local.length, 12);
  return Buffer.concat([local, central, signature(0x06054b50), end]);
}
