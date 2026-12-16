/* The import route's .zip reader (decision 020): a port of the page's reader
   (web/src/features/home/upload/zip.ts, decision 017) with the same rules and sentences; keep
   the two in step. It reads the central directory, then each entry by byte range, so the archive
   is never loaded whole, and refuses encryption, ZIP64, split archives, links, odd paths and
   bomb-like sizes. */

/** The archive as byte ranges, read piece by piece from the staged file. */
export interface ZipSource {
  readonly size: number;
  read(offset: number, length: number): Promise<Uint8Array>;
}

/** One regular file in the archive, as the central directory describes it. */
export interface ZipEntry {
  path: string;
  method: 0 | 8;
  crc32: number;
  compressedSize: number;
  size: number;
  headerOffset: number;
  /** The name's bytes, compared with the local header's copy before the entry is read. */
  rawName: Uint8Array;
}

/** A refusal with a sentence a reviewer can act on. */
export class ZipRefusal extends Error {}

const MiB = 1024 * 1024;

/** The bundle limits (40,001 files, 40 MiB a file) plus bounds an import never needs. */
export const zipLimits = {
  records: 50_000,
  files: 40_001,
  entryBytes: 40 * MiB,
  totalBytes: 4 * 1024 * MiB,
  /** Uncompressed to compressed; PNG barely compresses and JSON rarely passes 50. */
  ratio: 200,
  /** Entries smaller than this are not held to the ratio. */
  ratioFloor: MiB,
  pathLength: 1024,
} as const;

const signatures = { end: 0x06054b50, central: 0x02014b50, zip64Locator: 0x07064b50 } as const;
const endLength = 22;
const notZip = 'This file is not a .zip archive.';
export const damaged = 'The .zip archive is damaged or incomplete.';

export const quote = (path: string) => `“${path.length > 120 ? `${path.slice(0, 120)}…` : path}”`;
const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

interface End {
  records: number;
  directorySize: number;
  directoryOffset: number;
}

function parseEnd(data: DataView, at: number, position: number): End {
  if (at >= 20 && data.getUint32(at - 20, true) === signatures.zip64Locator)
    throw new ZipRefusal('ZIP64 archives are not supported; an import never needs one. Make a plain .zip.');
  const [disk, directoryDisk, onDisk, records] = [4, 6, 8, 10].map((o) => data.getUint16(at + o, true));
  const directorySize = data.getUint32(at + 12, true);
  const directoryOffset = data.getUint32(at + 16, true);
  if (disk !== 0 || directoryDisk !== 0 || onDisk !== records)
    throw new ZipRefusal('Split .zip archives are not supported; make one archive.');
  if (directoryOffset + directorySize !== position) throw new ZipRefusal(damaged);
  return { records: records as number, directorySize, directoryOffset };
}

/** The end record: the last signature whose comment runs exactly to the end of the file. */
async function endRecord(source: ZipSource): Promise<End> {
  if (source.size < endLength) throw new ZipRefusal(notZip);
  const tailLength = Math.min(source.size, endLength + 0xffff);
  const start = source.size - tailLength;
  const tail = await source.read(start, tailLength);
  const data = view(tail);
  for (let at = tail.length - endLength; at >= 0; at--) {
    if (data.getUint32(at, true) !== signatures.end) continue;
    if (at + endLength + data.getUint16(at + 20, true) !== tail.length) continue;
    return parseEnd(data, at, start + at);
  }
  throw new ZipRefusal(notZip);
}

interface RawRecord {
  host: number;
  flags: number;
  method: number;
  crc32: number;
  compressedSize: number;
  size: number;
  attributes: number;
  headerOffset: number;
  rawName: Uint8Array;
  name: string;
}

const names = new TextDecoder('utf-8', { fatal: true });

function decodeName(bytes: Uint8Array): string {
  try {
    return names.decode(bytes);
  } catch {
    throw new ZipRefusal('An entry’s name is not valid UTF-8; make the .zip again with UTF-8 names.');
  }
}

function parseRecord(bytes: Uint8Array, at: number): { record: RawRecord; next: number } {
  const data = view(bytes);
  if (at + 46 > bytes.length || data.getUint32(at, true) !== signatures.central) throw new ZipRefusal(damaged);
  const nameLength = data.getUint16(at + 28, true);
  const next = at + 46 + nameLength + data.getUint16(at + 30, true) + data.getUint16(at + 32, true);
  if (next > bytes.length) throw new ZipRefusal(damaged);
  const rawName = bytes.slice(at + 46, at + 46 + nameLength);
  const record = {
    host: data.getUint8(at + 5),
    flags: data.getUint16(at + 8, true),
    method: data.getUint16(at + 10, true),
    crc32: data.getUint32(at + 16, true),
    compressedSize: data.getUint32(at + 20, true),
    size: data.getUint32(at + 24, true),
    attributes: data.getUint32(at + 38, true),
    headerOffset: data.getUint32(at + 42, true),
    rawName,
    name: decodeName(rawName),
  };
  return { record, next };
}

const hasControl = (name: string) => [...name].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f);

/** Why a stored name cannot be a bundle path, or undefined. Folders end in "/". */
export function pathProblem(name: string): string | undefined {
  if (name.length === 0 || name.length > zipLimits.pathLength) return 'its name is empty or over 1,024 characters';
  if (name.includes('\\')) return 'its name has a backslash';
  if (hasControl(name)) return 'its name has a control character';
  if (name.startsWith('/') || /^[A-Za-z]:/.test(name)) return 'its path is absolute';
  const parts = name.replace(/\/$/, '').split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..')) return 'its path has an empty, “.” or “..” part';
  return undefined;
}

const unixTypes = { mask: 0o170000, file: 0o100000, folder: 0o040000, link: 0o120000 } as const;

const unixType = (record: RawRecord) => (record.host === 3 ? (record.attributes >>> 16) & unixTypes.mask : 0);

/** A link, device or anything but a regular file or folder is refused. */
function checkType(record: RawRecord) {
  const type = unixType(record);
  if (type === unixTypes.link) throw new ZipRefusal(`${quote(record.name)} is a symbolic link; links are refused.`);
  if (type !== 0 && type !== unixTypes.file && type !== unixTypes.folder)
    throw new ZipRefusal(`${quote(record.name)} is not a regular file or folder.`);
  return type;
}

/** File or folder: a folder's name ends in "/" and it holds no bytes. */
function kindOf(record: RawRecord): 'file' | 'folder' {
  const type = checkType(record);
  const slash = record.name.endsWith('/');
  if (!slash && (type === unixTypes.folder || (record.attributes & 0x10) !== 0)) throw new ZipRefusal(damaged);
  if (slash && record.size !== 0) throw new ZipRefusal(damaged);
  return slash ? 'folder' : 'file';
}

function sizeProblem(record: RawRecord): string | undefined {
  const { size, compressedSize, method } = record;
  if (size === 0) return 'is empty';
  if (size > zipLimits.entryBytes) return `is ${size.toLocaleString('en')} bytes; one file may be at most 40 MiB`;
  if (method === 0 && compressedSize !== size) return 'has a stored size that does not match';
  if (size > zipLimits.ratioFloor && size > compressedSize * zipLimits.ratio)
    return `unpacks to over ${zipLimits.ratio} times its packed size, which no screenshot or report does`;
  return undefined;
}

/** Every check on one record that needs nothing else; answers undefined for a folder. */
function checkRecord(record: RawRecord): ZipEntry | undefined {
  const path = pathProblem(record.name);
  if (path) throw new ZipRefusal(`${quote(record.name)} is refused: ${path}.`);
  if ((record.flags & 0x41) !== 0) throw new ZipRefusal(`${quote(record.name)} is encrypted; send a plain .zip.`);
  if ([record.size, record.compressedSize, record.headerOffset].includes(0xffffffff))
    throw new ZipRefusal('ZIP64 archives are not supported; an import never needs one. Make a plain .zip.');
  if (kindOf(record) === 'folder') return undefined;
  if (record.method !== 0 && record.method !== 8)
    throw new ZipRefusal(`${quote(record.name)} is packed with a method other than deflate; make a plain .zip.`);
  const size = sizeProblem(record);
  if (size) throw new ZipRefusal(`${quote(record.name)} ${size}.`);
  const { name, method, crc32, compressedSize, headerOffset, rawName } = record;
  return { path: name, method, crc32, compressedSize, size: record.size, headerOffset, rawName };
}

/** Operating-system litter a .zip tool may add; it is skipped, never unpacked. */
export const isLitter = (path: string) => path.startsWith('__MACOSX/') || /(^|\/)\.DS_Store$/.test(path);

function checkNames(entries: readonly ZipEntry[], folders: readonly string[]) {
  const seen = new Set<string>();
  for (const name of [...entries.map((e) => e.path), ...folders.map((f) => f.slice(0, -1))]) {
    const key = name.toLowerCase();
    if (seen.has(key)) throw new ZipRefusal(`${quote(name)} is in the archive twice.`);
    seen.add(key);
  }
  const files = new Set(entries.map((e) => e.path.toLowerCase()));
  for (const entry of entries) {
    const parts = entry.path.toLowerCase().split('/');
    for (let n = 1; n < parts.length; n++)
      if (files.has(parts.slice(0, n).join('/')))
        throw new ZipRefusal(`${quote(entry.path)} sits under a file of the same name as its folder.`);
  }
}

function checkTotals(entries: readonly ZipEntry[]) {
  if (entries.length === 0) throw new ZipRefusal('The .zip archive has no files.');
  if (entries.length > zipLimits.files)
    throw new ZipRefusal(
      `The archive has ${entries.length.toLocaleString('en')} files; an import takes at most 40,001.`,
    );
  const total = entries.reduce((sum, e) => sum + e.size, 0);
  if (total > zipLimits.totalBytes)
    throw new ZipRefusal('The archive unpacks to over 4 GiB, the most one import takes.');
}

/** Every regular file in the archive, after all checks that need only the central directory. */
export async function readEntries(source: ZipSource): Promise<{ entries: ZipEntry[]; directoryOffset: number }> {
  const end = await endRecord(source);
  if (end.records > zipLimits.records)
    throw new ZipRefusal(`The archive has ${end.records.toLocaleString('en')} entries; an import needs far fewer.`);
  const directory = await source.read(end.directoryOffset, end.directorySize);
  const entries: ZipEntry[] = [];
  const folders: string[] = [];
  let at = 0;
  for (let n = 0; n < end.records; n++) {
    const { record, next } = parseRecord(directory, at);
    at = next;
    const entry = checkRecord(record);
    if (isLitter(record.name)) continue;
    if (entry) entries.push(entry);
    else folders.push(record.name);
  }
  if (at !== directory.length) throw new ZipRefusal(damaged);
  checkNames(entries, folders);
  checkTotals(entries);
  return { entries, directoryOffset: end.directoryOffset };
}
