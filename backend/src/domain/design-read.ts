/* Reading a design small (D2 step 3): a search by text, and what one version changed against
   another by element. The outline is design-outline.ts's. Pure: files in, answers out. */
import { elementsOf, signatureOf } from './design-html.js';

/** Lines containing the text (case ignored), with the first element id on the line. */
export function search(files: ReadonlyMap<string, string>, query: string, limit = 100) {
  const needle = query.toLowerCase();
  const matches: { file: string; line: number; id?: string; text: string }[] = [];
  let truncated = false;
  for (const path of [...files.keys()].sort()) {
    const lines = (files.get(path) ?? '').split('\n');
    for (const [i, line] of lines.entries()) {
      if (!line.toLowerCase().includes(needle)) continue;
      if (matches.length >= limit) {
        truncated = true;
        break;
      }
      const id = /data-id="([A-Za-z0-9_-]{1,32})"/.exec(line)?.[1];
      matches.push({ file: path, line: i + 1, ...(id ? { id } : {}), text: line.trim().slice(0, 200) });
    }
  }
  return { matches, truncated };
}

type Change = { file: string; id: string; change: 'added' | 'removed' | 'changed' };

const shapes = (text: string | undefined) =>
  new Map(text === undefined ? [] : elementsOf(text).flatMap((e) => (e.id ? [[e.id, signatureOf(e)] as const] : [])));

function elementChanges(path: string, a: string | undefined, b: string | undefined): Change[] {
  const before = shapes(a);
  const after = shapes(b);
  const out: Change[] = [];
  for (const [id, shape] of after) {
    const old = before.get(id);
    if (old === undefined) out.push({ file: path, id, change: 'added' });
    else if (old !== shape) out.push({ file: path, id, change: 'changed' });
  }
  for (const id of before.keys()) if (!after.has(id)) out.push({ file: path, id, change: 'removed' });
  return out;
}

/** Files and elements that differ between two versions' files. */
export function changes(from: ReadonlyMap<string, string>, to: ReadonlyMap<string, string>) {
  const paths = [...new Set([...from.keys(), ...to.keys()])].sort();
  const files = { added: [] as string[], removed: [] as string[], changed: [] as string[] };
  const elements: Change[] = [];
  for (const path of paths) {
    const [a, b] = [from.get(path), to.get(path)];
    if (a === b) continue;
    (a === undefined ? files.added : b === undefined ? files.removed : files.changed).push(path);
    if (path.endsWith('.html')) elements.push(...elementChanges(path, a, b));
  }
  return { files, elements: elements.slice(0, 5000) };
}
