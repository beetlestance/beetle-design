/* A design's files to and from this computer, byte for byte: create it from a folder, write its
   files to one, print one, or put one in place. */
import { checkDesignFilesResponse } from '@beetle-design/contracts';
import { isBase64 } from '@beetle-design/contracts/folders';
import { mkdir, open, opendir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { bytesOf } from './call.js';
import { Failure, wrong } from './failure.js';
import { sendJson } from './http.js';
import type { Settings } from './settings.js';

interface DesignFile {
  path: string;
  text: string;
}

/** Bytes that are not UTF-8 would be changed on the way, so they are refused. */
function textOf(bytes: Buffer, path: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw wrong(
      `${path} is not text. A picture goes in assets/, as .webp, .png or .svg; a font in a style as a data: address.`,
    );
  }
}

const FILE_BYTES = 1024 * 1024;
const TOTAL_BYTES = 16 * 1024 * 1024;
const FILES = 10_000;

/** A design's files travel as text: a picture as its base64. */
const read = (bytes: Buffer, path: string, from: string) =>
  isBase64(path) ? bytes.toString('base64') : textOf(bytes, from);

export const projectOf = (at: Settings) => {
  if (!at.project) throw wrong('Name the project with --project, or run beetle-design init.');
  return `/projects/${encodeURIComponent(at.project)}/design`;
};

/** The query that names a direction, when the files are its and not the design's. */
export const inDirection = (direction: string | undefined) =>
  direction === undefined ? '' : `?direction=${encodeURIComponent(direction)}`;

async function versionFiles(at: Settings, version: string, direction: string | undefined) {
  const path = `${projectOf(at)}/versions/${encodeURIComponent(version)}/files${inDirection(direction)}`;
  const found = checkDesignFilesResponse(await sendJson(at, 'GET', path));
  if (!found.ok || found.value.reused?.length)
    throw new Failure('The installation sent an invalid or incomplete design. See beetle-design status.');
  const names = new Set<string>();
  let total = 0;
  for (const file of found.value.files) {
    if (names.has(file.path)) throw new Failure(`Duplicate design path: ${file.path}`);
    names.add(file.path);
    total += sizeOf(file);
    if (total > TOTAL_BYTES) throw new Failure('The design exceeds 16 MiB.');
  }
  return found.value;
}

function sizeOf({ path, text }: DesignFile) {
  const bytes = Buffer.byteLength(text);
  if (bytes > FILE_BYTES) throw wrong(`${path} exceeds 1 MiB.`);
  return bytes;
}

/** Read at most one byte past the limit, even if the file grows during the read. */
async function localFile(folder: string, path: string): Promise<DesignFile> {
  const handle = await open(join(folder, path), 'r');
  try {
    const buffer = Buffer.allocUnsafe(FILE_BYTES + 1);
    let used = 0;
    while (used < buffer.length) {
      const { bytesRead } = await handle.read(buffer, used, buffer.length - used);
      if (!bytesRead) break;
      used += bytesRead;
    }
    return { path, text: read(buffer.subarray(0, used), path, path) };
  } finally {
    await handle.close();
  }
}

/** Skip hidden trees before descending. Design paths have at most three directories. */
async function* paths(folder: string, prefix = ''): AsyncGenerator<string> {
  for await (const entry of await opendir(join(folder, prefix))) {
    if (entry.name.startsWith('.')) continue;
    const path = prefix + entry.name;
    if (entry.isFile()) yield path;
    if (!entry.isDirectory()) continue;
    if (path.split('/').length > 3) throw wrong(`${path} is too deep for a design.`);
    yield* paths(folder, path + '/');
  }
}

export async function createDesign(
  at: Settings,
  folder: string | undefined,
  { message, organisation }: { message?: string | undefined; organisation?: string | undefined },
) {
  if (!folder) throw wrong('design create needs the folder that holds design.json.');
  const path = projectOf(at);
  await (
    await opendir(folder).catch(() => {
      throw wrong(`${folder} is not a folder.`);
    })
  ).close();
  const files: DesignFile[] = [];
  let total = 0;
  for await (const inside of paths(folder)) {
    if (files.length >= FILES) throw wrong('A design holds at most 10,000 files.');
    const file = await localFile(folder, inside);
    total += sizeOf(file);
    if (total > TOTAL_BYTES) throw wrong('The design exceeds 16 MiB.');
    files.push(file);
  }
  return sendJson(at, 'POST', path, { files, ...(message && { message }), ...(organisation && { organisation }) });
}

export async function pullDesign(
  at: Settings,
  folder: string | undefined,
  { version, direction }: { version: string; direction?: string | undefined },
) {
  if (!folder) throw wrong('design pull needs a folder to write to.');
  const found = await versionFiles(at, version, direction);
  // Create a missing destination. Any other error opening or listing it must stop the pull.
  await mkdir(folder, { recursive: true }).catch(() => {
    throw wrong(`${folder} is not a folder that can be made.`);
  });
  for await (const entry of await opendir(folder)) throw wrong(`${folder} is not empty (contains ${entry.name}).`);
  for (const { path, text } of found.files) {
    await mkdir(dirname(join(folder, path)), { recursive: true });
    await writeFile(join(folder, path), text, { encoding: isBase64(path) ? 'base64' : 'utf8', flag: 'wx' });
  }
  return { version: found.version, files: found.files.length, folder };
}

/** One file as text, or lines `from-to` of it. */
export async function printFile(
  at: Settings,
  path: string | undefined,
  options: { version: string; direction?: string | undefined; lines?: string | undefined },
) {
  if (!path) throw wrong('design cat needs a path, such as screens/inbox/index.html.');
  const found = (await versionFiles(at, options.version, options.direction)).files.find((file) => file.path === path);
  if (!found) throw new Failure(`There is no ${path}.`);
  if (options.lines === undefined) return found.text;
  const range = /^([1-9]\d*)(?:-([1-9]\d*))?$/.exec(options.lines);
  if (!range) throw wrong('--lines is a line or a range, such as 12-40.');
  const from = Number(range[1]);
  return `${found.text
    .split('\n')
    .slice(from - 1, Number(range[2] ?? from))
    .join('\n')}\n`;
}

/** Puts a file from disk into the design, new or in place of the one there, as one checkpoint. */
export async function putFile(
  at: Settings,
  given: readonly string[],
  options: { message?: string | undefined; agent?: string | undefined; direction?: string | undefined },
) {
  const [path, local] = given;
  if (!path || !local)
    throw wrong('design put needs a design path and a local file: design put styles/base.css base.css');
  const text = read(await bytesOf(local), path, local);
  const { version, files } = await versionFiles(at, 'head', options.direction);
  const there = files.find((file) => file.path === path);
  if (there?.text === text) return { version, unchanged: true };
  const operations = [...(there ? [{ deleteFile: { file: path } }] : []), { writeFile: { file: path, text } }];
  const { message = `${there ? 'Replace' : 'Add'} ${path}`, agent } = options;
  return sendJson(at, 'POST', `${projectOf(at)}/operations${inDirection(options.direction)}`, {
    base: version.id,
    operations,
    message,
    ...(agent && { agent }),
  });
}
