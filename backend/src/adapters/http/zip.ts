/* A .zip of small files, given as text or as base64, for downloads the installation makes itself: the agent skill and a
   design's handoff. The same files always make the same bytes. */
import { crc32, deflateRawSync } from 'node:zlib';

/** 1 January 1980, the format's first date. */
const date = 0x21;
const deflated = 8;

const signature = (value: number) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
};

/** Version needed 2.0, the UTF-8 name flag, the method, the date, checksum and sizes. */
function fieldsOf(name: Buffer, data: Buffer, packed: Buffer): Buffer {
  const fields = Buffer.alloc(26);
  fields.writeUInt16LE(20, 0);
  fields.writeUInt16LE(0x0800, 2);
  fields.writeUInt16LE(deflated, 4);
  fields.writeUInt16LE(date, 8);
  fields.writeUInt32LE(crc32(data), 10);
  fields.writeUInt32LE(packed.length, 14);
  fields.writeUInt32LE(data.length, 18);
  fields.writeUInt16LE(name.length, 22);
  return fields;
}

export function zipOf(files: readonly { path: string; text: string; base64?: boolean }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const { path, text, base64 } of files) {
    const name = Buffer.from(path, 'utf8');
    const data = Buffer.from(text, base64 ? 'base64' : 'utf8');
    const packed = deflateRawSync(data);
    const fields = fieldsOf(name, data, packed);
    const local = Buffer.concat([signature(0x04034b50), fields, name, packed]);
    // Comment length, disk and attributes are zero; the last four bytes say where the file starts.
    const rest = Buffer.alloc(14);
    rest.writeUInt32LE(offset, 10);
    centrals.push(Buffer.concat([signature(0x02014b50), Buffer.from([20, 0]), fields, rest, name]));
    locals.push(local);
    offset += local.length;
  }
  const central = Buffer.concat(centrals);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(files.length, 4);
  end.writeUInt16LE(files.length, 6);
  end.writeUInt32LE(central.length, 8);
  end.writeUInt32LE(offset, 12);
  return Buffer.concat([...locals, central, signature(0x06054b50), end]);
}
