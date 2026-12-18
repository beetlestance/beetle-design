import type { BundleFile } from '../domain/bundle.js';
import { manifestPath } from '../domain/limits.js';
import type { ProjectStore } from '../ports/project-store.js';
import type { SampleBundle } from '../ports/sample.js';
import type { UploadDeps } from './deps.js';
import { installBundle } from './install-bundle.js';
import { removeUpload } from './upload-activity.js';

/** The sample's project id: one of the installation's own, which no push or import can name. Home
    lists it under Examples by its leading `_`. */
export const sampleProjectId = '_sample';

export type SampleResult =
  | { kind: 'current' }
  | { kind: 'removed' }
  | { kind: 'installed'; label: string }
  | { kind: 'refused'; reason: string };

export interface SampleDeps extends UploadDeps {
  projects: Pick<ProjectStore, 'revision'>;
  sample: SampleBundle;
}

/** A refused sample leaves nothing behind: its upload is refused if still open (a chunk failed),
    then removed the safe way, keeping blobs anything else names. So startup, which tries again at
    every start, never piles refused sample uploads up on Home. */
async function dropUpload(deps: SampleDeps, uploadId: string | undefined, reason: string): Promise<SampleResult> {
  if (!uploadId) return { kind: 'refused', reason };
  if ((await deps.uploads.get(uploadId))?.state === 'open') await deps.uploads.refuse(uploadId, reason);
  const removed = await removeUpload(deps, uploadId);
  if (removed.ok) return { kind: 'refused', reason };
  return { kind: 'refused', reason: `${reason} Its refused upload stays on Home: ${removed.failure.message}` };
}

/** Pushes the sample through every check a pushed bundle meets and records that it was installed. */
async function install(deps: SampleDeps, files: readonly BundleFile[]): Promise<SampleResult> {
  const { uploadId, outcome } = await installBundle(deps, files, { own: sampleProjectId });
  if (!outcome.ok) return dropUpload(deps, uploadId, outcome.failure.message);
  const status = outcome.value;
  if (status.state !== 'sealed' || !status.revision)
    return dropUpload(deps, uploadId, status.reason ?? `The sample's upload ended ${status.state}.`);
  await deps.sample.recordInstalled();
  return { kind: 'installed', label: status.revision.label };
}

/** Installs the shipped sample unless its project already has this exact manifest as its latest
    revision, or the sample was installed here once and its project has been removed since. */
export async function installSample(deps: SampleDeps): Promise<SampleResult> {
  const files = await deps.sample.files();
  const manifest = files.find((f) => f.path === manifestPath);
  if (!manifest) return { kind: 'refused', reason: `The sample has no ${manifestPath}.` };
  const latest = await deps.projects.revision(sampleProjectId, 'latest');
  const installedBefore = await deps.sample.installed();
  if (latest?.manifestSha256 === manifest.sha256) {
    if (!installedBefore) await deps.sample.recordInstalled();
    return { kind: 'current' };
  }
  if (!latest && installedBefore) return { kind: 'removed' };
  return install(deps, files);
}
