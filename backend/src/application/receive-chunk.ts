import type { FileEntry } from '../domain/bundle.js';
import { limits } from '../domain/limits.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { UploadDeps } from './deps.js';
import { keyedLock } from './keyed-lock.js';
import { blobLock } from './blob-lock.js';

export interface ChunkResult {
  sha256: string;
  offset: number;
  size: number;
  complete: boolean;
}

export interface Chunk {
  uploadId: string;
  sha256: string;
  offset: number;
  bytes: Uint8Array;
}

const lock = keyedLock();

type Found = Awaited<ReturnType<UploadDeps['uploads']['fileOf']>>;

function target(found: Found, sha256: string): Outcome<FileEntry> {
  if (!found) return fail(404, 'upload_not_found', 'No such upload; start a new one.');
  if (found.state !== 'open') return fail(409, 'upload_closed', `This upload is ${found.state}; start a new one.`);
  return found.file
    ? { ok: true, value: found.file }
    : fail(404, 'blob_not_in_upload', `${sha256} is not part of this upload.`);
}

const at = (entry: FileEntry, offset: number): ChunkResult => ({
  sha256: entry.sha256,
  offset,
  size: entry.size,
  complete: offset === entry.size,
});

async function write(deps: UploadDeps, chunk: Chunk, entry: FileEntry): Promise<Outcome<ChunkResult>> {
  const { uploadId, sha256, offset, bytes } = chunk;
  const staged = await deps.blobs.staged(uploadId, sha256);
  const end = offset + bytes.length;
  if (end > entry.size)
    return fail(422, 'chunk_too_large', `This chunk ends at ${end}; the file is ${entry.size} bytes.`);
  if (offset > staged) return fail(409, 'offset_mismatch', `Only ${staged} bytes have arrived; send from there.`);
  // A resend may overlap what already arrived: the overlap must match, the rest is appended.
  const overlap = Math.min(end, staged) - offset;
  if (overlap > 0 && !(await deps.blobs.sameAt(uploadId, sha256, offset, bytes.subarray(0, overlap))))
    return fail(409, 'chunk_conflict', 'These bytes differ from the ones already received at this offset.');
  const rest = bytes.subarray(Math.max(overlap, 0));
  const written = rest.length > 0 ? await deps.blobs.append(uploadId, sha256, rest) : staged;
  if (written < entry.size) return { ok: true, value: at(entry, written) };
  const published = await blobLock(sha256, async () => {
    if (!(await deps.blobs.publish(uploadId, sha256))) return false;
    await deps.uploads.recordBlob(sha256, entry.size, deps.runtime.now().toISOString());
    return true;
  });
  if (!published)
    return fail(422, 'hash_mismatch', `The bytes sent do not hash to ${sha256}; the blob was dropped, send it again.`);
  return { ok: true, value: at(entry, entry.size) };
}

/** Stores one chunk. A resend that overlaps received bytes is accepted if they match; gaps are refused. */
export async function receiveChunk(deps: UploadDeps, chunk: Chunk): Promise<Outcome<ChunkResult>> {
  if (chunk.bytes.length > limits.chunkBytes)
    return fail(413, 'chunk_too_large', `Chunks are at most ${limits.chunkBytes} bytes.`);
  return lock(`${chunk.uploadId}/${chunk.sha256}`, async () => {
    const found = target(await deps.uploads.fileOf(chunk.uploadId, chunk.sha256), chunk.sha256);
    if (!found.ok) return found;
    if ((await deps.uploads.knownBlobs([chunk.sha256])).has(chunk.sha256))
      return { ok: true, value: at(found.value, found.value.size) };
    return write(deps, chunk, found.value);
  });
}
