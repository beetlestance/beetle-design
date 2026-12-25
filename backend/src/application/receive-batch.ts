import { parseBatch, type BatchFile } from '../domain/batch.js';
import type { FileEntry } from '../domain/bundle.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { UploadDeps } from './deps.js';
import { inParallel } from './in-parallel.js';
import { receiveChunk } from './receive-chunk.js';

type Refusal = ReturnType<typeof fail>;

export interface BatchResult {
  files: number;
  bytes: number;
}

/** Every file must belong to the upload, appear once and have the size the upload lists. */
function planProblem(files: readonly BatchFile[], listed: readonly FileEntry[]): Refusal | undefined {
  const sizes = new Map(listed.map((f) => [f.sha256, f.size]));
  const seen = new Set<string>();
  for (const [index, file] of files.entries()) {
    const size = sizes.get(file.sha256);
    if (size === undefined) return fail(404, 'blob_not_in_upload', `${file.sha256} is not part of this upload.`);
    if (seen.has(file.sha256)) return fail(400, 'invalid_batch', `${file.sha256} is in the batch twice.`);
    if (size !== file.bytes.length)
      return fail(
        400,
        'invalid_batch',
        `File ${index + 1} of the batch is ${file.bytes.length} bytes; the upload lists ${size}.`,
      );
    seen.add(file.sha256);
  }
  return undefined;
}

/** Stores several whole files sent in one body, a few at a time. The body is checked as a whole before anything
    is written; then each file takes the chunk path at offset 0 (same staging, hash check, blob
    lock and publish), so a file already stored is accepted again and a retry is safe. */
export async function receiveBatch(
  deps: UploadDeps,
  uploadId: string,
  body: Uint8Array,
): Promise<Outcome<BatchResult>> {
  const upload = await deps.uploads.get(uploadId);
  if (!upload) return fail(404, 'upload_not_found', 'No such upload; start a new one.');
  if (upload.state !== 'open') return fail(409, 'upload_closed', `This upload is ${upload.state}; start a new one.`);
  const parsed = parseBatch(body);
  if (!parsed.ok) return parsed;
  const problem = planProblem(parsed.value, upload.files);
  if (problem) return problem;
  const stored = await inParallel(parsed.value, (file) =>
    receiveChunk(deps, { uploadId, sha256: file.sha256, offset: 0, bytes: file.bytes }),
  );
  const refused = stored.find((result) => !result.ok);
  if (refused) return refused;
  const bytes = parsed.value.reduce((total, file) => total + file.bytes.length, 0);
  return { ok: true, value: { files: parsed.value.length, bytes } };
}
