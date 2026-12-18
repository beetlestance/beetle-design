/* The one-time move of the sample from project `sample`, where releases before the Examples section
   installed it, to `_sample`, which no push can name. Runs in the startup sample step before the
   install, whether or not the sample is on, until it has run once (the `sample-moved` marker). */
import type { BlobStore } from '../ports/blob-store.js';
import type { ProjectStore } from '../ports/project-store.js';
import type { SampleBundle } from '../ports/sample.js';
import { sampleProjectId } from './install-sample.js';

/** Where releases before the move installed the sample. */
export const formerSampleId = 'sample';
/** The `product.generator` of every revision the installation installed as the sample. */
export const sampleGenerator = 'beetle-design sample';

export type MoveResult =
  | { kind: 'done' }
  | { kind: 'absent' }
  | { kind: 'moved'; revisions: number }
  | { kind: 'kept'; shipped: number; pushed: number }
  | { kind: 'refused'; reason: string };

export interface MoveDeps {
  projects: Pick<ProjectStore, 'revisionRefs' | 'revisionInfo' | 'move'>;
  blobs: Pick<BlobStore, 'read'>;
  sample: Pick<SampleBundle, 'moved' | 'recordMoved' | 'installed' | 'forgetInstalled'>;
}

/** True when the revision's manifest says the installation generated it as the sample. A manifest
    that cannot be read as one is the owner's: the move never takes what it cannot tell apart. */
async function shipped(deps: MoveDeps, revisionId: string): Promise<boolean> {
  const info = await deps.projects.revisionInfo(formerSampleId, revisionId);
  if (!info) return false;
  try {
    const manifest = JSON.parse(new TextDecoder().decode(await deps.blobs.read(info.manifestSha256))) as unknown;
    const product = (manifest as { product?: { generator?: unknown } } | null)?.product;
    return product?.generator === sampleGenerator;
  } catch {
    return false;
  }
}

/** Moves project `sample` to `_sample` when every revision of it is a shipped sample. When the owner
    pushed to it too, it stays theirs with its whole history; if the sample was installed while they
    pushed, it was never removed, so the install puts it at `_sample`. */
async function decide(deps: MoveDeps): Promise<MoveResult> {
  const refs = await deps.projects.revisionRefs(formerSampleId);
  if (refs.length === 0) return { kind: 'absent' };
  let count = 0;
  for (const ref of refs) if (await shipped(deps, ref.id)) count++;
  if (count === refs.length) {
    const moved = await deps.projects.move(formerSampleId, sampleProjectId);
    if (moved === 'moved') return { kind: 'moved', revisions: count };
    return { kind: 'refused', reason: `the move to ${sampleProjectId} answered ${moved}.` };
  }
  if (count > 0 && (await deps.sample.installed())) await deps.sample.forgetInstalled();
  return { kind: 'kept', shipped: count, pushed: refs.length - count };
}

/** Runs the move once; a refused or failed move changes nothing and is tried at the next start. */
export async function moveSample(deps: MoveDeps): Promise<MoveResult> {
  if (await deps.sample.moved()) return { kind: 'done' };
  let result: MoveResult;
  try {
    result = await decide(deps);
  } catch (error) {
    return { kind: 'refused', reason: error instanceof Error ? error.message : String(error) };
  }
  if (result.kind !== 'refused') await deps.sample.recordMoved();
  return result;
}
