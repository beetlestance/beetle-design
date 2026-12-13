/* The revision label of an adapter's input folder: its Git commit, `-dirty` with local changes. */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

/** The given label, else the folder's short commit (`-dirty` if changed), else `local`. */
export async function revisionOf(folder: string, given?: string): Promise<string> {
  if (given) return given;
  try {
    const run = (args: string[]) => promisify(execFile)('git', ['-C', folder, ...args]).then((r) => r.stdout.trim());
    const [head, dirty] = await Promise.all([
      run(['rev-parse', '--short', 'HEAD']),
      run(['status', '--porcelain', '--', '.']),
    ]);
    return dirty ? `${head}-dirty` : head;
  } catch {
    return 'local';
  }
}
