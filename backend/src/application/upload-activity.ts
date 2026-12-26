import { activityListed, type Activity, type UploadActivity } from '../domain/activity.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { StoredActivity } from '../ports/upload-store.js';
import { deleteUnusedBlobs } from './blob-lock.js';
import type { UploadDeps } from './deps.js';
import { uploadProject } from './remove-project.js';

/** The stored state, with `checking` and its count while the backend decodes this upload's images. */
function withJob(deps: UploadDeps, stored: StoredActivity, organisation: string | null): UploadActivity {
  const { reason, ...from } = stored;
  const rest = { ...from, organisation };
  const job = deps.jobs.get(stored.id);
  if (stored.state === 'open' && job && !job.failed)
    return { ...rest, state: 'checking', images: { checked: job.checked, total: job.total } };
  const why = stored.state === 'refused' ? (reason ?? 'Refused.') : job?.failed;
  return { ...rest, state: stored.state, ...(why ? { reason: why } : {}) };
}

/** What one caller, who does not run the installation, may be told. */
export interface ActivityReader {
  lists: (project: string | null, organisation: string | null) => boolean;
  sees: (organisation: string) => boolean;
}

/** Uploads that have not become revisions, newest first: open, checking or refused with the reason.
    `places` gives each project's organisation; `reader` keeps the caller's own among them, and
    left out, all are listed. */
export async function uploadActivity(
  deps: UploadDeps,
  places: ReadonlyMap<string, string>,
  reader?: ActivityReader,
): Promise<Activity> {
  const { uploads, total } = await deps.uploads.activity(activityListed);
  const projectOf = (u: StoredActivity) => uploadProject({ project: u.project, product: u.product?.name ?? null });
  const listed = reader ? uploads.filter((u) => reader.lists(projectOf(u), u.organisation)) : uploads;
  const shown = listed.map((u) => {
    const organisation = places.get(projectOf(u) ?? '') ?? u.organisation;
    const told = !reader || (organisation !== null && reader.sees(organisation));
    return withJob(deps, u, told ? organisation : null);
  });
  return { uploads: shown, total: reader ? listed.length : total };
}

/** Removes a refused upload: its records, its staging, and the blobs nothing else names. An open
    upload goes only when its sender cancels it (else one nobody finishes expires after 24 hours);
    one being checked and a published one stay. */
export async function removeUpload(deps: UploadDeps, uploadId: string, cancel = false): Promise<Outcome<null>> {
  const job = deps.jobs.get(uploadId);
  if (job && !job.failed)
    return fail(409, 'upload_checking', 'This upload is being checked; remove it when checking ends.');
  // The store checks the state and deletes in one transaction.
  const removal = await deps.uploads.remove(uploadId, cancel);
  if (removal.kind === 'missing') return fail(404, 'upload_not_found', 'No such upload; start a new one.');
  if (removal.kind === 'open')
    return fail(409, 'upload_open', 'This upload is still open; only a refused upload can be removed.');
  if (removal.kind === 'sealed')
    return fail(409, 'upload_closed', 'This upload is sealed; it is part of a revision now.');
  deps.jobs.delete(uploadId);
  await deps.blobs.discard(uploadId);
  await deleteUnusedBlobs(deps, removal.orphans);
  return { ok: true, value: null };
}
