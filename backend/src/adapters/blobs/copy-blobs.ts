/* Copies committed blobs from one store to another (the data volume to a bucket) and verifies each
   by reading it back: size and SHA-256. Idempotent: a blob already in the target is not written
   again, only verified, so a stopped copy resumes by running it again. */
import { createHash } from 'node:crypto';
import type { BlobStore } from '../../ports/blob-store.js';
import { errorCode } from './s3-client.js';

export interface CopyRecord {
  sha256: string;
  size: number;
}

export interface CopyCounts {
  total: number;
  /** Written to the target and verified. */
  copied: number;
  /** Already in the target, and verified. */
  present: number;
  /** Not on the source, or its bytes there do not hash to their name: cannot be copied. */
  missing: number;
  /** Writing or verifying failed; running the copy again retries them. */
  failed: number;
}

export interface CopyDeps {
  records: AsyncIterable<CopyRecord>;
  total: number;
  source: Pick<BlobStore, 'size' | 'read'>;
  target: Pick<BlobStore, 'size' | 'read' | 'put'>;
  /** Progress and problem lines. */
  log(line: string): void;
  /** A progress line every this many blobs. */
  every?: number;
}

type Outcome = 'copied' | 'present' | 'missing' | 'failed';

const matches = (bytes: Uint8Array, record: CopyRecord) =>
  bytes.length === record.size && createHash('sha256').update(bytes).digest('hex') === record.sha256;

async function copyOne(deps: CopyDeps, record: CopyRecord): Promise<Outcome> {
  let outcome: Outcome = 'present';
  if ((await deps.target.size(record.sha256)) !== record.size) {
    if ((await deps.source.size(record.sha256)) !== record.size) return 'missing';
    const bytes = await deps.source.read(record.sha256);
    if (!matches(bytes, record)) return 'missing';
    await deps.target.put(bytes);
    outcome = 'copied';
  }
  return matches(await deps.target.read(record.sha256), record) ? outcome : 'failed';
}

export async function copyBlobs(deps: CopyDeps): Promise<CopyCounts> {
  const counts: CopyCounts = { total: deps.total, copied: 0, present: 0, missing: 0, failed: 0 };
  const every = deps.every ?? 200;
  let done = 0;
  for await (const record of deps.records) {
    let outcome: Outcome;
    try {
      outcome = await copyOne(deps, record);
    } catch (error) {
      deps.log(`Blob ${record.sha256} failed: ${errorCode(error)}.`);
      outcome = 'failed';
    }
    if (outcome === 'missing') deps.log(`Blob ${record.sha256} is missing or damaged on the data volume.`);
    if (outcome === 'failed') deps.log(`Blob ${record.sha256} did not verify in the bucket.`);
    counts[outcome]++;
    if (++done % every === 0) deps.log(`${done} of ${deps.total} blobs checked.`);
  }
  return counts;
}

/** The summary line, and whether the copy is complete (every blob verified in the target). */
export function describeCopy(counts: CopyCounts): { line: string; complete: boolean } {
  const complete = counts.missing === 0 && counts.failed === 0;
  return {
    line:
      `${counts.total} blobs: ${counts.copied} copied, ${counts.present} already there, ` +
      `${counts.missing} missing on the data volume, ${counts.failed} failed. ` +
      (complete ? 'Every blob is in the bucket and verified.' : 'Not complete: fix the problems above and run again.'),
    complete,
  };
}
