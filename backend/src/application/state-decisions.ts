/* A design's stored decisions as one for each state. A decision without a state is the whole
   screen's and covers the states the screen had at the version decided, so that version's
   states.json is read. */
import { flatOf } from '@beetle-design/contracts/folders';
import type { DesignDecision } from '@beetle-design/contracts';
import { decisionsByState, screenStatesIn, type ScreenStates, type StateDecision } from '../domain/design-review.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { DesignStore } from '../ports/design-store.js';
import { boundedCache, entryBytes, megabytes } from './bounded-cache.js';
import { inParallel } from './in-parallel.js';

export interface StatesDeps {
  designs: Pick<DesignStore, 'version'>;
  blobs: Pick<BlobStore, 'read'>;
}

/** Where states are said: once for the design, or by each screen kept as a folder. */
const STATES = /^(screens\/[^/]+\/)?states\.json$/;

/* A states.json never changes under its hash. */
const known = boundedCache<string, ScreenStates>(megabytes(1), (screens, key) =>
  [...screens.values()].reduce((sum, states) => sum + 200 + 60 * states.length, entryBytes(key)),
);

type Version = Awaited<ReturnType<DesignStore['version']>>;

/** The screens and states of a version; none when there is no such version. */
export async function screenStatesOf(deps: StatesDeps, version: Version): Promise<ScreenStates> {
  const files = version?.files.filter(({ path }) => STATES.test(path)) ?? [];
  if (files.length === 0) return new Map();
  const key = files.map((file) => `${file.path} ${file.sha256}`).join('|');
  let found = known.get(key);
  if (!found) {
    const read = async ({ path, sha256 }: (typeof files)[number]) =>
      [path, new TextDecoder().decode(await deps.blobs.read(sha256))] as const;
    found = screenStatesIn(flatOf(new Map(await inParallel(files, read))).get('states.json'));
    known.set(key, found);
  }
  return found;
}

export async function stateDecisions(
  deps: StatesDeps,
  project: string,
  decisions: readonly DesignDecision[],
): Promise<StateDecision[]> {
  const versions = new Set(decisions.filter((d) => d.state === undefined).map((d) => d.version));
  const states = new Map<string, ScreenStates>();
  for (const version of versions)
    states.set(version, await screenStatesOf(deps, await deps.designs.version(project, version)));
  return decisionsByState(decisions, ({ screen, version }) => states.get(version)?.get(screen) ?? []);
}
