import { checkUploadRequest } from '@beetle-design/contracts';
import type { BundleFile, SourceFile } from '../domain/bundle.js';
import { isOwnProjectId } from '../domain/project.js';
import { fail, type Outcome, type UploadStatus } from '../domain/upload.js';
import { createUpload } from './create-upload.js';
import type { UploadDeps } from './deps.js';
import { inParallel } from './in-parallel.js';
import type { Publisher } from './publisher.js';
import { receiveChunk } from './receive-chunk.js';
import { sealUpload, uploadStatus } from './seal-upload.js';

async function sendBlob(deps: UploadDeps, uploadId: string, file: SourceFile, chunkSize: number) {
  let offset = 0;
  do {
    const bytes = await file.read(offset, Math.min(chunkSize, file.size - offset));
    const sent = await receiveChunk(deps, { uploadId, sha256: file.sha256, offset, bytes });
    if (!sent.ok) return sent;
    offset = sent.value.offset;
  } while (offset < file.size);
  return undefined;
}

/** What installing did: the upload it started, if it got that far, and the upload's status. */
export interface Installed {
  uploadId: string | undefined;
  outcome: Outcome<UploadStatus>;
}

/** Where a pushed or imported bundle goes, and the design's version it was built from. */
export interface Destination {
  project?: string;
  organisation?: string;
  design?: string;
}

/** The project of a bundle the installation installs itself (the sample): one of its own ids, which
    start with `_`, outside the pattern a push or an import may name. */
export interface OwnProject {
  own: string;
}

/** Starts a bundle the way a push does (start, chunks, seal), so it meets every check a pushed
    bundle meets. Answers once the seal has started: images are then decoded in the background.
    A pushed or imported project id meets the upload request's pattern; an installation's own
    id is checked to start with `_` instead. */
export async function startBundle(
  deps: UploadDeps,
  files: readonly SourceFile[],
  to: Destination | OwnProject,
  by?: Publisher,
): Promise<Installed> {
  const own = 'own' in to ? to.own : undefined;
  const pushed = 'own' in to ? {} : to;
  const request = checkUploadRequest({
    ...pushed,
    files: files.map(({ path, size, sha256 }) => ({ path, size, sha256 })),
  });
  if (!request.ok)
    return {
      uploadId: undefined,
      outcome: fail(422, 'bundle_refused', `The bundle's file list is invalid: ${request.errors.join('; ')}`),
    };
  if (own !== undefined && !isOwnProjectId(own))
    return { uploadId: undefined, outcome: fail(422, 'bundle_refused', `${own} is not an installation id.`) };
  const created = await createUpload(deps, { ...request.value, ...(own !== undefined && { project: own }) });
  if (!created.ok) return { uploadId: undefined, outcome: created };
  const { id, missing, chunkSize } = created.value;
  const byHash = new Map(files.map((f) => [f.sha256, f]));
  const sent = await inParallel(missing, (sha256) => sendBlob(deps, id, byHash.get(sha256) as SourceFile, chunkSize));
  const problem = sent.find((refusal) => refusal !== undefined);
  if (problem) return { uploadId: id, outcome: problem };
  return { uploadId: id, outcome: await sealUpload(deps, id, by) };
}

const inMemory = (file: BundleFile): SourceFile => ({
  path: file.path,
  size: file.size,
  sha256: file.sha256,
  read: async (offset, length) => file.bytes.subarray(offset, offset + length),
});

/** Installs a bundle held in memory (the sample) under one of the installation's own project ids,
    and waits for the checks: the final status. */
export async function installBundle(
  deps: UploadDeps,
  files: readonly BundleFile[],
  project: OwnProject,
): Promise<Installed> {
  const started = await startBundle(deps, files.map(inMemory), project);
  if (!started.outcome.ok || !started.uploadId) return started;
  await deps.jobs.get(started.uploadId)?.done;
  return { uploadId: started.uploadId, outcome: await uploadStatus(deps, started.uploadId) };
}
