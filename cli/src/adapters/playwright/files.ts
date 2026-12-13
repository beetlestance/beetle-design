/* Reading untrusted folders: every file must resolve inside the folder, symbolic links included. */
import { lstat, readdir, realpath, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

/** The folder's real path; refuses anything that is not a folder. */
export async function realFolder(dir: string): Promise<string> {
  const real = await realpath(dir).catch(() => undefined);
  const info = real ? await stat(real) : undefined;
  if (!real || !info?.isDirectory()) throw new Error(`${dir} is not a folder.`);
  return real;
}

/** True when something (a file, folder or link, even a broken one) is at the path. */
export const exists = (path: string) =>
  lstat(path).then(
    () => true,
    () => false,
  );

/**
 * The real path of a file that must stay inside `root` (a real path). Refuses a missing
 * file, a folder, and a path or symbolic link that leads outside the folder.
 */
export async function fileInside(root: string, file: string, what: string): Promise<string> {
  const real = await realpath(file).catch(() => undefined);
  if (!real) throw new Error(`${what} is not at ${file}.`);
  if (!real.startsWith(root + sep))
    throw new Error(`${what} leads outside ${root} (to ${real}); every file must stay inside the folder.`);
  if (!(await stat(real)).isFile()) throw new Error(`${what} at ${file} is not a file.`);
  return real;
}

const skipped = new Set(['node_modules', '.git']);

/**
 * Every file under `dir`, as paths relative to `root`, sorted. Symbolic links to folders
 * are not followed (so nothing outside the folder is listed); links to files are listed
 * and checked by `fileInside` when read.
 */
export async function listFiles(root: string, dir = root): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((e) => {
      const path = join(dir, e.name);
      if (e.isDirectory()) return skipped.has(e.name) ? [] : listFiles(root, path);
      return e.isFile() || e.isSymbolicLink() ? [relative(root, path)] : [];
    }),
  );
  return nested.flat().sort();
}
