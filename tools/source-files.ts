import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

const ignored = new Set(['node_modules', 'dist', '.agent-work']);

/** Every file under `root` whose name matches, sorted, skipping installed and built folders. */
export async function sourceFiles(root: string, match = /\.[cm]?[jt]sx?$/): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(
    entries
      .filter((entry) => !ignored.has(entry.name))
      .map(async (entry) => {
        const path = join(root, entry.name);
        if (entry.isDirectory()) return sourceFiles(path, match);
        return match.test(entry.name) ? [path] : [];
      }),
  );
  return nested.flat().sort();
}
