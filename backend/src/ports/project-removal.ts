import type { AuditEvent } from '../domain/audit.js';
import type { FullState, Write } from './access.js';

/** An upload not yet published, with the project it names or the product its manifest gives. */
export interface PendingUpload {
  id: string;
  state: 'open' | 'refused';
  project: string | null;
  /** The manifest's product name, known once the upload was sealed. */
  product: string | null;
}

/** What removing a project did. `busy`: an upload for it is open, and nothing was deleted. */
export type ProjectRemovalResult =
  { kind: 'missing' } | { kind: 'busy' } | { kind: 'removed'; refused: string[]; orphans: string[] };

/** Deletes a project and everything recorded for it, grants included. Implemented by the SQLite adapter. */
export interface ProjectRemoval {
  /** In one transaction: reads the uploads not yet published and keeps those `belongs` says go
      to the project. If one of them is open, deletes nothing and answers `busy`. Otherwise deletes
      the project, its revisions and their files, its review, the uploads that published those
      revisions and its refused uploads; then the blob and image records nothing names any more.
      Answers the refused uploads' ids and the orphaned blobs' hashes. Because the check is inside
      the transaction, no upload can open or publish between it and the deletion. A removal writes
      `record` to the audit list in the same transaction, and applies what `lost` plans from the
      state read before anything is deleted: the tokens of people this leaves with no access.
      With `createdAt`, a project created at another time is `missing`. */
  remove(
    projectId: string,
    belongs: (upload: PendingUpload) => boolean,
    record: AuditEvent,
    lost: (state: FullState) => Write[],
    createdAt?: string,
  ): Promise<ProjectRemovalResult>;
}
