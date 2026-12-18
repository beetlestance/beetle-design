/* The unused-files sweep. A stored file is unused only when nothing names it (the removals' rule,
   adapters/sqlite/orphans.ts) and it is older than the retention: its record's created_at, or for
   a file with no record its modification time. Every deletion of a blob runs under its hash's
   publish lock with the check repeated just before, so a push that stores or names the blob
   meanwhile keeps it. Revisions are never deleted here. */
import { limits } from '../domain/limits.js';
import type { BlobStore, StoredBlob } from '../ports/blob-store.js';
import type { UnusedBlobRecords } from '../ports/unused-blobs.js';
import type { UploadStore } from '../ports/upload-store.js';
import { blobLock } from './blob-lock.js';

export interface SweepDeps {
  uploads: Pick<UploadStore, 'knownBlobs' | 'expire'>;
  records: UnusedBlobRecords;
  blobs: Pick<BlobStore, 'list' | 'remove' | 'stagingFolders' | 'discard'>;
  now(): Date;
  /** True once the backend is stopping: the sweep ends after the step under way. */
  stopping(): boolean;
}

export interface Tally {
  count: number;
  bytes: number;
}

export interface SweepReport {
  /** Blob records nothing names, with their files. */
  unnamed: Tally;
  /** Stored files with no record (a crash between storing and recording). */
  unrecorded: Tally;
  /** Staging folders of uploads that are not open. */
  staging: Tally;
  /** Open uploads past their 24 hours, refused as the next upload start would. */
  expired: number;
  errors: number;
  /** The first error's name, never its message. */
  firstError?: string;
}

const page = 500;

const tally = (): Tally => ({ count: 0, bytes: 0 });
const add = (t: Tally, bytes: number) => {
  t.count++;
  t.bytes += bytes;
};

function failed(report: SweepReport, error: unknown) {
  report.errors++;
  report.firstError ??= String((error as Error)?.name ?? 'Error');
}

/** Records nothing names and older than `before`, then their files. */
async function sweepUnnamed(deps: SweepDeps, before: string, report: SweepReport) {
  for (let after = ''; !deps.stopping();) {
    const hashes = await deps.records.candidates(before, after, page);
    for (const sha of hashes) {
      if (deps.stopping()) return;
      try {
        const dropped = await blobLock(sha, () => deps.records.drop(sha, before));
        for (const blob of dropped)
          await blobLock(blob.sha256, async () => {
            // A push may have stored it again since its record went: then it stays.
            if ((await deps.uploads.knownBlobs([blob.sha256])).has(blob.sha256)) return;
            await deps.blobs.remove(blob.sha256);
            add(report.unnamed, blob.size);
          });
      } catch (error) {
        failed(report, error);
      }
    }
    if (hashes.length < page) return;
    after = hashes[hashes.length - 1] as string;
  }
}

/** Files older than `before` with no record; checked a page at a time, then again under the lock. */
async function sweepUnrecorded(deps: SweepDeps, before: Date, report: SweepReport) {
  const check = async (batch: StoredBlob[]) => {
    const old = batch.filter((blob) => blob.modified < before);
    const known = await deps.uploads.knownBlobs(old.map((blob) => blob.sha256));
    for (const blob of old.filter((b) => !known.has(b.sha256))) {
      if (deps.stopping()) return;
      try {
        await blobLock(blob.sha256, async () => {
          if ((await deps.uploads.knownBlobs([blob.sha256])).has(blob.sha256)) return;
          await deps.blobs.remove(blob.sha256);
          add(report.unrecorded, blob.size);
        });
      } catch (error) {
        failed(report, error);
      }
    }
  };
  let batch: StoredBlob[] = [];
  for await (const blob of deps.blobs.list()) {
    if (deps.stopping()) return;
    batch.push(blob);
    if (batch.length < page) continue;
    await check(batch);
    batch = [];
  }
  await check(batch);
}

/** Staging folders older than `before` whose upload is not open (refused, sealed or gone). */
async function sweepStaging(deps: SweepDeps, before: Date, report: SweepReport) {
  const cutoff = new Date(deps.now().getTime() - limits.uploadHours * 3_600_000).toISOString();
  for (const stale of await deps.uploads.expire(cutoff)) {
    report.expired++;
    await deps.blobs.discard(stale);
  }
  const old = [];
  for await (const folder of deps.blobs.stagingFolders()) if (folder.modified < before) old.push(folder);
  const open = await deps.records.open(old.map((folder) => folder.upload));
  for (const folder of old.filter((f) => !open.has(f.upload))) {
    if (deps.stopping()) return;
    // An upload that is not open never opens again, so no lock is needed.
    try {
      await deps.blobs.discard(folder.upload);
      add(report.staging, folder.bytes);
    } catch (error) {
      failed(report, error);
    }
  }
}

/** One sweep. A step that fails is counted and the next step still runs. */
export async function sweepUnused(deps: SweepDeps, retentionDays: number): Promise<SweepReport> {
  const before = new Date(deps.now().getTime() - retentionDays * 86_400_000);
  const report: SweepReport = { unnamed: tally(), unrecorded: tally(), staging: tally(), expired: 0, errors: 0 };
  const steps = [
    () => sweepUnnamed(deps, before.toISOString(), report),
    () => sweepUnrecorded(deps, before, report),
    () => sweepStaging(deps, before, report),
  ];
  for (const step of steps) {
    if (deps.stopping()) break;
    await step().catch((error: unknown) => failed(report, error));
  }
  return report;
}
