import type { UploadRequest } from '@beetle-design/contracts';
import { fileListProblem } from '../domain/bundle.js';
import { limits } from '../domain/limits.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { UploadDeps } from './deps.js';

export interface CreatedUpload {
  id: string;
  missing: string[];
  chunkSize: number;
  /** Several whole small files per request: at most `bytes` per body and `files` per batch. */
  batch: { bytes: number; files: number };
}

/** Starts an upload and answers which blobs the installation does not have yet. */
export async function createUpload(deps: UploadDeps, request: UploadRequest): Promise<Outcome<CreatedUpload>> {
  const problem = fileListProblem(request.files);
  if (problem) return fail(422, 'bundle_refused', problem);
  const now = deps.runtime.now();
  const cutoff = new Date(now.getTime() - limits.uploadHours * 3_600_000).toISOString();
  for (const stale of deps.uploads.expire(cutoff, new Set(deps.jobs.keys()))) await deps.blobs.discard(stale);
  const files = request.files.map((f) => ({ path: f.path, size: f.size, sha256: f.sha256 }));
  const hashes = [...new Set(files.map((f) => f.sha256))];
  const known = deps.uploads.knownBlobs(hashes);
  const id = deps.runtime.newId();
  deps.uploads.create({ id, state: 'open', project: request.project ?? null, files, createdAt: now.toISOString() });
  const batch = { bytes: limits.chunkBytes, files: limits.batchFiles };
  const missing = hashes.filter((h) => !known.has(h));
  return { ok: true, value: { id, missing, chunkSize: limits.chunkBytes, batch } };
}
