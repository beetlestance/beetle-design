/* The components' files of a named version, and which named version each checksum an app holds is from.
   Versions never change, so two things are kept: each component's file, by the hash of its source,
   which most versions share; and for each project, the newest named version that has each source. */
import type { DesignAppFilesResponse } from '@beetle-design/contracts';
import { appFormat } from '../domain/app-files.js';
import {
  componentCssOf,
  componentFile,
  componentFormatNumbers,
  componentSources,
  type ComponentSource,
} from '../domain/app-component-files.js';
import type { DesignProblem } from '../domain/design.js';
import { boundedCache, entryBytes, megabytes } from './bounded-cache.js';
import { hashOf, textOf, type DesignDeps } from './design.js';
import { inParallel } from './in-parallel.js';

/** A component's file, why it cannot be written, or neither when it has no style. */
interface Rendered {
  file?: { text: string; sha256: string };
  problem?: string;
}

const rendered = boundedCache<string, Rendered>(
  megabytes(4),
  (value, key) => entryBytes(key) + 100 + 2 * (value.file?.text.length ?? 0),
);

async function render(deps: DesignDeps, at: Omit<ComponentSource, 'path'>, format: number): Promise<Rendered> {
  const key = `${format}/${at.name}/${at.sha256}`;
  const known = rendered.get(key);
  if (known) return known;
  const css = componentCssOf(at.name, await textOf(deps, at.sha256), format);
  let made: Rendered = {};
  if (!css.ok) made = { problem: css.message };
  else if (css.text !== undefined)
    made = { file: { text: css.text, sha256: await hashOf(new TextEncoder().encode(css.text)) } };
  rendered.set(key, made);
  return made;
}

/** What all the files of one version may weigh. */
const mostBytes = 8 * 1024 * 1024;

type Files = DesignAppFilesResponse['files'];

export async function writtenComponents(
  deps: DesignDeps,
  project: string,
  version: string,
): Promise<{ ok: true; files: Files } | { ok: false; problems: DesignProblem[] }> {
  const sources = componentSources((await deps.designs.version(project, version))?.files ?? []);
  const made = await inParallel(sources, async (at) => ({ ...at, ...(await render(deps, at, appFormat)) }));
  const problems = made.flatMap(({ path, problem }) => (problem ? [{ path, message: `its <style> ${problem}` }] : []));
  if (problems.length) return { ok: false, problems: problems.slice(0, 20) };
  const files = made.flatMap(({ name, file }) => (file ? [{ path: componentFile(name), ...file }] : []));
  if (files.reduce((sum, file) => sum + file.text.length, 0) > mostBytes)
    return { ok: false, problems: [{ path: 'components/', message: 'the files would be larger than 8 MiB' }] };
  return { ok: true, files };
}

interface Named {
  id: string;
  name: string;
}

/** By component name, each source hash and the newest named version that has it. */
interface History {
  ids: readonly string[];
  sources: ReadonlyMap<string, ReadonlyMap<string, number>>;
  entries: number;
}

const histories = boundedCache<string, History>(
  megabytes(4),
  (value, key) => entryBytes(key) + 80 * value.ids.length + 150 * value.entries,
);

/** A copy with the components of the versions from `from` on put in. */
function withVersions(known: History | undefined, added: readonly ComponentSource[][], from: number) {
  const sources = new Map([...(known?.sources ?? [])].map(([name, hashes]) => [name, new Map(hashes)]));
  let entries = known?.entries ?? 0;
  added.forEach((list, i) => {
    for (const { name, sha256 } of list) {
      const hashes = sources.get(name) ?? new Map<string, number>();
      if (!hashes.has(sha256)) entries += 1;
      sources.set(name, hashes.set(sha256, from + i));
    }
  });
  return { sources, entries };
}

/** Reads only the named versions that were not there the last time. */
async function historyOf(deps: DesignDeps, project: string, named: readonly Named[]): Promise<History> {
  const kept = histories.get(project);
  const usable = kept && kept.ids.every((id, i) => named[i]?.id === id) ? kept : undefined;
  const from = usable?.ids.length ?? 0;
  if (usable && from === named.length) return usable;
  const added = await inParallel(named.slice(from), async ({ id }) =>
    componentSources((await deps.designs.version(project, id))?.files ?? []),
  );
  const history = { ...withVersions(usable, added, from), ids: named.map(({ id }) => id) };
  histories.set(project, history);
  return history;
}

/** The newest named version whose file for the component has this checksum. */
async function newest(deps: DesignDeps, history: History, { name, sha256 }: { name: string; sha256: string }) {
  // Newest first, so a copy that is up to date is told from one source.
  const sources = [...(history.sources.get(name) ?? [])].sort((a, b) => b[1] - a[1]);
  for (const [source, index] of sources)
    for (const format of componentFormatNumbers)
      if ((await render(deps, { name, sha256: source }, format)).file?.sha256 === sha256) return { index, format };
  return undefined;
}

export async function knownComponents(
  deps: DesignDeps,
  project: string,
  { named, held }: { named: readonly Named[]; held: readonly { path: string; sha256: string }[] },
): Promise<DesignAppFilesResponse['known']> {
  const asked = held.flatMap((file) => {
    const name = /^components\/(.+)\.css$/.exec(file.path)?.[1];
    return name === undefined ? [] : [{ ...file, name }];
  });
  if (!asked.length) return [];
  const history = await historyOf(deps, project, named);
  const found = await inParallel(asked, async ({ name, path, sha256 }) => {
    const at = await newest(deps, history, { name, sha256 });
    if (!at) return [];
    const changedIn = named[at.index + 1]?.name;
    const from = (named[at.index] as Named).name;
    return [{ path, sha256, from, ...(changedIn && { changedIn }), format: at.format }];
  });
  return found.flat();
}
