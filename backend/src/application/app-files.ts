/* The app's files of a named version, and which named version each checksum an app holds is from:
   tokens.css here, the components' in app-component-files.ts. A
   version never changes, so what its files sum to is kept: by the version, the hashes of the design's
   files it is written from, and by those hashes, which most versions share, the checksums. */
import type { DesignAppFilesRequest, DesignAppFilesResponse } from '@beetle-design/contracts';
import { appFiles, appFormat, appFormats, appSources, type AppSource } from '../domain/app-files.js';
import type { DesignProblem } from '../domain/design.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { DesignFileRef } from '../ports/design-store.js';
import { knownComponents, writtenComponents } from './app-component-files.js';
import { boundedCache, entryBytes, megabytes } from './bounded-cache.js';
import { hashOf, textOf, type DesignDeps } from './design.js';
import { inParallel } from './in-parallel.js';

interface Sum {
  path: string;
  sha256: string;
  format: number;
}

type Sources = Record<keyof AppSource, string>;
interface Named {
  id: string;
  name: string;
}

const sources = boundedCache<string, Sources>(megabytes(1), (_, key) => entryBytes(key) + 200);
const sums = boundedCache<string, readonly Sum[]>(megabytes(1), (list, key) => entryBytes(key) + 200 * list.length);

async function sourcesOf(deps: DesignDeps, project: string, version: string): Promise<Sources | undefined> {
  const key = `${project}/${version}`;
  const known = sources.get(key);
  if (known) return known;
  const files: readonly DesignFileRef[] = (await deps.designs.version(project, version))?.files ?? [];
  const [design, tokens] = appSources.map((path) => files.find((file) => file.path === path)?.sha256);
  if (!design || !tokens) return undefined;
  sources.set(key, { design, tokens });
  return { design, tokens };
}

const read = async (deps: DesignDeps, at: Sources): Promise<AppSource> => ({
  design: await textOf(deps, at.design),
  tokens: await textOf(deps, at.tokens),
});

const sha256Of = (text: string) => hashOf(new TextEncoder().encode(text));

/** The checksums of one version in every format; none when its files cannot be written. */
async function sumsOf(deps: DesignDeps, at: Sources): Promise<readonly Sum[]> {
  const key = `${at.design}/${at.tokens}`;
  const known = sums.get(key);
  if (known) return known;
  const source = await read(deps, at);
  const found: Sum[] = [];
  for (const format of Object.keys(appFormats).map(Number)) {
    const written = appFiles(source, format);
    if (!written.ok) continue;
    for (const { path, text } of written.files) found.push({ path, sha256: await sha256Of(text), format });
  }
  sums.set(key, found);
  return found;
}

/** For each checksum held, the newest of `named` (oldest first) that has it. */
async function knownOf(
  deps: DesignDeps,
  project: string,
  { named, held }: { named: readonly Named[]; held: DesignAppFilesRequest['files'] },
): Promise<DesignAppFilesResponse['known']> {
  if (!held.length) return [];
  const all = await inParallel(named, async ({ id }) => {
    const at = await sourcesOf(deps, project, id);
    return at ? sumsOf(deps, at) : [];
  });
  return held.flatMap(({ path, sha256 }) => {
    for (let i = named.length - 1; i >= 0; i--) {
      const found = all[i]?.find((sum) => sum.path === path && sum.sha256 === sha256);
      if (!found) continue;
      const changedIn = named[i + 1]?.name;
      return [{ path, sha256, from: (named[i] as Named).name, ...(changedIn && { changedIn }), format: found.format }];
    }
    return [];
  });
}

function unwritable(
  version: string,
  error: 'unsafe_token' | 'unsafe_style',
  problems: DesignProblem[],
): Outcome<never> {
  const [first] = problems;
  const message = `${version} cannot be written as CSS: ${first?.path}, ${first?.message}.`;
  return { ok: false, failure: { status: 422, error, message, problems } };
}

/** Components are answered only when asked: a command from before them would write them, and would
    remove the ones it holds as no longer in the design. */
export async function readAppFiles(
  deps: DesignDeps,
  project: string,
  { version: asked, files: held, components }: DesignAppFilesRequest,
): Promise<Outcome<DesignAppFilesResponse>> {
  if (!(await deps.designs.design(project))) return fail(404, 'project_not_found', 'No such design.');
  const named = await deps.designs.named(project);
  const version = asked ? named.find((v) => v.id === asked || v.name === asked) : named.at(-1);
  if (!version) return fail(404, 'version_not_found', 'No such named version of this design.');
  const { id, name } = version;
  const at = await sourcesOf(deps, project, id);
  if (!at) return fail(404, 'version_not_found', 'This version has no tokens.');
  const written = appFiles(await read(deps, at));
  if (!written.ok) return unwritable(name, 'unsafe_token', written.problems);
  const files = await inParallel(written.files, async (file) => ({ ...file, sha256: await sha256Of(file.text) }));
  const tokensHeld = held.filter(({ path }) => path === 'tokens.css');
  const known = await knownOf(deps, project, { named, held: tokensHeld });
  if (components) {
    const styles = await writtenComponents(deps, project, id);
    if (!styles.ok) return unwritable(name, 'unsafe_style', styles.problems);
    files.push(...styles.files);
    known.push(...(await knownComponents(deps, project, { named, held })));
  }
  return { ok: true, value: { version: { id, name }, format: appFormat, files, known } };
}
