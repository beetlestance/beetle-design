import { checkUploadRequest } from '@beetle-design/contracts';
import type { BundleFile, SourceFile } from '../domain/bundle.js';
import { fail, type Outcome, type UploadStatus } from '../domain/upload.js';
import { createUpload } from './create-upload.js';
import type { UploadDeps } from './deps.js';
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

/** Starts a bundle the way a push does (start, chunks, seal), so it meets every check a pushed
    bundle meets. Answers once the seal has started: images are then decoded in the background. */
export async function startBundle(
  deps: UploadDeps,
  files: readonly SourceFile[],
  project: string | undefined,
): Promise<Installed> {
  const request = checkUploadRequest({
    ...(project === undefined ? {} : { project }),
    files: files.map(({ path, size, sha256 }) => ({ path, size, sha256 })),
  });
  if (!request.ok)
    return {
      uploadId: undefined,
      outcome: fail(422, 'bundle_refused', `The bundle's file list is invalid: ${request.errors.join('; ')}`),
    };
  const created = await createUpload(deps, request.value);
  if (!created.ok) return { uploadId: undefined, outcome: created };
  const { id, missing, chunkSize } = created.value;
  const byHash = new Map(files.map((f) => [f.sha256, f]));
  for (const sha256 of missing) {
    const problem = await sendBlob(deps, id, byHash.get(sha256) as SourceFile, chunkSize);
    if (problem) return { uploadId: id, outcome: problem };
  }
  return { uploadId: id, outcome: await sealUpload(deps, id) };
}

const inMemory = (file: BundleFile): SourceFile => ({
  path: file.path,
  size: file.size,
  sha256: file.sha256,
  read: async (offset, length) => file.bytes.subarray(offset, offset + length),
});

/** Installs a bundle held in memory (the sample) and waits for the checks: the final status. */
export async function installBundle(
  deps: UploadDeps,
  files: readonly BundleFile[],
  project: string,
): Promise<Installed> {
  const started = await startBundle(deps, files.map(inMemory), project);
  if (!started.outcome.ok || !started.uploadId) return started;
  await deps.jobs.get(started.uploadId)?.done;
  return { uploadId: started.uploadId, outcome: await uploadStatus(deps, started.uploadId) };
}
