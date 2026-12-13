import { activityListed, type Activity, type UploadActivity } from '../domain/activity.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { StoredActivity } from '../ports/upload-store.js';
import { blobLock } from './blob-lock.js';
import type { UploadDeps } from './deps.js';

/** The stored state, with `checking` and its count while the backend decodes this upload's images. */
function withJob(deps: UploadDeps, stored: StoredActivity): UploadActivity {
  const { reason, ...rest } = stored;
  const job = deps.jobs.get(stored.id);
  if (stored.state === 'open' && job && !job.failed)
    return { ...rest, state: 'checking', images: { checked: job.checked, total: job.total } };
  const why = stored.state === 'refused' ? (reason ?? 'Refused.') : job?.failed;
  return { ...rest, state: stored.state, ...(why ? { reason: why } : {}) };
}

/** Uploads that have not become revisions, newest first: open, checking or refused with the reason. */
export function uploadActivity(deps: UploadDeps): Activity {
  const { uploads, total } = deps.uploads.activity(activityListed);
  return { uploads: uploads.map((stored) => withJob(deps, stored)), total };
}

/** Removes a refused upload: its records, its staging, and the blobs nothing else names. An open
    upload stays (one nobody finishes expires after 24 hours), and so does a published one. */
export async function removeUpload(deps: UploadDeps, uploadId: string): Promise<Outcome<null>> {
  const job = deps.jobs.get(uploadId);
  if (job && !job.failed)
    return fail(409, 'upload_checking', 'This upload is being checked; remove it when checking ends.');
  const removal = deps.uploads.remove(uploadId);
  if (removal.kind === 'missing') return fail(404, 'upload_not_found', 'No such upload; start a new one.');
  if (removal.kind === 'open')
    return fail(409, 'upload_open', 'This upload is still open; only a refused upload can be removed.');
  if (removal.kind === 'sealed')
    return fail(409, 'upload_closed', 'This upload is sealed; it is part of a revision now.');
  deps.jobs.delete(uploadId);
  await deps.blobs.discard(uploadId);
  for (const sha of removal.orphans)
    // A blob stored again since the records were deleted belongs to a newer upload: keep it.
    await blobLock(sha, async () => {
      if (!deps.uploads.knownBlobs([sha]).has(sha)) await deps.blobs.remove(sha);
    });
  return { ok: true, value: null };
}
