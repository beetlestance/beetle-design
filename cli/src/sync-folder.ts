/* What `sync` finds in the design's folder. The folder may come from a repository anyone wrote, so
   nothing is read or written through a link that leads out of it, and `.beetle-design` cannot name a
   folder outside its own. */
import { createHash } from 'node:crypto';
import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { Failure, wrong } from './failure.js';
import { projectFile, type Settings } from './settings.js';

/** The files a design may write into an app. */
export const appPath = /^(tokens\.css|components\/[a-z0-9][a-z0-9-]{0,39}\.css)$/;

export interface Held {
  path: string;
  /** Of the bytes with CRLF line endings read as LF; none for a file not summed. */
  sha256?: string;
}

/** A design's own files are far smaller: a larger one is not read, and is no version's. */
const largest = 8 * 1024 * 1024;
const mostFiles = 10_000;

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code;

async function exists(path: string): Promise<boolean> {
  return lstat(path).then(
    () => true,
    (error: unknown) => {
      if (codeOf(error) === 'ENOENT') return false;
      throw new Failure(`${path} could not be read (${codeOf(error)}).`);
    },
  );
}

/** Where a path leads, links followed, whether or not it is there yet. */
async function leadsTo(path: string): Promise<string> {
  if (await exists(path))
    return realpath(path).catch(() => {
      throw new Failure(`Refused ${path}: it is a link that leads nowhere.`);
    });
  return dirname(path) === path ? path : join(await leadsTo(dirname(path)), basename(path));
}

const within = (folder: string, path: string) => {
  const inside = relative(folder, path);
  return !isAbsolute(inside) && inside !== '..' && !inside.startsWith(`..${sep}`);
};

/** A design file's place in the folder, refused when a link leads out of it. */
export async function targetIn(folder: string, path: string): Promise<string> {
  const file = join(folder, path);
  if (!within(await leadsTo(folder), await leadsTo(file)))
    throw new Failure(`Refused ${file}: a link leads out of ${folder}.`);
  return file;
}

async function folderOf(at: Settings, given: string | undefined): Promise<string> {
  if (given !== undefined) return resolve(given);
  const { folder, root } = at.design as NonNullable<Settings['design']>;
  if (!root) return resolve(folder);
  const found = resolve(root, folder);
  if (isAbsolute(folder) || !within(await leadsTo(root), await leadsTo(found)))
    throw wrong(`"folder" in ${join(root, projectFile)} must be a folder inside ${root}.`);
  return found;
}

/** Every file below the folder, hidden ones and links to folders aside. */
async function listed(folder: string, under = '', found: string[] = []): Promise<string[]> {
  const entries = await readdir(join(folder, under), { withFileTypes: true }).catch((error: unknown) => {
    if (codeOf(error) === 'ENOENT') return [];
    throw new Failure(`${join(folder, under)} could not be read (${codeOf(error)}).`);
  });
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (entry.name.startsWith('.')) continue;
    const path = under ? `${under}/${entry.name}` : entry.name;
    if (entry.isDirectory()) await listed(folder, path, found);
    else found.push(path);
    if (found.length > mostFiles) throw wrong(`${folder} holds too many files to be the design’s folder.`);
  }
  return found;
}

async function sumOf(file: string): Promise<string | undefined> {
  const found = await stat(file);
  if (!found.isFile()) throw new Failure(`${file} is not a file.`);
  if (found.size > largest) return undefined;
  // One character a byte, so only the line endings change.
  const text = (await readFile(file)).toString('latin1').replaceAll('\r\n', '\n');
  return createHash('sha256').update(text, 'latin1').digest('hex');
}

/** The folder, and what it holds: the design's kinds of file summed, any other only named. */
export async function heldIn(at: Settings, given: string | undefined, tokensOnly: boolean) {
  const folder = await folderOf(at, given);
  const found = await listed(folder);
  const inScope = (path: string) => !tokensOnly || !path.startsWith('components/') || !appPath.test(path);
  // A folder by the name of a design file is not listed: found here, it is refused below.
  if (!found.includes('tokens.css') && (await exists(join(folder, 'tokens.css')))) found.push('tokens.css');
  const held: Held[] = [];
  for (const path of found.filter(inScope)) {
    if (!appPath.test(path)) held.push({ path });
    else {
      const sha256 = await sumOf(await targetIn(folder, path));
      held.push({ path, ...(sha256 && { sha256 }) });
    }
  }
  return { folder, held };
}
