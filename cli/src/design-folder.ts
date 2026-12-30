/* A design's files to and from this computer, byte for byte: create it from a folder, write its
   files to one, print one, or put one in place. */
import { isBase64 } from '@beetle-design/contracts/folders';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { bytesOf } from './call.js';
import { Failure, wrong } from './failure.js';
import { sendJson } from './http.js';
import type { Settings } from './settings.js';

interface DesignFile {
  path: string;
  text: string;
}

interface Files {
  version: { id: string; name: string | null };
  files: DesignFile[];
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

const designPath = /^[a-z0-9.-]+(\/[a-z0-9.-]+){0,3}$/;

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

const versionFiles = (at: Settings, version: string, direction: string | undefined) =>
  sendJson<Files>(at, 'GET', `${projectOf(at)}/versions/${encodeURIComponent(version)}/files${inDirection(direction)}`);

export async function createDesign(
  at: Settings,
  folder: string | undefined,
  { message, organisation }: { message?: string | undefined; organisation?: string | undefined },
) {
  if (!folder) throw wrong('design create needs the folder that holds design.json.');
  const path = projectOf(at);
  const entries = await readdir(folder, { recursive: true, withFileTypes: true }).catch(() => {
    throw wrong(`${folder} is not a folder.`);
  });
  const files: DesignFile[] = [];
  for (const entry of entries.filter((e) => e.isFile())) {
    const file = join(entry.parentPath, entry.name);
    const inside = relative(folder, file).split(sep).join('/');
    // Hidden files, and what stands in hidden folders such as .git, are not the design's.
    if (inside.split('/').some((part) => part.startsWith('.'))) continue;
    files.push({ path: inside, text: read(await readFile(file), inside, file) });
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
  const there = await readdir(folder).catch(() => []);
  if (there.length) throw wrong(`${folder} is not empty.`);
  for (const { path, text } of found.files) {
    // Never outside the folder, whatever the installation answers.
    if (!designPath.test(path) || path.includes('..')) throw new Failure(`Refused an odd path: ${path}`);
    await mkdir(dirname(join(folder, path)), { recursive: true });
    await writeFile(join(folder, path), text, isBase64(path) ? 'base64' : 'utf8');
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
