import { checkUploadRequest } from '@beetle-design/contracts';
import type { BundleFile } from '../domain/bundle.js';
import { fail, type Outcome, type UploadStatus } from '../domain/upload.js';
import { createUpload } from './create-upload.js';
import type { UploadDeps } from './deps.js';
import { receiveChunk } from './receive-chunk.js';
import { sealUpload, uploadStatus } from './seal-upload.js';

async function sendBlob(deps: UploadDeps, uploadId: string, file: BundleFile, chunkSize: number) {
  let offset = 0;
  do {
    const bytes = file.bytes.subarray(offset, offset + chunkSize);
    const sent = await receiveChunk(deps, { uploadId, sha256: file.sha256, offset, bytes });
    if (!sent.ok) return sent;
    offset = sent.value.offset;
  } while (offset < file.size);
  return undefined;
}

/** What installing did: the upload it started, if it got that far, and the upload's final status. */
export interface Installed {
  uploadId: string | undefined;
  outcome: Outcome<UploadStatus>;
}

/** Installs a bundle with the steps a push takes (start, chunks, seal, image checks), so it meets
    every check a pushed bundle meets. Waits for the checks and answers the upload's final status. */
export async function installBundle(
  deps: UploadDeps,
  files: readonly BundleFile[],
  project: string,
): Promise<Installed> {
  const request = checkUploadRequest({
    project,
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
  for (const sha256 of missing) {
    const problem = await sendBlob(deps, id, files.find((f) => f.sha256 === sha256) as BundleFile, chunkSize);
    if (problem) return { uploadId: id, outcome: problem };
  }
  const sealed = await sealUpload(deps, id);
  if (!sealed.ok) return { uploadId: id, outcome: sealed };
  await deps.jobs.get(id)?.done;
  return { uploadId: id, outcome: uploadStatus(deps, id) };
}
