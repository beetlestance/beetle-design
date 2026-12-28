/* Reuse what a live query already owns. The browser can reclaim the raw response
   immediately, then the parsed version. Neither is retained by this index. */
import { checkDesignFilesResponse, type DesignFilesResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';
import type { Design } from './model.js';

interface Base {
  project: string;
  id: string;
  raw: WeakRef<DesignFilesResponse>;
  parsed: WeakRef<Design>;
  markup: Map<string, string>;
}
let last: Base | undefined;

export function rememberFiles(project: string, answer: DesignFilesResponse, design: Design) {
  if (typeof WeakRef === 'undefined') return;
  const markup = new Map<string, string>();
  for (const file of answer.files) if (file.path.endsWith('.html')) markup.set(file.sha256, file.path);
  last = { project, id: answer.version.id, raw: new WeakRef(answer), parsed: new WeakRef(design), markup };
}

function available(base: Base) {
  const raw = base.raw.deref();
  if (raw) return { markup: false, texts: new Map(raw.files.map((f) => [f.sha256, f.text])) };
  const design = base.parsed.deref();
  // The pages of a design kept as folders are made of its files, which are not kept.
  if (!design || design.folders) return;
  const texts = new Map<string, string>();
  for (const [hash, path] of base.markup) {
    const group = path.startsWith('components/') ? design.components : design.html;
    const text = group[path.slice(path.indexOf('/') + 1, -5)];
    if (typeof text === 'string') texts.set(hash, text);
  }
  if (texts.size) return { markup: true, texts };
}

function assemble(answer: DesignFilesResponse, texts: Map<string, string>): DesignFilesResponse | undefined {
  const { version, reused } = answer;
  if (!reused) return answer;
  const files = [...answer.files];
  if (files.length + reused.length > 2000) return;
  for (const f of files) texts.set(f.sha256, f.text);
  for (const ref of reused) {
    const text = texts.get(ref.sha256);
    if (text === undefined) return;
    files.push({ ...ref, text });
  }
  if (new Set(files.map((f) => f.path)).size !== files.length) return;
  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  return { version, files };
}

export async function readVersionFiles(project: string, path: string, signal: AbortSignal) {
  const base = last?.project === project ? last : undefined;
  const known = base && available(base);
  const read = (suffix: string) => getJson(path + suffix, checkDesignFilesResponse, signal);
  if (base && known) {
    const delta = await read(`?since=${base.id}${known.markup ? '&markup=1' : ''}`);
    const assembled = assemble(delta, known.texts);
    if (assembled) return assembled;
  }
  const full = await read('');
  if (full.reused?.length) throw new Error('Missing files in the requested version.');
  return full;
}
