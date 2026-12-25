import { ownerStanding } from '../domain/access.js';
import type { AuditEvent } from '../domain/audit.js';
import { projectIdFrom } from '../domain/bundle.js';
import { localActor } from '../domain/people.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { FullState } from '../ports/access.js';
import type { PendingUpload, ProjectRemoval } from '../ports/project-removal.js';
import { revocationOfLost } from './access-deps.js';
import { deleteUnusedBlobs } from './blob-lock.js';
import type { UploadDeps } from './deps.js';

export interface RemovalDeps extends UploadDeps {
  removal: ProjectRemoval;
}

/** The project an upload goes to: the one it names, else the one its manifest's product gives.
    An open upload that names none has no known project until its seal reads the manifest. */
export function uploadProject(upload: Pick<PendingUpload, 'project' | 'product'>): string | null {
  return upload.project ?? (upload.product === null ? null : projectIdFrom(upload.product));
}

/** The revocations for whoever held a role on this project and nothing else. */
const lostWith = (deps: RemovalDeps, projectId: string, record: AuditEvent) => (state: FullState) => {
  const after = {
    ...state,
    projects: state.projects.filter((found) => found.id !== projectId),
    grants: state.grants.filter((grant) => grant.project !== projectId),
  };
  const editor = { actor: record.actor ?? localActor, standing: ownerStanding, address: record.address };
  return revocationOfLost(deps.runtime, { state, after, editor, label: record.target ?? projectId });
};

/** Removes a project: its revisions, review and uploads, then the blobs nothing else names.
    Refused while an upload for it is open or being checked. The sample's marker is not touched,
    so startup never puts a removed sample back. */
export async function removeProject(deps: RemovalDeps, projectId: string, record: AuditEvent): Promise<Outcome<null>> {
  // The store checks for an open upload and deletes in one transaction, so no upload can open or
  // publish between the check and the deletion. `checking` is an open upload with a job in
  // memory, so the one check covers both.
  const removed = await deps.removal.remove(
    projectId,
    (upload) => uploadProject(upload) === projectId,
    record,
    lostWith(deps, projectId, record),
  );
  if (removed.kind === 'busy')
    return fail(
      409,
      'project_busy',
      'An upload for this project is open or being checked; remove the project once it ends.',
    );
  if (removed.kind === 'missing')
    return fail(404, 'project_not_found', 'No such project; it may have been removed already.');
  for (const id of removed.refused) {
    deps.jobs.delete(id);
    await deps.blobs.discard(id);
  }
  await deleteUnusedBlobs(deps, removed.orphans);
  return { ok: true, value: null };
}
