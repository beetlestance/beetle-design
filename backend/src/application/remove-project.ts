import { projectIdFrom } from '../domain/bundle.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { PendingUpload, ProjectRemoval } from '../ports/project-removal.js';
import { deleteUnusedBlobs } from './blob-lock.js';
import type { UploadDeps } from './deps.js';

export interface RemovalDeps extends UploadDeps {
  removal: ProjectRemoval;
}

/** The project an upload goes to: the one it names, else the one its manifest's product gives.
    An open upload that names none has no known project until its seal reads the manifest. */
function target(upload: PendingUpload): string | null {
  return upload.project ?? (upload.product === null ? null : projectIdFrom(upload.product));
}

/** Removes a project: its revisions, review and uploads, then the blobs nothing else names.
    Refused while an upload for it is open or being checked. The sample's marker is not touched,
    so startup never puts a removed sample back. */
export async function removeProject(deps: RemovalDeps, projectId: string): Promise<Outcome<null>> {
  const mine = deps.removal.pending().filter((upload) => target(upload) === projectId);
  // `checking` is an open upload with a job in memory, so one test covers both.
  if (mine.some((upload) => upload.state === 'open'))
    return fail(
      409,
      'project_busy',
      'An upload for this project is open or being checked; remove the project once it ends.',
    );
  const refused = mine.map((upload) => upload.id);
  // No await between the check above and this transaction: no seal can publish in between.
  const removed = deps.removal.remove(projectId, refused);
  if (!removed) return fail(404, 'project_not_found', 'No such project; it may have been removed already.');
  for (const id of refused) {
    deps.jobs.delete(id);
    await deps.blobs.discard(id);
  }
  await deleteUnusedBlobs(deps, removed.orphans);
  return { ok: true, value: null };
}
