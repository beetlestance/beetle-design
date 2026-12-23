/* A project's two sides (D3): its live design and its implementation's screenshots. Cases, skins
   and viewports pair by id in the viewer; what an Admin corrects is kept here for later uploads. */
import { checkDesignFile, type SidesResponse } from '@beetle-design/contracts';
import { statesOf } from '../domain/design-review.js';
import type { Actor } from '../domain/review.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { Pair, PairStore } from '../ports/pair-store.js';
import { readDesignFiles, type DesignDeps } from './design.js';

export interface PairDeps extends DesignDeps {
  pairs: PairStore;
}

const maxPairs = 5000;
const missing = () => fail(404, 'project_not_found', 'No such project.');

export async function readSides(deps: PairDeps, project: string): Promise<Outcome<SidesResponse>> {
  const sides = await deps.pairs.sides(project);
  return sides ? { ok: true, value: sides } : missing();
}

/** Whether a version of the design has this screen/state, skin or viewport. */
function has(files: ReadonlyMap<string, string>, kind: Pair['kind'], ref: string): boolean {
  if (kind === 'case') {
    const [screen = '', state = ''] = ref.split('/');
    return statesOf(files, screen)?.includes(state) === true;
  }
  const file = checkDesignFile(JSON.parse(files.get('design.json') ?? 'null'));
  if (!file.ok) return false;
  return (kind === 'skin' ? file.value.skins : file.value.viewports).some((x) => x.id === ref);
}

/** Pairs one id of the implementation with the design's, or with nothing (null). */
export async function setPair(
  deps: PairDeps,
  project: string,
  { version = 'head', ...pair }: Pair & { version?: string | undefined },
  actor: Actor,
): Promise<Outcome<SidesResponse>> {
  if (pair.design !== null) {
    const read = await readDesignFiles(deps, project, version);
    if (!read.ok) return read;
    if (!has(new Map(read.value.files.map((f) => [f.path, f.text])), pair.kind, pair.design)) {
      const what = pair.kind === 'case' ? 'state' : pair.kind;
      return fail(422, 'pair_refused', `The design has no ${what} ${pair.design}.`);
    }
  }
  const done = await deps.pairs.set(project, pair, actor.name, deps.runtime.now().toISOString(), maxPairs);
  if (done === 'missing') return missing();
  if (done === 'full') return fail(422, 'pair_refused', `The project has ${maxPairs} corrected pairs already.`);
  return readSides(deps, project);
}

export async function clearPair(
  deps: PairDeps,
  project: string,
  kind: Pair['kind'],
  implementation: string,
): Promise<Outcome<SidesResponse>> {
  await deps.pairs.clear(project, kind, implementation);
  return readSides(deps, project);
}
